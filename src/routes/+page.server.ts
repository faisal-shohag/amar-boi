import { all } from '#lib/server/db.js';
import { listDocs } from '#lib/server/queries.js';
import type { Collection } from '#lib/types.js';

export async function load() {
	const [docs, collections, time] = await Promise.all([
		listDocs(),
		all<Collection>(`SELECT id, name, color FROM collections ORDER BY name`),
		all<{ document_id: string; seconds: number }>(
			`SELECT document_id, SUM(seconds) AS seconds FROM reading_sessions GROUP BY document_id`
		)
	]);
	return { docs, collections, time: Object.fromEntries(time.map((t) => [t.document_id, Number(t.seconds)])) };
}
