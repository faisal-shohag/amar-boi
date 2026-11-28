import { error, json } from '@sveltejs/kit';
import { db, one } from '#lib/server/db.js';
import { getDoc } from '#lib/server/queries.js';
import { body, str, ID } from '#lib/server/guard.js';
import { driveViewUrl, fileMeta } from '#lib/server/drive.js';

/**
 * After the browser finished uploading: point this document at the Drive file,
 * or (asCopy) create a new library entry for it.
 */
export async function POST({ params, request }) {
	const b = await body(request);
	const fileId = str(b, 'fileId', 200, true)!;
	if (!/^[\w-]{10,}$/.test(fileId)) error(400, 'Bad fileId');
	const meta = await fileMeta(fileId);
	if (meta.trashed || meta.mimeType !== 'application/pdf') error(400, 'Uploaded Drive file is not a PDF');
	const doc = await getDoc(params.id);
	if (!doc) error(404, 'Not found');

	if (b.asCopy === true) {
		const id = crypto.randomUUID();
		const title = (str(b, 'title', 300)?.trim() || `${doc.title} (copy)`).slice(0, 300);
		if (doc.collection_id && !ID.test(doc.collection_id)) error(400, 'Bad collection');
		await db.execute({
			sql: `INSERT INTO documents (id, title, url, collection_id, tags, created_at, drive_file_id, source_url)
			      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			args: [id, title, driveViewUrl(fileId), doc.collection_id, JSON.stringify(doc.tags), Date.now(), fileId, doc.url]
		});
		return json(await getDoc(id), { status: 201 });
	}

	await db.execute({
		sql: `UPDATE documents SET drive_file_id = ?, url = ?,
		      source_url = CASE WHEN drive_file_id IS NULL THEN COALESCE(source_url, url) ELSE source_url END
		      WHERE id = ?`,
		args: [fileId, driveViewUrl(fileId), params.id]
	});
	return json(await getDoc(params.id));
}
