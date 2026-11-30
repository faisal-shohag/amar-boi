import { error, json } from '@sveltejs/kit';
import { run } from '#lib/server/db.js';
import { getDoc } from '#lib/server/queries.js';
import { assertPublicUrl, body, str, ID } from '#lib/server/guard.js';
import { driveFileId, normalizePdfUrl, titleFromUrl } from '#lib/url.js';

export async function POST({ request }) {
	const b = await body(request);
	// upload: placeholder entry with empty url; the client uploads to Drive and /drive/commit fills the url
	const upload = b.upload === true;
	let url = '';
	if (!upload) {
		try {
			url = normalizePdfUrl(str(b, 'url', 2000, true)!);
		} catch {
			error(400, 'Invalid URL');
		}
		await assertPublicUrl(url);
	}
	const title = str(b, 'title', 300)?.trim() || (upload ? 'Untitled' : titleFromUrl(url));
	const collection = str(b, 'collection_id', 64) || null;
	if (collection && !ID.test(collection)) error(400, 'Bad collection_id');
	const tags = Array.isArray(b.tags) ? b.tags.filter((t) => typeof t === 'string').slice(0, 20) : [];
	const id = crypto.randomUUID();
	await run(
		`INSERT INTO documents (id, title, url, collection_id, tags, created_at, drive_file_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		[id, title, url, collection, JSON.stringify(tags.map((t) => t.trim().slice(0, 40)).filter(Boolean)), Date.now(), driveFileId(url)]
	);
	return json(await getDoc(id), { status: 201 });
}
