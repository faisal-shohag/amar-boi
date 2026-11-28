import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** AES-256-GCM encrypt; output `iv.tag.ciphertext` (base64url). */
export function seal(plain: string, keyB64: string): string {
	const key = Buffer.from(keyB64, 'base64');
	const iv = randomBytes(12);
	const c = createCipheriv('aes-256-gcm', key, iv);
	const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
	return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64url')).join('.');
}

/** Inverse of seal; throws if tampered or wrong key. */
export function open(sealed: string, keyB64: string): string {
	const [iv, tag, ct] = sealed.split('.').map((p) => Buffer.from(p, 'base64url'));
	if (!iv || !tag || !ct) throw new Error('malformed');
	const d = createDecipheriv('aes-256-gcm', Buffer.from(keyB64, 'base64'), iv);
	d.setAuthTag(tag);
	return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}

/** `value.hmac` token for cookies. */
export function sign(value: string, keyB64: string): string {
	return `${value}.${createHmac('sha256', Buffer.from(keyB64, 'base64')).update(value).digest('base64url')}`;
}

/** Returns the signed value, or null if the signature doesn't match. */
export function verify(token: string | undefined, keyB64: string): string | null {
	if (!token) return null;
	const i = token.lastIndexOf('.');
	if (i < 1) return null;
	const value = token.slice(0, i);
	const a = Buffer.from(sign(value, keyB64));
	const b = Buffer.from(token);
	return a.length === b.length && timingSafeEqual(a, b) ? value : null;
}

/** Constant-time string compare (for the app password). */
export function safeEqual(a: string, b: string) {
	const x = createHmac('sha256', 'cmp').update(a).digest();
	const y = createHmac('sha256', 'cmp').update(b).digest();
	return timingSafeEqual(x, y);
}
