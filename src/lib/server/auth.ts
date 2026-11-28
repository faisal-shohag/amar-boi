import { APP_PASSWORD, TOKEN_SECRET } from '$app/env/private';
import type { Cookies } from '@sveltejs/kit';
import { sign, verify } from './crypto.js';

export const AUTH_COOKIE = 'shelf_auth';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export const gateEnabled = () => !!APP_PASSWORD;

export function isAuthed(cookies: Cookies) {
	if (!APP_PASSWORD) return true;
	if (!TOKEN_SECRET) return false; // misconfigured: refuse rather than run open
	const v = verify(cookies.get(AUTH_COOKIE), TOKEN_SECRET);
	return !!v && Number(v.split(':')[1]) > Date.now();
}

export function setAuthCookie(cookies: Cookies, secure: boolean) {
	cookies.set(AUTH_COOKIE, sign(`ok:${Date.now() + MAX_AGE * 1000}`, TOKEN_SECRET!), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure,
		maxAge: MAX_AGE
	});
}
