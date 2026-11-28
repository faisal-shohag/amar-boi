import type { Reader } from './reader.svelte.js';

const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/**
 * Two-finger pinch zoom. While pinching, `target` is scaled with CSS for instant feedback;
 * on release the real zoom is applied once (pages re-render at the new scale).
 * The browser's own page zoom is disabled on `node` (touch-action) so it doesn't zoom the whole UI.
 */
export function pinchZoom(node: HTMLElement, opts: { reader: Reader; target: () => HTMLElement | null }) {
	let start = 0;
	let ratio = 1;
	node.style.touchAction = 'pan-x pan-y';

	function begin(e: TouchEvent) {
		if (e.touches.length !== 2) return;
		start = dist(e.touches);
		ratio = 1;
		const t = opts.target();
		if (!t) return;
		const r = t.getBoundingClientRect();
		const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left;
		const my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
		t.style.transformOrigin = `${mx}px ${my}px`;
	}
	function move(e: TouchEvent) {
		if (!start || e.touches.length !== 2) return;
		e.preventDefault();
		ratio = Math.min(4, Math.max(0.25, dist(e.touches) / start));
		const t = opts.target();
		if (t) t.style.transform = `scale(${ratio})`;
	}
	function end(e: TouchEvent) {
		if (!start || e.touches.length >= 2) return;
		start = 0;
		const t = opts.target();
		if (t) t.style.transform = '';
		if (Math.abs(ratio - 1) > 0.03) opts.reader.zoomBy(ratio);
	}

	// capture: BookView stops touch propagation at its container (to keep page-flip out of mid-page touches)
	node.addEventListener('touchstart', begin, { capture: true, passive: true });
	node.addEventListener('touchmove', move, { capture: true, passive: false });
	node.addEventListener('touchend', end, true);
	node.addEventListener('touchcancel', end, true);
	return {
		update(next: typeof opts) {
			opts = next;
		},
		destroy() {
			node.removeEventListener('touchstart', begin, true);
			node.removeEventListener('touchmove', move, true);
			node.removeEventListener('touchend', end, true);
			node.removeEventListener('touchcancel', end, true);
		}
	};
}

/** Decide whether a finished one-finger touch was a page-turn swipe: -1 back, 1 forward, 0 none. */
export function swipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
	if (ms > 700 || Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
	return dx < 0 ? 1 : -1;
}
