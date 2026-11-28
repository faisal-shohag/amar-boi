import { error, json } from '@sveltejs/kit';
import { run } from '#lib/server/db.js';
import { num, str, ID } from '#lib/server/guard.js';

// Accepts sendBeacon (text/plain body) as well as fetch JSON. Upserts by session id.
export async function POST({ params, request }) {
	const b = JSON.parse((await request.text()) || '{}');
	if (!b || typeof b !== 'object') error(400, 'JSON object expected');
	const id = str(b, 'id', 64, true)!;
	if (!ID.test(id)) error(400, 'Bad id');
	const started = num(b, 'started_at', 0, 1e14, true)!;
	const ended = num(b, 'ended_at', started, 1e14, true)!;
	const seconds = Math.round(num(b, 'seconds', 0, 86400, true)!);
	const pages = Math.round(num(b, 'pages_read', 0, 100000, true)!);
	await run(
		`INSERT INTO reading_sessions (id, document_id, started_at, ended_at, seconds, pages_read) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET ended_at = excluded.ended_at, seconds = excluded.seconds, pages_read = excluded.pages_read`,
		[id, params.id, started, ended, seconds, pages]
	);
	return json({ ok: true });
}
