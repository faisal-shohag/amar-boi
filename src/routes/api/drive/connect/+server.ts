import { redirect } from '@sveltejs/kit';
import { randomBytes } from 'node:crypto';
import { authUrl } from '#lib/server/drive.js';

export function GET({ url, cookies }) {
	const state = randomBytes(16).toString('base64url');
	cookies.set('drive_oauth_state', state, {
		path: '/api/drive',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: 600
	});
	redirect(303, authUrl(url.origin, state), { external: ['https://accounts.google.com'] });
}
