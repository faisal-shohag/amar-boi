import { error, json } from '@sveltejs/kit';
import type { InStatement } from '@libsql/client';
import { all, db, one } from '#lib/server/db.js';
import { body } from '#lib/server/guard.js';
import { buildRemap, rotateData, type Rot } from '#lib/organize.js';

/**
 * After the organizer replaced a document's PDF: move annotations, bookmarks, OCR text and
 * reading position to the pages' new numbers in one atomic batch.
 * Body: { items: {src, rot}[], sizes: { [src]: [w, h] } } — sizes are the original pages' display sizes.
 */
export async function POST({ params, request }) {
	const b = await body(request);
	const items = b.items;
	if (!Array.isArray(items) || !items.length || items.length > 20000) error(400, 'items required');
	const doc = await one<{ page_count: number | null }>(`SELECT page_count FROM documents WHERE id = ?`, [params.id]);
	if (!doc) error(404, 'Not found');
	for (const it of items)
		if (!Number.isInteger(it?.src) || it.src < 1 || ![0, 90, 180, 270].includes(it.rot)) error(400, 'Bad item');
	const sizes = (b.sizes ?? {}) as Record<string, [number, number]>;
	const map = buildRemap(items as { src: number; rot: Rot }[]);

	const [annotations, bookmarks, ocr, progress] = await Promise.all([
		all<{ id: string; page: number; data: string }>(`SELECT id, page, data FROM annotations WHERE document_id = ?`, [params.id]),
		all<{ id: string; page: number }>(`SELECT id, page FROM bookmarks WHERE document_id = ?`, [params.id]),
		all<{ page: number; text: string; words: string }>(`SELECT page, text, words FROM ocr_pages WHERE document_id = ?`, [params.id]),
		one<{ page: number }>(`SELECT page FROM progress WHERE document_id = ?`, [params.id])
	]);

	const stmts: InStatement[] = [];
	for (const a of annotations) {
		const m = map.get(a.page);
		if (!m) {
			stmts.push({ sql: `DELETE FROM annotations WHERE id = ?`, args: [a.id] });
			continue;
		}
		let data = a.data;
		if (m.rot) {
			const [w, h] = sizes[a.page] ?? [];
			if (!(w > 0 && h > 0)) error(400, `size of page ${a.page} required`);
			data = JSON.stringify(rotateData(JSON.parse(a.data), m.rot, w, h));
		}
		stmts.push({ sql: `UPDATE annotations SET page = ?, data = ? WHERE id = ?`, args: [m.to, data, a.id] });
	}
	for (const bm of bookmarks) {
		const m = map.get(bm.page);
		stmts.push(
			m
				? { sql: `UPDATE bookmarks SET page = ? WHERE id = ?`, args: [m.to, bm.id] }
				: { sql: `DELETE FROM bookmarks WHERE id = ?`, args: [bm.id] }
		);
	}
	// OCR rows are keyed by page: rewrite them (rotated pages lose OCR — word boxes would be wrong)
	stmts.push({ sql: `DELETE FROM ocr_pages WHERE document_id = ?`, args: [params.id] });
	for (const o of ocr) {
		const m = map.get(o.page);
		if (m && !m.rot)
			stmts.push({
				sql: `INSERT INTO ocr_pages (document_id, page, text, words) VALUES (?, ?, ?, ?)`,
				args: [params.id, m.to, o.text, o.words]
			});
	}
	if (progress) {
		const to = map.get(progress.page)?.to ?? 1;
		stmts.push({
			sql: `UPDATE progress SET page = ?, percent = ? WHERE document_id = ?`,
			args: [to, Math.min(100, (to / items.length) * 100), params.id]
		});
	}
	stmts.push({ sql: `UPDATE documents SET page_count = ?, thumbnail = NULL WHERE id = ?`, args: [items.length, params.id] });
	await db.batch(stmts, 'write');
	return json({ ok: true, moved: annotations.length, pages: items.length });
}
