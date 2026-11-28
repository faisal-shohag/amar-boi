import { toast } from 'svelte-sonner';

/** JSON fetch helper; shows a toast and throws on failure. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
	let res: Response;
	try {
		res = await fetch(path, {
			method,
			headers: body === undefined ? {} : { 'content-type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body)
		});
	} catch {
		toast.error('Network error — change not saved');
		throw new Error('network');
	}
	if (!res.ok) {
		const msg = (await res.json().catch(() => null))?.message ?? res.statusText;
		toast.error(msg);
		throw new Error(msg);
	}
	return (res.status === 204 ? undefined : await res.json()) as T;
}
