/**
 * Tracks active reading time for a document: counts seconds only while the tab is
 * visible and the reader interacted within the last 2 minutes. Upserts to the server.
 */
export function trackSession(docId: string, getPage: () => number) {
	const s = { id: crypto.randomUUID(), started_at: Date.now(), seconds: 0, pages: new Set<number>([getPage()]) };
	let last = Date.now();
	let sent = -1;
	const IDLE = 120_000;

	const touch = () => (last = Date.now());
	const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
	for (const e of events) window.addEventListener(e, touch, { passive: true });

	const payload = () =>
		JSON.stringify({ id: s.id, started_at: s.started_at, ended_at: Date.now(), seconds: s.seconds, pages_read: s.pages.size });

	function flush(beacon = false) {
		if (s.seconds < 5 || s.seconds === sent) return;
		sent = s.seconds;
		const url = `/api/documents/${docId}/sessions`;
		if (beacon) navigator.sendBeacon(url, payload());
		else fetch(url, { method: 'POST', body: payload(), keepalive: true }).catch(() => {});
	}

	const tick = setInterval(() => {
		if (document.visibilityState === 'visible' && Date.now() - last < IDLE) {
			s.seconds++;
			s.pages.add(getPage());
		}
		if (s.seconds % 30 === 0) flush();
	}, 1000);

	const hide = () => document.visibilityState === 'hidden' && flush(true);
	const pagehide = () => flush(true);
	document.addEventListener('visibilitychange', hide);
	window.addEventListener('pagehide', pagehide);

	return {
		get seconds() {
			return s.seconds;
		},
		stop() {
			clearInterval(tick);
			for (const e of events) window.removeEventListener(e, touch);
			document.removeEventListener('visibilitychange', hide);
			window.removeEventListener('pagehide', pagehide);
			flush(true);
		}
	};
}
