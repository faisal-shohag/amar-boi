import { error, json } from '@sveltejs/kit';
import { run } from '#lib/server/db.js';
import { body, num, str, HEX } from '#lib/server/guard.js';
import { cleanData } from '#lib/server/annotation.js';
import type { InValue } from '@libsql/client';

export async function PATCH({ params, request }) {
	const b = await body(request);
	const set: string[] = ['updated_at = ?'];
	const args: InValue[] = [Date.now()];
	const color = str(b, 'color', 7);
	if (color !== undefined) {
		if (!HEX.test(color)) error(400, 'Bad color');
		set.push('color = ?');
		args.push(color);
	}
	const text = str(b, 'text', 20000);
	if (text !== undefined) set.push('text = ?'), args.push(text);
	const width = num(b, 'width', 0.1, 100);
	if (width !== undefined) set.push('width = ?'), args.push(width);
	if (b.data !== undefined) set.push('data = ?'), args.push(JSON.stringify(cleanData(b.data)));
	await run(`UPDATE annotations SET ${set.join(', ')} WHERE id = ?`, [...args, params.id]);
	return json({ ok: true });
}

export async function DELETE({ params }) {
	await run(`DELETE FROM annotations WHERE id = ?`, [params.id]);
	return new Response(null, { status: 204 });
}
