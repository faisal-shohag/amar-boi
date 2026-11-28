import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { error } from '@sveltejs/kit';
import { isPrivateIp } from '#lib/url.js';

/** SSRF guard: URL must be http(s) and resolve only to public addresses. */
export async function assertPublicUrl(raw: string) {
	const url = new URL(raw);
	if (url.protocol !== 'http:' && url.protocol !== 'https:') error(400, 'Only http(s) URLs');
	const host = url.hostname.replace(/^\[|\]$/g, '');
	const ips = isIP(host)
		? [host]
		: (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
	if (!ips.length) error(400, `Cannot resolve ${host}`);
	if (ips.some(isPrivateIp)) error(400, 'URL points to a private address');
}

type Body = Record<string, unknown>;

export async function body(request: Request): Promise<Body> {
	const b = await request.json().catch(() => null);
	if (!b || typeof b !== 'object' || Array.isArray(b)) error(400, 'JSON object expected');
	return b as Body;
}

export function str(b: Body, key: string, max = 2000, required = false): string | undefined {
	const v = b[key];
	if (v === undefined || v === null) {
		if (required) error(400, `${key} required`);
		return undefined;
	}
	if (typeof v !== 'string' || v.length > max) error(400, `${key} must be a string of at most ${max} chars`);
	return v;
}

export function num(b: Body, key: string, min: number, max: number, required = false): number | undefined {
	const v = b[key];
	if (v === undefined || v === null) {
		if (required) error(400, `${key} required`);
		return undefined;
	}
	if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)
		error(400, `${key} must be a number in [${min}, ${max}]`);
	return v;
}

export function oneOf<T extends string>(b: Body, key: string, values: readonly T[]): T | undefined {
	const v = b[key];
	if (v === undefined) return undefined;
	if (!values.includes(v as T)) error(400, `${key} must be one of ${values.join(', ')}`);
	return v as T;
}

export const STATUSES = ['to-read', 'reading', 'finished'] as const;
export const ANNOTATION_TYPES = ['highlight', 'underline', 'strike', 'pen', 'marker', 'rect', 'note'] as const;
export const HEX = /^#[0-9a-f]{6}$/i;
export const ID = /^[\w-]{1,64}$/;
