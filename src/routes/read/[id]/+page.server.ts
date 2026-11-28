import { error } from '@sveltejs/kit';
import { all, one, run } from '#lib/server/db.js';
import { getDoc, mapAnnotation } from '#lib/server/queries.js';
import type { Bookmark, ViewMode } from '#lib/types.js';

export async function load({ params }) {
	const doc = await getDoc(params.id);
	if (!doc) error(404, 'Document not found');
	const [progress, bookmarks, annotations, pace] = await Promise.all([
		one<{ zoom: string | null; view_mode: ViewMode | null }>(`SELECT zoom, view_mode FROM progress WHERE document_id = ?`, [params.id]),
		all<Bookmark>(`SELECT id, page, label, created_at FROM bookmarks WHERE document_id = ? ORDER BY page`, [params.id]),
		all(`SELECT * FROM annotations WHERE document_id = ? ORDER BY created_at`, [params.id]),
		one<{ s: number | null; p: number | null }>(
			`SELECT SUM(seconds) AS s, SUM(pages_read) AS p FROM reading_sessions WHERE document_id = ?`,
			[params.id]
		),
		run(`UPDATE documents SET last_opened_at = ? WHERE id = ?`, [Date.now(), params.id])
	]);
	return {
		doc,
		zoom: progress?.zoom ?? null,
		// 'book' was a separate mode before flip became the paged default
		view: progress?.view_mode === ('book' as string) ? 'single' : (progress?.view_mode ?? null),
		bookmarks,
		annotations: annotations.map(mapAnnotation),
		totalSeconds: Number(pace?.s ?? 0),
		// seconds per page, from this document's history; null until there's enough data
		pace: pace?.p && Number(pace.p) >= 3 ? Number(pace.s) / Number(pace.p) : null
	};
}
