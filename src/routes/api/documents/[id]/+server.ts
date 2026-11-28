import { error, json } from '@sveltejs/kit';
import { db, run } from '#lib/server/db.js';
import { getDoc } from '#lib/server/queries.js';
import { body, num, oneOf, str, STATUSES, ID } from '#lib/server/guard.js';
import type { InValue } from '@libsql/client';

export async function PATCH({ params, request }) {
	const b = await body(request);
	const set: string[] = [];
	const args: InValue[] = [];
	const add = (col: string, v: InValue | undefined) => {
		if (v === undefined) return;
		set.push(`${col} = ?`);
		args.push(v);
	};
	const title = str(b, 'title', 300)?.trim();
	if (title === '') error(400, 'Title cannot be empty');
	add('title', title);
	if ('collection_id' in b) {
		const c = str(b, 'collection_id', 64) || null;
		if (c && !ID.test(c)) error(400, 'Bad collection_id');
		add('collection_id', c);
	}
	if (Array.isArray(b.tags))
		add('tags', JSON.stringify(b.tags.filter((t) => typeof t === 'string').map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 20)));
	add('status', oneOf(b, 'status', STATUSES));
	if (typeof b.favorite === 'boolean') add('favorite', b.favorite ? 1 : 0);
	add('page_count', num(b, 'page_count', 1, 100000));
	const thumb = str(b, 'thumbnail', 200_000);
	if (thumb && !thumb.startsWith('data:image/')) error(400, 'Bad thumbnail');
	add('thumbnail', thumb);
	if (typeof b.has_text === 'boolean') add('has_text', b.has_text ? 1 : 0);
	if (b.opened === true) add('last_opened_at', Date.now());
	if (!set.length) error(400, 'Nothing to update');
	const r = await run(`UPDATE documents SET ${set.join(', ')} WHERE id = ?`, [...args, params.id]);
	if (!r.rowsAffected) error(404, 'Not found');
	return json(await getDoc(params.id));
}

export async function DELETE({ params }) {
	const id = params.id;
	await db.batch(
		['documents', 'progress', 'reading_sessions', 'bookmarks', 'annotations', 'ocr_pages'].map((t) => ({
			sql: `DELETE FROM ${t} WHERE ${t === 'documents' ? 'id' : 'document_id'} = ?`,
			args: [id]
		})),
		'write'
	);
	return new Response(null, { status: 204 });
}
