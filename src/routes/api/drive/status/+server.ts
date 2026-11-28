import { json } from '@sveltejs/kit';
import { status } from '#lib/server/drive.js';

export async function GET() {
	return json(await status());
}
