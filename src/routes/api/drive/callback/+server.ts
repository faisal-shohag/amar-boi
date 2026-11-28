import { error, redirect } from '@sveltejs/kit';
import { exchangeCode } from '#lib/server/drive.js';

export async function GET({ url, cookies }) {
	const expected = cookies.get('drive_oauth_state');
	cookies.delete('drive_oauth_state', { path: '/api/drive' });
	if (url.searchParams.get('error')) redirect(303, `/settings?drive=${encodeURIComponent(url.searchParams.get('error')!)}`);
	const code = url.searchParams.get('code');
	if (!code || !expected || url.searchParams.get('state') !== expected) error(400, 'Invalid or expired sign-in attempt — try Connect again');
	// granular consent: the user can untick Drive; send them back with guidance instead of an error page
	if (!url.searchParams.get('scope')?.includes('auth/drive')) redirect(303, '/settings?drive=no_drive_scope');
	await exchangeCode(code, url.origin);
	redirect(303, '/settings?drive=connected');
}
