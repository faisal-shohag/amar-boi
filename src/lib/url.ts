/** Google Drive file id from any Drive share/download link, else null. */
export function driveFileId(input: string): string | null {
	let url: URL;
	try {
		url = new URL(input.trim());
	} catch {
		return null;
	}
	if (!/(^|\.)(drive|docs)\.google\.com$|^drive\.usercontent\.google\.com$/.test(url.hostname)) return null;
	const id = url.pathname.match(/\/d\/([\w-]{10,})/)?.[1] ?? url.searchParams.get('id');
	return id && /^[\w-]{10,}$/.test(id) ? id : null;
}

/** Turn Google Drive share links into a direct download URL; other URLs unchanged. */
export function normalizePdfUrl(input: string): string {
	const url = new URL(input.trim());
	if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http(s) URLs');
	const id = driveFileId(input);
	if (id) return `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
	return url.toString();
}

/** Readable default title from the URL's file name. */
export function titleFromUrl(input: string): string {
	try {
		const url = new URL(input);
		const last = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() ?? '');
		const name = last.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
		if (name && !/^(download|view|uc|open)$/i.test(name))
			return name.replace(/\b\w/g, (c) => c.toUpperCase());
		return url.hostname;
	} catch {
		return 'Untitled';
	}
}

/** True for loopback, private, link-local, CGNAT, multicast, unspecified and ULA addresses. */
export function isPrivateIp(ip: string): boolean {
	const v4 = ip.replace(/^::ffff:/i, '');
	const m = v4.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
	if (m) {
		const a = Number(m[1]);
		const b = Number(m[2]);
		return (
			a === 0 ||
			a === 10 ||
			a === 127 ||
			a >= 224 ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			(a === 100 && b >= 64 && b <= 127)
		);
	}
	const v6 = ip.toLowerCase();
	return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
}
