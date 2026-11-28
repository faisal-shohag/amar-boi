import { error, json } from '@sveltejs/kit';
import { run } from '#lib/server/db.js';
import { body, num, oneOf, str, ANNOTATION_TYPES, HEX, ID } from '#lib/server/guard.js';
import { cleanData } from '#lib/server/annotation.js';

export async function POST({ params, request }) {
	const b = await body(request);
	const id = str(b, 'id', 64) ?? crypto.randomUUID(); // client id lets undo re-create the same row
	if (!ID.test(id)) error(400, 'Bad id');
	const type = oneOf(b, 'type', ANNOTATION_TYPES);
	if (!type) error(400, 'type required');
	const color = str(b, 'color', 7, true)!;
	if (!HEX.test(color)) error(400, 'Bad color');
	const now = Date.now();
	const a = {
		id,
		page: num(b, 'page', 1, 100000, true)!,
		type,
		color,
		width: num(b, 'width', 0.1, 100) ?? 2,
		data: cleanData(b.data),
		text: str(b, 'text', 20000) ?? '',
		created_at: num(b, 'created_at', 0, 1e14) ?? now,
		updated_at: now
	};
	await run(
		`INSERT OR REPLACE INTO annotations (id, document_id, page, type, color, width, data, text, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		[a.id, params.id, a.page, a.type, a.color, a.width, JSON.stringify(a.data), a.text, a.created_at, a.updated_at]
	);
	return json(a, { status: 201 });
}
