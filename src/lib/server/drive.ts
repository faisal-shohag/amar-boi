import { error } from '@sveltejs/kit';
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_SECRET } from '$app/env/private';
import { kvDelete, kvGet, kvSet } from './db.js';
import { open, seal } from './crypto.js';

/**
 * Google Drive via plain REST (no googleapis dependency).
 * Single-user app: one refresh token, stored encrypted in app_kv.
 */
const SCOPES = 'https://www.googleapis.com/auth/drive openid email';
const K = { refresh: 'drive_refresh', email: 'drive_email', folder: 'drive_folder', broken: 'drive_needs_reconnect' };
export const FOLDER_NAME = 'Shelf';

export const driveConfigured = () => !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && TOKEN_SECRET);

function requireConfig() {
	if (!driveConfigured()) error(503, 'Google Drive is not configured (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_SECRET)');
}

export const redirectUri = (origin: string) => `${origin}/api/drive/callback`;

export function authUrl(origin: string, state: string) {
	requireConfig();
	const q = new URLSearchParams({
		client_id: GOOGLE_CLIENT_ID!,
		redirect_uri: redirectUri(origin),
		response_type: 'code',
		scope: SCOPES,
		access_type: 'offline',
		prompt: 'consent', // always return a refresh token
		include_granted_scopes: 'true',
		state
	});
	return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenRequest(params: Record<string, string>) {
	const res = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID!, client_secret: GOOGLE_CLIENT_SECRET!, ...params })
	});
	const data = await res.json().catch(() => ({}));
	return { ok: res.ok, data } as { ok: boolean; data: Record<string, string | number> };
}

let cached: { token: string; exp: number } | null = null;

export async function exchangeCode(code: string, origin: string) {
	requireConfig();
	const { ok, data } = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: redirectUri(origin) });
	if (!ok || !data.refresh_token) error(502, `Google sign-in failed: ${data.error_description ?? data.error ?? 'no refresh token'}`);
	if (!String(data.scope ?? '').includes('auth/drive')) error(400, 'Drive permission was not granted — tick the Drive checkbox on the Google consent screen');
	// id_token comes straight from Google over TLS; we only read the email claim for display
	const payload = JSON.parse(Buffer.from(String(data.id_token ?? '').split('.')[1] ?? '', 'base64url').toString() || '{}');
	await kvSet(K.refresh, seal(String(data.refresh_token), TOKEN_SECRET!));
	await kvSet(K.email, String(payload.email ?? 'Google account'));
	await kvDelete(K.broken, K.folder);
	cached = { token: String(data.access_token), exp: Date.now() + (Number(data.expires_in) - 60) * 1000 };
}

export async function accessToken(): Promise<string> {
	requireConfig();
	if (cached && cached.exp > Date.now()) return cached.token;
	const sealed = await kvGet(K.refresh);
	if (!sealed) error(409, 'Google Drive is not connected — connect it in Settings');
	let refresh: string;
	try {
		refresh = open(sealed, TOKEN_SECRET!);
	} catch {
		error(409, 'Stored Drive login is unreadable (TOKEN_SECRET changed?) — reconnect in Settings');
	}
	const { ok, data } = await tokenRequest({ refresh_token: refresh, grant_type: 'refresh_token' });
	if (!ok) {
		if (data.error === 'invalid_grant') await kvSet(K.broken, '1');
		error(409, 'Google Drive login expired — reconnect in Settings');
	}
	cached = { token: String(data.access_token), exp: Date.now() + (Number(data.expires_in) - 60) * 1000 };
	return cached.token;
}

export async function status() {
	if (!driveConfigured()) return { configured: false, connected: false, email: null, needsReconnect: false };
	const [refresh, email, broken] = await Promise.all([kvGet(K.refresh), kvGet(K.email), kvGet(K.broken)]);
	return { configured: true, connected: !!refresh && !broken, email: email ?? null, needsReconnect: !!broken };
}

export async function disconnect() {
	const sealed = await kvGet(K.refresh);
	if (sealed && TOKEN_SECRET) {
		try {
			await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(open(sealed, TOKEN_SECRET))}`, { method: 'POST' });
		} catch {
			/* revoking is best effort */
		}
	}
	cached = null;
	await kvDelete(K.refresh, K.email, K.folder, K.broken);
}

/** Authenticated fetch against googleapis.com; retries once on 401 with a fresh token. */
export async function drive(path: string, init: RequestInit = {}): Promise<Response> {
	for (let attempt = 0; attempt < 2; attempt++) {
		const headers = new Headers(init.headers);
		headers.set('authorization', `Bearer ${await accessToken()}`);
		const res = await fetch(`https://www.googleapis.com${path}`, { ...init, headers });
		if (res.status !== 401 || attempt) return res;
		cached = null;
	}
	throw new Error('unreachable');
}

async function driveJson<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await drive(path, init);
	const data = await res.json().catch(() => ({}));
	if (!res.ok) error(res.status === 404 ? 404 : 502, `Google Drive: ${data?.error?.message ?? res.statusText}`);
	return data as T;
}

export interface DriveFile {
	id: string;
	name: string;
	mimeType: string;
	size?: string;
	trashed?: boolean;
	capabilities?: { canEdit?: boolean };
}

export function fileMeta(id: string) {
	return driveJson<DriveFile>(
		`/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,trashed,capabilities(canEdit)&supportsAllDrives=true`
	);
}

/** The app's "Shelf" folder in My Drive (found or created, id cached). */
export async function ensureFolder(): Promise<string> {
	const known = await kvGet(K.folder);
	if (known) {
		const f = await fileMeta(known).catch(() => null);
		if (f && !f.trashed) return known;
	}
	const q = encodeURIComponent(`name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and 'root' in parents and trashed = false`);
	const found = await driveJson<{ files: DriveFile[] }>(`/drive/v3/files?q=${q}&fields=files(id)&pageSize=1`);
	const id =
		found.files[0]?.id ??
		(
			await driveJson<DriveFile>('/drive/v3/files?fields=id', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
			})
		).id;
	await kvSet(K.folder, id);
	return id;
}

/**
 * Start a resumable upload; the browser then PUTs the bytes to the returned session URI directly
 * (Google allows the CORS request because the session was created with the app's Origin).
 * `fileId` replaces that file's content in place (same id/link, previous version kept in Drive history).
 */
export async function startUpload(opts: { name: string; fileId?: string }, origin: string, size?: number) {
	const headers: Record<string, string> = {
		'content-type': 'application/json; charset=UTF-8',
		'x-upload-content-type': 'application/pdf',
		origin
	};
	if (size) headers['x-upload-content-length'] = String(size);
	const res = opts.fileId
		? await drive(`/upload/drive/v3/files/${encodeURIComponent(opts.fileId)}?uploadType=resumable&supportsAllDrives=true`, {
				method: 'PATCH',
				headers,
				body: JSON.stringify({})
			})
		: await drive('/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
				method: 'POST',
				headers,
				body: JSON.stringify({ name: opts.name, mimeType: 'application/pdf', parents: [await ensureFolder()] })
			});
	const location = res.headers.get('location');
	if (!res.ok || !location) {
		const data = await res.json().catch(() => ({}));
		error(502, `Google Drive refused the upload: ${data?.error?.message ?? res.statusText}`);
	}
	return location;
}

export const driveViewUrl = (id: string) => `https://drive.google.com/file/d/${id}/view`;
