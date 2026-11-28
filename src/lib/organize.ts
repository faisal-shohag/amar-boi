import type { AnnotationData } from './types.js';

export type Rot = 0 | 90 | 180 | 270;

/** One page in the organized output: `src` = 1-based page of the original, `rot` = extra clockwise rotation. */
export interface OrgItem {
	id: string;
	src: number;
	rot: Rot;
}

/** Where each original page ends up (first occurrence wins); pages missing from the map were deleted. */
export function buildRemap(items: Pick<OrgItem, 'src' | 'rot'>[]) {
	const map = new Map<number, { to: number; rot: Rot }>();
	items.forEach((it, i) => {
		if (!map.has(it.src)) map.set(it.src, { to: i + 1, rot: it.rot });
	});
	return map;
}

/**
 * Rotate a point on a page of displayed size (w, h) clockwise by `rot`.
 * The result is in the rotated page's coordinate space (size h×w for 90/270).
 */
export function rotatePoint([x, y]: [number, number], rot: Rot, w: number, h: number): [number, number] {
	switch (rot) {
		case 90:
			return [h - y, x];
		case 180:
			return [w - x, h - y];
		case 270:
			return [y, w - x];
		default:
			return [x, y];
	}
}

/** Annotation geometry after its page is rotated clockwise by `rot` (stored coords are page units). */
export function rotateData(data: AnnotationData, rot: Rot, w: number, h: number): AnnotationData {
	if (!rot) return data;
	const out: AnnotationData = {};
	if (data.points) out.points = data.points.map((p) => rotatePoint(p, rot, w, h));
	if (data.rects)
		out.rects = data.rects.map(([x, y, rw, rh]) => {
			const [ax, ay] = rotatePoint([x, y], rot, w, h);
			const [bx, by] = rotatePoint([x + rw, y + rh], rot, w, h);
			return [Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)];
		});
	if (data.x !== undefined && data.y !== undefined) [out.x, out.y] = rotatePoint([data.x, data.y], rot, w, h);
	return out;
}

export const addRot = (a: Rot, b: number) => ((((a + b) % 360) + 360) % 360) as Rot;
