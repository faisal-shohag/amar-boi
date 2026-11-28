import { describe, it, expect } from 'vitest';
import { swipeDirection } from './gestures';

describe('swipeDirection', () => {
	it('left swipe goes forward, right swipe goes back', () => {
		expect(swipeDirection(-120, 10, 250)).toBe(1);
		expect(swipeDirection(120, -10, 250)).toBe(-1);
	});
	it('ignores short, slow or mostly vertical moves', () => {
		expect(swipeDirection(-30, 0, 200)).toBe(0);
		expect(swipeDirection(-120, 0, 1200)).toBe(0);
		expect(swipeDirection(-80, 90, 200)).toBe(0);
	});
});
