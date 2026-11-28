import { describe, it, expect } from 'vitest';
import { mergeRects, bbox, strokePath } from './geometry';

describe('mergeRects', () => {
	it('merges adjacent spans on one line', () => {
		expect(mergeRects([[10, 100, 40, 12], [52, 100, 30, 12]])).toEqual([[10, 100, 72, 12]]);
	});
	it('keeps separate lines apart', () => {
		expect(mergeRects([[10, 100, 40, 12], [10, 120, 40, 12]])).toHaveLength(2);
	});
	it('drops duplicates / contained rects', () => {
		expect(mergeRects([[10, 100, 80, 12], [20, 101, 10, 10]])).toEqual([[10, 100, 80, 12]]);
	});
	it('does not merge far-apart spans on the same line', () => {
		expect(mergeRects([[10, 100, 20, 10], [300, 100, 20, 10]])).toHaveLength(2);
	});
});

describe('bbox', () => {
	it('covers points, rects and note anchors', () => {
		expect(bbox({ points: [[5, 5], [15, 25]] })).toEqual([5, 5, 10, 20]);
		expect(bbox({ rects: [[0, 0, 10, 10], [20, 20, 5, 5]] })).toEqual([0, 0, 25, 25]);
		expect(bbox({ x: 3, y: 4 })).toEqual([3, 4, 0, 0]);
	});
});

describe('strokePath', () => {
	it('builds a closed path', () => {
		const d = strokePath([[0, 0], [10, 10], [20, 5]], 4);
		expect(d.startsWith('M')).toBe(true);
		expect(d.endsWith('Z')).toBe(true);
	});
});
