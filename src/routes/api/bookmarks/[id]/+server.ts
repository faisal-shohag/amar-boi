import { json } from '@sveltejs/kit';
import { run } from '#lib/server/db.js';
import { body, str } from '#lib/server/guard.js';

export async function PATCH({ params, request }) {
	const label = str(await body(request), 'label', 200, true)!;
	await run(`UPDATE bookmarks SET label = ? WHERE id = ?`, [label, params.id]);
	return json({ ok: true });
}

export async function DELETE({ params }) {
	await run(`DELETE FROM bookmarks WHERE id = ?`, [params.id]);
	return new Response(null, { status: 204 });
}
