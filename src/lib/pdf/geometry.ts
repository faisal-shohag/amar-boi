import { getStroke } from 'perfect-freehand';

export type Rect = [number, number, number, number]; // x, y, w, h

/** Map a client (screen) point into the SVG's user space (PDF page units). Handles zoom + CSS rotation. */
export function clientToSvg(svg: SVGSVGElement, x: number, y: number): [number, number] {
	const m = svg.getScreenCTM();
	if (!m) return [0, 0];
	const p = new DOMPoint(x, y).matrixTransform(m.inverse());
	return [p.x, p.y];
}

/** Convert DOMRects (e.g. from a text selection) to page-space rects. */
export function clientRectsToSvg(svg: SVGSVGElement, rects: Iterable<DOMRect>): Rect[] {
	const out: Rect[] = [];
	for (const r of rects) {
		if (r.width < 1 || r.height < 1) continue;
		const [x1, y1] = clientToSvg(svg, r.left, r.top);
		const [x2, y2] = clientToSvg(svg, r.right, r.bottom);
		out.push([Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)]);
	}
	return mergeRects(out);
}

/** Merge rects on the same line that touch or overlap; drops rects contained in others. */
export function mergeRects(input: Rect[]): Rect[] {
	const rects = input.map((r) => [...r] as Rect).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
	const out: Rect[] = [];
	for (const r of rects) {
		const last = out.find((o) => {
			const sameLine = Math.abs(o[1] + o[3] / 2 - (r[1] + r[3] / 2)) < Math.min(o[3], r[3]) * 0.5;
			const gap = Math.max(o[3], r[3]) * 0.6;
			return sameLine && r[0] <= o[0] + o[2] + gap && r[0] + r[2] >= o[0] - gap;
		});
		if (!last) {
			out.push(r);
			continue;
		}
		const x = Math.min(last[0], r[0]);
		const y = Math.min(last[1], r[1]);
		last[2] = Math.max(last[0] + last[2], r[0] + r[2]) - x;
		last[3] = Math.max(last[1] + last[3], r[1] + r[3]) - y;
		last[0] = x;
		last[1] = y;
	}
	return out;
}

/** Smooth filled outline path for a freehand stroke. */
export function strokePath(points: [number, number][], size: number, marker = false): string {
	const outline = getStroke(points, {
		size,
		thinning: marker ? 0 : 0.5,
		smoothing: 0.6,
		streamline: 0.45,
		simulatePressure: !marker,
		last: true
	});
	if (outline.length < 2) return '';
	const d = outline.reduce(
		(acc, [x0, y0], i, arr) => {
			const [x1, y1] = arr[(i + 1) % arr.length];
			acc.push(x0.toFixed(2), y0.toFixed(2), ((x0 + x1) / 2).toFixed(2), ((y0 + y1) / 2).toFixed(2));
			return acc;
		},
		['M', ...outline[0].map((n) => n.toFixed(2)), 'Q']
	);
	return d.join(' ') + ' Z';
}

/** Bounding box of an annotation's geometry. */
export function bbox(data: { points?: [number, number][]; rects?: Rect[]; x?: number; y?: number }): Rect {
	const xs: number[] = [];
	const ys: number[] = [];
	for (const [x, y] of data.points ?? []) xs.push(x), ys.push(y);
	for (const [x, y, w, h] of data.rects ?? []) xs.push(x, x + w), ys.push(y, y + h);
	if (data.x !== undefined && data.y !== undefined) xs.push(data.x), ys.push(data.y);
	if (!xs.length) return [0, 0, 0, 0];
	const x = Math.min(...xs);
	const y = Math.min(...ys);
	return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}
