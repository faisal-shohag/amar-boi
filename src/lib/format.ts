export function duration(seconds: number): string {
	if (seconds < 60) return `${Math.round(seconds)}s`;
	const m = Math.round(seconds / 60);
	if (m < 60) return `${m} min`;
	const h = Math.floor(m / 60);
	return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
export function ago(ts: number | null | undefined): string {
	if (!ts) return 'never';
	const s = (ts - Date.now()) / 1000;
	for (const [unit, n] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]] as const)
		if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), unit);
	return 'just now';
}

export const STATUS_LABEL = { 'to-read': 'To read', reading: 'Reading', finished: 'Finished' } as const;
