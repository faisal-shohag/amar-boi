import { api } from './api.js';
import type { Doc } from './types.js';

type Progress = (fraction: number) => void;

/** PUT the whole file to Google in one request (progress via XHR). Rejects with 'cors' if blocked. */
function putDirect(sessionUri: string, blob: Blob, onProgress: Progress): Promise<string> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open('PUT', sessionUri);
		xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
		xhr.onload = () => {
			if (xhr.status >= 200 && xhr.status < 300) {
				try {
					resolve(JSON.parse(xhr.responseText).id);
				} catch {
					reject(new Error('Google Drive returned an unexpected response'));
				}
			} else reject(new Error(`Google Drive upload failed (${xhr.status})`));
		};
		xhr.onerror = () => reject(new Error('cors')); // status 0: network or CORS refusal
		xhr.send(blob);
	});
}

/** Fallback: send 4 MB chunks through our server (works when direct CORS PUT is refused). */
async function putRelayed(sessionUri: string, blob: Blob, onProgress: Progress): Promise<string> {
	const CHUNK = 4 * 1024 * 1024; // multiple of 256 KiB, under serverless body limits
	for (let start = 0; start < blob.size; start += CHUNK) {
		const end = Math.min(start + CHUNK, blob.size);
		const res = await fetch(`/api/drive/relay?session=${encodeURIComponent(sessionUri)}`, {
			method: 'PUT',
			headers: { 'content-range': `bytes ${start}-${end - 1}/${blob.size}` },
			body: blob.slice(start, end)
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(data.message ?? 'Upload failed');
		onProgress(end / blob.size);
		if (data.done) return data.id;
	}
	throw new Error('Upload ended without a file id');
}

/**
 * Upload PDF bytes to Google Drive for a document.
 * - mode 'new': new file in the Shelf folder; the document is switched to it (or a copy entry is created)
 * - mode 'replace': new content for the document's existing Drive file (same link)
 */
export async function uploadToDrive(
	docId: string,
	blob: Blob,
	opts: { mode: 'new' | 'replace'; asCopy?: boolean; title?: string },
	onProgress: Progress = () => {}
): Promise<Doc> {
	const { sessionUri } = await api<{ sessionUri: string }>('POST', `/api/documents/${docId}/drive/session`, {
		mode: opts.mode,
		size: blob.size
	});
	let fileId: string;
	try {
		fileId = await putDirect(sessionUri, blob, onProgress);
	} catch (e) {
		if ((e as Error).message !== 'cors') throw e;
		onProgress(0);
		fileId = await putRelayed(sessionUri, blob, onProgress);
	}
	return api<Doc>('POST', `/api/documents/${docId}/drive/commit`, { fileId, asCopy: !!opts.asCopy, title: opts.title });
}
