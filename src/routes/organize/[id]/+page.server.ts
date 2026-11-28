import { error } from '@sveltejs/kit';
import { getDoc } from '#lib/server/queries.js';
import { all } from '#lib/server/db.js';

export async function load({ params }) {
	const doc = await getDoc(params.id);
	if (!doc) error(404, 'Document not found');
	// pages that carry annotations/bookmarks, shown as markers so the user knows what moves with them
	const marks = await all<{ page: number; n: number }>(
		`SELECT page, COUNT(*) AS n FROM (SELECT page FROM annotations WHERE document_id = ?
		 UNION ALL SELECT page FROM bookmarks WHERE document_id = ?) GROUP BY page`,
		[params.id, params.id]
	);
	return { doc, marks: Object.fromEntries(marks.map((m) => [m.page, Number(m.n)])) as Record<number, number> };
}
