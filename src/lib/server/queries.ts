import { all, one } from './db.js';
import type { Annotation, Doc } from '#lib/types.js';

const DOC_SELECT = `SELECT d.*, COALESCE(p.page, 1) AS page, COALESCE(p.percent, 0) AS percent,
	p.updated_at AS updated_at FROM documents d LEFT JOIN progress p ON p.document_id = d.id`;

function mapDoc(r: Record<string, unknown>): Doc {
	return { ...r, tags: JSON.parse(String(r.tags ?? '[]')), favorite: !!r.favorite } as Doc;
}

export async function listDocs() {
	return (await all(`${DOC_SELECT} ORDER BY COALESCE(d.last_opened_at, d.created_at) DESC`)).map(mapDoc);
}

export async function getDoc(id: string) {
	const r = await one(`${DOC_SELECT} WHERE d.id = ?`, [id]);
	return r ? mapDoc(r) : undefined;
}

export function mapAnnotation(r: Record<string, unknown>): Annotation {
	return { ...r, data: JSON.parse(String(r.data)) } as Annotation;
}
