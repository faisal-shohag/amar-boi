import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import { seal, open, sign, verify, safeEqual } from './crypto';

const key = randomBytes(32).toString('base64');
const other = randomBytes(32).toString('base64');

describe('seal/open', () => {
	it('round-trips', () => {
		expect(open(seal('1//refresh-token', key), key)).toBe('1//refresh-token');
	});
	it('uses a fresh iv each time', () => {
		expect(seal('x', key)).not.toBe(seal('x', key));
	});
	it('rejects tampering and wrong keys', () => {
		const s = seal('secret', key);
		const parts = s.split('.');
		parts[2] = Buffer.from('evil').toString('base64url');
		expect(() => open(parts.join('.'), key)).toThrow();
		expect(() => open(s, other)).toThrow();
	});
});

describe('sign/verify', () => {
	it('verifies own signature only', () => {
		const t = sign('session:123', key);
		expect(verify(t, key)).toBe('session:123');
		expect(verify(t, other)).toBeNull();
		expect(verify(t.replace('123', '124'), key)).toBeNull();
		expect(verify(undefined, key)).toBeNull();
	});
});

describe('safeEqual', () => {
	it('compares', () => {
		expect(safeEqual('pw', 'pw')).toBe(true);
		expect(safeEqual('pw', 'pW')).toBe(false);
	});
});
