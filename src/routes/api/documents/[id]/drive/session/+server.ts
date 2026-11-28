import { error, json } from '@sveltejs/kit';
import { one } from '#lib/server/db.js';
import { body, num, oneOf } from '#lib/server/guard.js';
import { fileMeta, startUpload } from '#lib/server/drive.js';

/** Create a resumable Drive upload for this document: a new file, or new content for its Drive file. */
export async function POST({ params, request, url }) {
	const b = await body(request);
	const mode = oneOf(b, 'mode', ['new', 'replace'] as const) ?? 'new';
	const size = num(b, 'size', 1, 5e9);
	const doc = await one<{ title: string; drive_file_id: string | null }>(
		`SELECT title, drive_file_id FROM documents WHERE id = ?`,
		[params.id]
	);
	if (!doc) error(404, 'Not found');
	if (mode === 'replace') {
		if (!doc.drive_file_id) error(400, 'This document is not on Google Drive');
		const meta = await fileMeta(doc.drive_file_id);
		if (meta.capabilities?.canEdit === false) error(403, 'Your Google account can view but not edit this Drive file — use "Save as copy"');
	}
	const name = `${doc.title.replace(/[\/:*?"<>|]/g, ' ').trim() || 'document'}.pdf`;
	const sessionUri = await startUpload({ name, fileId: mode === 'replace' ? doc.drive_file_id! : undefined }, url.origin, size);
	return json({ sessionUri });
}
