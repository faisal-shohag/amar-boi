import { error } from '@sveltejs/kit';
import type { AnnotationData } from '#lib/types.js';

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5;
const tuple = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(isNum);

/** Validate untrusted annotation geometry; keeps only known numeric fields. */
export function cleanData(raw: unknown): AnnotationData {
	if (!raw || typeof raw !== 'object') error(400, 'data required');
	const d = raw as Record<string, unknown>;
	const out: AnnotationData = {};
	if (d.points !== undefined) {
		if (!Array.isArray(d.points) || d.points.length > 5000 || !d.points.every((p) => tuple(p, 2)))
			error(400, 'Bad points');
		out.points = d.points as [number, number][];
	}
	if (d.rects !== undefined) {
		if (!Array.isArray(d.rects) || d.rects.length > 500 || !d.rects.every((r) => tuple(r, 4)))
			error(400, 'Bad rects');
		out.rects = d.rects as [number, number, number, number][];
	}
	if (d.x !== undefined || d.y !== undefined) {
		if (!isNum(d.x) || !isNum(d.y)) error(400, 'Bad x/y');
		out.x = d.x as number;
		out.y = d.y as number;
	}
	return out;
}
