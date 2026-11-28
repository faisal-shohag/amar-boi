import { describe, it, expect } from 'vitest';
import { perDay, streak } from './stats';

const day = (offset: number, h = 12) => {
	const d = new Date(2026, 10, 27, h);
	d.setDate(d.getDate() - offset);
	return d.getTime();
};
const now = day(0, 20);

describe('streak', () => {
	it('counts consecutive days ending today', () => {
		expect(streak(perDay([{ started_at: day(0), seconds: 300 }, { started_at: day(1), seconds: 120 }, { started_at: day(3), seconds: 999 }]), now)).toBe(2);
	});
	it('allows today to be empty yet', () => {
		expect(streak(perDay([{ started_at: day(1), seconds: 300 }, { started_at: day(2), seconds: 300 }]), now)).toBe(2);
	});
	it('ignores days under the minimum', () => {
		expect(streak(perDay([{ started_at: day(0), seconds: 10 }]), now)).toBe(0);
	});
	it('sums multiple sessions per day', () => {
		expect(perDay([{ started_at: day(0, 9), seconds: 40 }, { started_at: day(0, 18), seconds: 30 }]).get('2026-11-27')).toBe(70);
	});
});
