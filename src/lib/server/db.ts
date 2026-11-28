import { createClient, type InValue } from '@libsql/client';
import { TURSO_DB_URL, TURSO_TOKEN } from '$app/env/private';

export const db = createClient({ url: TURSO_DB_URL, authToken: TURSO_TOKEN });

const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS collections (
		id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#6366f1',
		created_at INTEGER NOT NULL)`,
	`CREATE TABLE IF NOT EXISTS documents (
		id TEXT PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL,
		collection_id TEXT, tags TEXT NOT NULL DEFAULT '[]',
		status TEXT NOT NULL DEFAULT 'to-read', favorite INTEGER NOT NULL DEFAULT 0,
		page_count INTEGER, thumbnail TEXT, has_text INTEGER,
		created_at INTEGER NOT NULL, last_opened_at INTEGER)`,
	`CREATE TABLE IF NOT EXISTS progress (
		document_id TEXT PRIMARY KEY, page INTEGER NOT NULL DEFAULT 1, zoom TEXT,
		view_mode TEXT, percent REAL NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)`,
	`CREATE TABLE IF NOT EXISTS reading_sessions (
		id TEXT PRIMARY KEY, document_id TEXT NOT NULL, started_at INTEGER NOT NULL,
		ended_at INTEGER NOT NULL, seconds INTEGER NOT NULL, pages_read INTEGER NOT NULL)`,
	`CREATE INDEX IF NOT EXISTS sessions_doc ON reading_sessions(document_id)`,
	`CREATE TABLE IF NOT EXISTS bookmarks (
		id TEXT PRIMARY KEY, document_id TEXT NOT NULL, page INTEGER NOT NULL,
		label TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`,
	`CREATE TABLE IF NOT EXISTS annotations (
		id TEXT PRIMARY KEY, document_id TEXT NOT NULL, page INTEGER NOT NULL,
		type TEXT NOT NULL, color TEXT NOT NULL, width REAL NOT NULL DEFAULT 2,
		data TEXT NOT NULL, text TEXT NOT NULL DEFAULT '',
		created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
	`CREATE INDEX IF NOT EXISTS annotations_doc ON annotations(document_id)`,
	`CREATE TABLE IF NOT EXISTS app_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
	`CREATE TABLE IF NOT EXISTS ocr_pages (
		document_id TEXT NOT NULL, page INTEGER NOT NULL, text TEXT NOT NULL,
		words TEXT NOT NULL, PRIMARY KEY (document_id, page))`
];

let ready: Promise<unknown> | null = null;
/** Columns added after the first release: [table, column, definition]. */
const COLUMNS: [string, string, string][] = [
	['documents', 'drive_file_id', 'TEXT'],
	['documents', 'source_url', 'TEXT']
];

async function migrate() {
	await db.batch(SCHEMA, 'write');
	for (const [table, col, def] of COLUMNS) {
		const cols = await db.execute(`PRAGMA table_info(${table})`);
		if (!cols.rows.some((r) => r.name === col)) await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
	}
}

export function initDb() {
	ready ??= migrate().catch((e) => {
		ready = null; // retry on next request
		throw e;
	});
	return ready;
}

export async function all<T = Record<string, unknown>>(sql: string, args: InValue[] = []) {
	const r = await db.execute({ sql, args });
	return r.rows.map((row) => ({ ...row })) as T[];
}

export async function one<T = Record<string, unknown>>(sql: string, args: InValue[] = []) {
	return (await all<T>(sql, args))[0] as T | undefined;
}

export function run(sql: string, args: InValue[] = []) {
	return db.execute({ sql, args });
}

export async function kvGet(key: string) {
	return (await one<{ value: string }>(`SELECT value FROM app_kv WHERE key = ?`, [key]))?.value;
}

export function kvSet(key: string, value: string) {
	return run(`INSERT INTO app_kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [key, value]);
}

export function kvDelete(...keys: string[]) {
	return db.batch(keys.map((k) => ({ sql: `DELETE FROM app_kv WHERE key = ?`, args: [k] })), 'write');
}
