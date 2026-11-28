import { error, json } from '@sveltejs/kit';

/**
 * Fallback when the browser can't PUT to Google directly (CORS): forwards one chunk
 * (keep ≤ 4 MB for serverless body limits) to the resumable session.
 */
export async function PUT({ request, url }) {
	const session = url.searchParams.get('session') ?? '';
	// only Google's Drive upload endpoint: never an arbitrary URL
	if (!session.startsWith('https://www.googleapis.com/upload/drive/v3/files')) error(400, 'Bad session');
	const range = request.headers.get('content-range');
	if (!range || !/^bytes (\d+-\d+|\*)\/\d+$/.test(range)) error(400, 'Content-Range required');
	const chunk = await request.arrayBuffer();
	if (chunk.byteLength > 8 * 1024 * 1024) error(413, 'Chunk too large');
	const res = await fetch(session, { method: 'PUT', headers: { 'content-range': range }, body: chunk, redirect: 'manual' });
	if (res.status === 308) return json({ done: false });
	const data = await res.json().catch(() => ({}));
	if (!res.ok) error(502, `Google Drive upload failed: ${data?.error?.message ?? res.status}`);
	return json({ done: true, id: data.id });
}
