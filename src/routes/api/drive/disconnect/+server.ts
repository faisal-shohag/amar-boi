import { json } from '@sveltejs/kit';
import { disconnect } from '#lib/server/drive.js';

export async function POST() {
	await disconnect();
	return json({ ok: true });
}
