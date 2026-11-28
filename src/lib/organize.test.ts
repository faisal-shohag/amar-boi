import { describe, it, expect } from 'vitest';
import { buildRemap, rotateData, rotatePoint, addRot } from './organize';

describe('buildRemap', () => {
	it('maps first occurrence and drops deleted pages', () => {
		const m = buildRemap([
			{ src: 3, rot: 0 },
			{ src: 1, rot: 90 },
			{ src: 3, rot: 0 } // duplicate: annotations stay on the first copy
		]);
		expect(m.get(3)).toEqual({ to: 1, rot: 0 });
		expect(m.get(1)).toEqual({ to: 2, rot: 90 });
		expect(m.has(2)).toBe(false);
	});
});

describe('rotatePoint', () => {
	const w = 100;
	const h = 200;
	it('rotates corners clockwise', () => {
		// top-left goes to top-right of the rotated (200×100) page
		expect(rotatePoint([0, 0], 90, w, h)).toEqual([200, 0]);
		expect(rotatePoint([0, 0], 180, w, h)).toEqual([100, 200]);
		expect(rotatePoint([0, 0], 270, w, h)).toEqual([0, 100]);
	});
	it('four quarter turns return to start', () => {
		let p: [number, number] = [12, 34];
		let dims: [number, number] = [w, h];
		for (let i = 0; i < 4; i++) {
			p = rotatePoint(p, 90, dims[0], dims[1]);
			dims = [dims[1], dims[0]];
		}
		expect(p).toEqual([12, 34]);
	});
});

describe('rotateData', () => {
	it('keeps rects normalized and points/notes rotated', () => {
		const d = rotateData({ rects: [[10, 20, 30, 5]], points: [[0, 0]], x: 1, y: 2 }, 90, 100, 200);
		expect(d.rects).toEqual([[175, 10, 5, 30]]);
		expect(d.points).toEqual([[200, 0]]);
		expect([d.x, d.y]).toEqual([198, 1]);
	});
	it('is identity for 0', () => {
		const data = { points: [[1, 2]] as [number, number][] };
		expect(rotateData(data, 0, 10, 10)).toBe(data);
	});
});

describe('addRot', () => {
	it('wraps both directions', () => {
		expect(addRot(270, 90)).toBe(0);
		expect(addRot(0, -90)).toBe(270);
	});
});
