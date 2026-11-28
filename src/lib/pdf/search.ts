import type { Reader } from './reader.svelte.js';
import { hasRealText } from './pdfjs.js';

const cache = new WeakMap<object, Map<number, string>>();

/** Text of a page: native text layer, else OCR text, else ''. Cached per document. */
export async function pageText(reader: Reader, page: number): Promise<string> {
	const pdf = reader.pdf!;
	let m = cache.get(pdf);
	if (!m) cache.set(pdf, (m = new Map()));
	if (m.has(page)) return m.get(page)!;
	const p = await pdf.getPage(page);
	const tc = await p.getTextContent();
	let text = tc.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join('');
	if (!hasRealText(tc.items)) text = reader.ocr[page]?.text ?? text;
	if (text.trim()) m.set(page, text); // don't cache empty: OCR may arrive later
	return text;
}

/** Full-document search; reports results progressively. */
export async function runSearch(reader: Reader, query: string, signal: AbortSignal) {
	const q = query.trim().toLowerCase();
	reader.search.results = [];
	reader.search.active = -1;
	if (!q || !reader.pdf) return;
	reader.search.busy = true;
	try {
		for (let p = 1; p <= reader.numPages; p++) {
			if (signal.aborted) return;
			const text = await pageText(reader, p);
			const lower = text.toLowerCase();
			let i = lower.indexOf(q);
			let n = 0;
			while (i >= 0 && n < 20) {
				const s = Math.max(0, i - 40);
				const snippet = (s > 0 ? '…' : '') + text.slice(s, i + q.length + 60).replace(/\s+/g, ' ');
				reader.search.results.push({ page: p, snippet });
				i = lower.indexOf(q, i + q.length);
				n++;
			}
		}
	} finally {
		if (!signal.aborted) reader.search.busy = false;
	}
}
