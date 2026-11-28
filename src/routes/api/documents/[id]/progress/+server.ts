import { json } from '@sveltejs/kit';
import { db } from '#lib/server/db.js';
import { body, num, oneOf, str } from '#lib/server/guard.js';

export async function PUT({ params, request }) {
	const b = await body(request);
	const page = num(b, 'page', 1, 100000, true)!;
	const percent = num(b, 'percent', 0, 100, true)!;
	const zoom = str(b, 'zoom', 20) ?? null;
	const view = oneOf(b, 'view_mode', ['continuous', 'single', 'spread'] as const) ?? null;
	const now = Date.now();
	await db.batch(
		[
			{
				sql: `INSERT INTO progress (document_id, page, zoom, view_mode, percent, updated_at) VALUES (?, ?, ?, ?, ?, ?)
					ON CONFLICT(document_id) DO UPDATE SET page = excluded.page, zoom = excluded.zoom,
					view_mode = excluded.view_mode, percent = excluded.percent, updated_at = excluded.updated_at`,
				args: [params.id, page, zoom, view, percent, now]
			},
			{
				// auto status: reaching the end finishes, any reading moves to-read -> reading
				sql: `UPDATE documents SET status = CASE WHEN ? >= 100 THEN 'finished'
					WHEN status = 'to-read' THEN 'reading' ELSE status END WHERE id = ?`,
				args: [percent, params.id]
			}
		],
		'write'
	);
	return json({ ok: true });
}
