import { error } from '@sveltejs/kit';
import { one } from '#lib/server/db.js';
import { openSource } from '#lib/server/source.js';

const PASS = ['content-length', 'content-range', 'etag', 'last-modified'];

/** Streams a saved document's PDF (only saved documents: not an open proxy). Supports Range. */
export async function GET({ params, request, url: self }) {
	const doc = await one<{ url: string; title: string; drive_file_id: string | null }>(
		`SELECT url, title, drive_file_id FROM documents WHERE id = ?`,
		[params.id]
	);
	if (!doc) error(404, 'Not found');

	const { res, ranges } = await openSource(doc, { range: request.headers.get('range'), signal: request.signal });

	const out = new Headers({
		'content-type': 'application/pdf',
		// private: content can change when the organizer replaces the file
		'cache-control': 'private, no-cache'
	});
	for (const h of PASS) {
		const v = res.headers.get(h);
		if (v) out.set(h, v);
	}
	if (ranges) out.set('accept-ranges', 'bytes'); // lets pdf.js load big files in chunks
	if (res.headers.get('content-encoding')) out.delete('content-length');
	if (self.searchParams.has('download')) {
		const name = doc.title.replace(/[^\w\- .ঀ-৿]/g, '').trim() || 'document';
		out.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}.pdf`);
	}
	return new Response(res.body, { status: res.status, headers: out });
}
