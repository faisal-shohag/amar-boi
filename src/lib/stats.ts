/** Local-date key (YYYY-MM-DD) for a timestamp. */
export function dayKey(ts: number) {
	const d = new Date(ts);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Sum seconds per local day. */
export function perDay(sessions: { started_at: number; seconds: number }[]) {
	const m = new Map<string, number>();
	for (const s of sessions) m.set(dayKey(s.started_at), (m.get(dayKey(s.started_at)) ?? 0) + s.seconds);
	return m;
}

/** Consecutive days (ending today, or yesterday if nothing yet today) with at least `min` seconds. */
export function streak(days: Map<string, number>, now = Date.now(), min = 60) {
	let n = 0;
	const d = new Date(now);
	if ((days.get(dayKey(d.getTime())) ?? 0) < min) d.setDate(d.getDate() - 1);
	while ((days.get(dayKey(d.getTime())) ?? 0) >= min) {
		n++;
		d.setDate(d.getDate() - 1);
	}
	return n;
}
