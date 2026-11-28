import { json } from '@sveltejs/kit';
import { run } from '#lib/server/db.js';
import { body, num, str } from '#lib/server/guard.js';

export async function POST({ params, request }) {
	const b = await body(request);
	const bm = {
		id: crypto.randomUUID(),
		page: num(b, 'page', 1, 100000, true)!,
		label: str(b, 'label', 200) ?? '',
		created_at: Date.now()
	};
	await run(`INSERT INTO bookmarks (id, document_id, page, label, created_at) VALUES (?, ?, ?, ?, ?)`, [
		bm.id, params.id, bm.page, bm.label, bm.created_at
	]);
	return json(bm, { status: 201 });
}
