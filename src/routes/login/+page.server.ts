import { fail, redirect } from '@sveltejs/kit';
import { APP_PASSWORD, TOKEN_SECRET } from '$app/env/private';
import { safeEqual } from '#lib/server/crypto.js';
import { gateEnabled, isAuthed, setAuthCookie } from '#lib/server/auth.js';

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/');

export function load({ cookies, url }) {
	if (!gateEnabled() || isAuthed(cookies)) redirect(303, safeNext(url.searchParams.get('next')));
	return { misconfigured: !TOKEN_SECRET };
}

// simple brute-force brake (per server instance)
let failures = 0;
let lockedUntil = 0;

export const actions = {
	default: async ({ request, cookies, url }) => {
		if (!TOKEN_SECRET) return fail(500, { message: 'Server misconfigured: TOKEN_SECRET is required with APP_PASSWORD' });
		if (Date.now() < lockedUntil) return fail(429, { message: 'Too many attempts — wait a minute' });
		const password = String((await request.formData()).get('password') ?? '');
		if (!APP_PASSWORD || !safeEqual(password, APP_PASSWORD)) {
			if (++failures >= 5) (lockedUntil = Date.now() + 60_000), (failures = 0);
			await new Promise((r) => setTimeout(r, 400));
			return fail(401, { message: 'Wrong password' });
		}
		failures = 0;
		setAuthCookie(cookies, url.protocol === 'https:');
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
