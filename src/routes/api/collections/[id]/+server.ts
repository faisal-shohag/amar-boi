import { error, json } from '@sveltejs/kit';
import { db, run } from '#lib/server/db.js';
import { body, str, HEX } from '#lib/server/guard.js';

export async function PATCH({ params, request }) {
	const b = await body(request);
	const name = str(b, 'name', 80)?.trim();
	const color = str(b, 'color', 7);
	if (name === '') error(400, 'Name required');
	if (color && !HEX.test(color)) error(400, 'Bad color');
	await run(`UPDATE collections SET name = COALESCE(?, name), color = COALESCE(?, color) WHERE id = ?`, [
		name ?? null, color ?? null, params.id
	]);
	return json({ ok: true });
}

export async function DELETE({ params }) {
	// documents stay in the library, just uncategorised
	await db.batch(
		[
			{ sql: `UPDATE documents SET collection_id = NULL WHERE collection_id = ?`, args: [params.id] },
			{ sql: `DELETE FROM collections WHERE id = ?`, args: [params.id] }
		],
		'write'
	);
	return new Response(null, { status: 204 });
}
