import { all, one } from '#lib/server/db.js';

export async function load() {
	const since = Date.now() - 400 * 86400_000; // enough history for streaks
	const [sessions, perDoc, counts] = await Promise.all([
		all<{ started_at: number; seconds: number; pages_read: number }>(
			`SELECT started_at, seconds, pages_read FROM reading_sessions WHERE started_at >= ? ORDER BY started_at`,
			[since]
		),
		all<{ id: string; title: string; thumbnail: string | null; seconds: number; status: string }>(
			`SELECT d.id, d.title, d.thumbnail, d.status, SUM(s.seconds) AS seconds FROM reading_sessions s
			 JOIN documents d ON d.id = s.document_id GROUP BY d.id ORDER BY seconds DESC LIMIT 10`
		),
		one<{ total: number; finished: number; reading: number; annotations: number }>(
			`SELECT COUNT(*) AS total, SUM(status = 'finished') AS finished, SUM(status = 'reading') AS reading,
			 (SELECT COUNT(*) FROM annotations) AS annotations FROM documents`
		)
	]);
	return { sessions, perDoc, counts };
}
