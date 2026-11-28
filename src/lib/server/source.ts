import { error, isHttpError } from '@sveltejs/kit';
import { assertPublicUrl } from './guard.js';
import { drive, driveConfigured } from './drive.js';

export interface SourceDoc {
	url: string;
	drive_file_id: string | null;
}

const publicDriveUrl = (id: string) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;

/** Fetch a public URL, following redirects by hand so every hop passes the SSRF guard. */
async function fetchPublic(url: string, headers: Record<string, string>, signal?: AbortSignal) {
	let target = url;
	for (let hop = 0; hop < 6; hop++) {
		await assertPublicUrl(target);
		const res = await fetch(target, { headers, redirect: 'manual', signal }).catch(() => undefined);
		if (!res) error(502, 'Could not reach the PDF host');
		const loc = res.headers.get('location');
		if (res.status >= 300 && res.status < 400 && loc) {
			target = new URL(loc, target).toString();
			continue;
		}
		if (res.status >= 300) error(502, `PDF host answered ${res.status}`);
		if ((res.headers.get('content-type') ?? '').includes('text/html')) {
			await res.body?.cancel();
			error(502, 'Link returned a web page, not a PDF (is the file public / shared with "anyone with the link"?)');
		}
		return res;
	}
	error(502, 'PDF host redirected too many times');
}

/**
 * Open a document's bytes. Drive files go through the Drive API when Drive is connected
 * (private files work); otherwise the public link is used.
 */
export async function openSource(doc: SourceDoc, opts: { range?: string | null; signal?: AbortSignal } = {}) {
	const headers: Record<string, string> = { 'accept-encoding': 'identity', 'user-agent': 'Mozilla/5.0 PDFReader' };
	if (opts.range) headers.range = opts.range;

	if (doc.drive_file_id && driveConfigured()) {
		try {
			const res = await drive(`/drive/v3/files/${encodeURIComponent(doc.drive_file_id)}?alt=media&supportsAllDrives=true`, {
				headers,
				signal: opts.signal
			});
			if (res.ok) return { res, ranges: true };
			const msg = (await res.json().catch(() => null))?.error?.message;
			if (res.status !== 404 && res.status !== 403) error(502, `Google Drive: ${msg ?? res.statusText}`);
			// 403/404: maybe not our Drive's file — try the public link below
		} catch (e) {
			// 409/503 = Drive not connected / not configured: fall back to the public link
			if (!(isHttpError(e) && (e.status === 409 || e.status === 503))) throw e;
		}
	}
	const res = await fetchPublic(doc.drive_file_id ? publicDriveUrl(doc.drive_file_id) : doc.url, headers, opts.signal);
	return { res, ranges: res.headers.get('accept-ranges') === 'bytes' };
}
