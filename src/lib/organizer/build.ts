import type { OrgItem } from '#lib/organize.js';

/** Build the organized PDF: pages in `items` order, extra rotation applied, duplicates allowed. */
export async function buildPdf(bytes: ArrayBuffer | Uint8Array, items: Pick<OrgItem, 'src' | 'rot'>[], title?: string) {
	const { PDFDocument, degrees } = await import('pdf-lib');
	const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
	const out = await PDFDocument.create();
	// copy each source page once so shared fonts/images stay shared; later duplicates get their own copy
	const unique = [...new Set(items.map((i) => i.src))];
	const copied = new Map(
		(await out.copyPages(src, unique.map((s) => s - 1))).map((p, i) => [unique[i], p] as const)
	);
	const used = new Set<number>();
	for (const it of items) {
		let page = copied.get(it.src)!;
		if (used.has(it.src)) [page] = await out.copyPages(src, [it.src - 1]);
		used.add(it.src);
		if (it.rot) page.setRotation(degrees((page.getRotation().angle + it.rot) % 360));
		out.addPage(page);
	}
	if (title) out.setTitle(title);
	out.setProducer('Shelf PDF organizer');
	return out.save();
}
