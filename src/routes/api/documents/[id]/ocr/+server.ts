import { error, json } from '@sveltejs/kit';
import { all, run } from '#lib/server/db.js';
import { body, num, str } from '#lib/server/guard.js';

export async function GET({ params }) {
	const rows = await all<{ page: number; text: string; words: string }>(
		`SELECT page, text, words FROM ocr_pages WHERE document_id = ?`,
		[params.id]
	);
	return json(rows.map((r) => ({ page: r.page, text: r.text, words: JSON.parse(r.words) })));
}

export async function PUT({ params, request }) {
	const b = await body(request);
	const page = num(b, 'page', 1, 100000, true)!;
	const text = str(b, 'text', 200_000) ?? '';
	const words = b.words;
	if (
		!Array.isArray(words) ||
		words.length > 20000 ||
		!words.every(
			(w) => Array.isArray(w) && w.length === 5 && w.slice(0, 4).every((n) => typeof n === 'number') && typeof w[4] === 'string'
		)
	)
		error(400, 'Bad words');
	await run(
		`INSERT OR REPLACE INTO ocr_pages (document_id, page, text, words) VALUES (?, ?, ?, ?)`,
		[params.id, page, text, JSON.stringify(words)]
	);
	return json({ ok: true });
}
