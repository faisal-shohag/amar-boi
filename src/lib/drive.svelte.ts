import { toast } from 'svelte-sonner';
import { uploadToDrive } from './drive-upload.js';
import type { Doc } from './types.js';

export const drive = $state({ configured: false, connected: false, email: null as string | null, needsReconnect: false, loaded: false });

export async function refreshDrive() {
	const res = await fetch('/api/drive/status').catch(() => null);
	if (res?.ok) Object.assign(drive, await res.json(), { loaded: true });
}

/** Copy a non-Drive document's PDF into Google Drive and switch the document to it. */
export async function saveToDrive(doc: Pick<Doc, 'id' | 'title'>): Promise<Doc | null> {
	const id = toast.loading(`Downloading “${doc.title}”…`);
	try {
		const res = await fetch(`/api/pdf/${doc.id}`);
		if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? 'Could not download the PDF');
		const blob = await res.blob();
		const updated = await uploadToDrive(doc.id, blob, { mode: 'new' }, (f) =>
			toast.loading(`Uploading to Google Drive… ${Math.round(f * 100)}%`, { id })
		);
		toast.success('Saved to Google Drive', { id, description: 'The library now uses the Drive copy (folder “Shelf”).' });
		return updated;
	} catch (e) {
		toast.error((e as Error).message, { id });
		return null;
	}
}
