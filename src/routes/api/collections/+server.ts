import { error, json } from '@sveltejs/kit';
import { run } from '#lib/server/db.js';
import { body, str, HEX } from '#lib/server/guard.js';

export async function POST({ request }) {
	const b = await body(request);
	const name = str(b, 'name', 80, true)!.trim();
	if (!name) error(400, 'Name required');
	const color = str(b, 'color', 7) ?? '#6366f1';
	if (!HEX.test(color)) error(400, 'Bad color');
	const c = { id: crypto.randomUUID(), name, color };
	await run(`INSERT INTO collections (id, name, color, created_at) VALUES (?, ?, ?, ?)`, [c.id, name, color, Date.now()]);
	return json(c, { status: 201 });
}
