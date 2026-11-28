import { describe, it, expect } from 'vitest';
import { normalizePdfUrl, titleFromUrl, isPrivateIp, driveFileId } from './url';

describe('normalizePdfUrl', () => {
	const direct =
		'https://drive.usercontent.google.com/download?id=1AbCdEfGhIjKlMn&export=download&confirm=t';
	it('converts drive share links', () => {
		expect(normalizePdfUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing')).toBe(direct);
		expect(normalizePdfUrl('https://drive.google.com/open?id=1AbCdEfGhIjKlMn')).toBe(direct);
		expect(normalizePdfUrl('https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMn')).toBe(direct);
	});
	it('keeps direct links', () => {
		expect(normalizePdfUrl(' https://xeroxtree.com/pdf/zoddhapi_amar_guru.pdf ')).toBe(
			'https://xeroxtree.com/pdf/zoddhapi_amar_guru.pdf'
		);
	});
	it('rejects non-http', () => {
		expect(() => normalizePdfUrl('file:///etc/passwd')).toThrow();
		expect(() => normalizePdfUrl('not a url')).toThrow();
	});
});

describe('titleFromUrl', () => {
	it('prettifies file names', () => {
		expect(titleFromUrl('https://xeroxtree.com/pdf/zoddhapi_amar_guru.pdf')).toBe('Zoddhapi Amar Guru');
		expect(titleFromUrl('https://drive.usercontent.google.com/download?id=x')).toBe(
			'drive.usercontent.google.com'
		);
	});
});

describe('isPrivateIp', () => {
	it('flags private ranges', () => {
		for (const ip of [
			'127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.0.1', '169.254.169.254',
			'0.0.0.0', '::1', 'fd00::1', '::ffff:127.0.0.1', '100.64.0.1'
		])
			expect(isPrivateIp(ip), ip).toBe(true);
	});
	it('allows public', () => {
		for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1111']) expect(isPrivateIp(ip), ip).toBe(false);
	});
});

describe('driveFileId', () => {
	it('extracts ids from Drive links', () => {
		expect(driveFileId('https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing')).toBe('1AbCdEfGhIjKlMn');
		expect(driveFileId('https://drive.google.com/open?id=1AbCdEfGhIjKlMn')).toBe('1AbCdEfGhIjKlMn');
		expect(driveFileId('https://drive.usercontent.google.com/download?id=1AbCdEfGhIjKlMn&export=download')).toBe('1AbCdEfGhIjKlMn');
	});
	it('ignores other hosts and junk', () => {
		expect(driveFileId('https://example.com/file/d/1AbCdEfGhIjKlMn/view')).toBeNull();
		expect(driveFileId('https://drive.google.com/open?id=x')).toBeNull();
		expect(driveFileId('nope')).toBeNull();
	});
});
