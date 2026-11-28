import { error, json, redirect } from '@sveltejs/kit';
import { initDb } from '#lib/server/db.js';
import { gateEnabled, isAuthed } from '#lib/server/auth.js';
import { dev } from '$app/env';
import type { Handle } from '@sveltejs/kit/hooks';

export const handle: Handle = async ({ event, resolve }) => {
	// a deployed instance without a password would expose the owner's Google Drive
	if (!dev && !gateEnabled()) error(503, 'Server not configured: set APP_PASSWORD (and TOKEN_SECRET)');
	await initDb();
	const path = event.url.pathname;
	if (path !== '/login' && !isAuthed(event.cookies)) {
		if (path.startsWith('/api/')) return json({ message: 'Login required' }, { status: 401 });
		if (event.request.method !== 'GET') error(401, 'Login required');
		redirect(303, `/login?next=${encodeURIComponent(path + event.url.search)}`);
	}
	return resolve(event);
};
