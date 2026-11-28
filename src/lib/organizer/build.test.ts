import { describe, it, expect } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { buildPdf } from './build';

async function sample() {
	const doc = await PDFDocument.create();
	doc.addPage([100, 200]); // page 1
	doc.addPage([300, 400]).setRotation(degrees(90)); // page 2, already rotated
	doc.addPage([500, 600]); // page 3
	return doc.save();
}

describe('buildPdf', () => {
	it('reorders, rotates and duplicates pages', async () => {
		const out = await PDFDocument.load(
			await buildPdf(await sample(), [
				{ src: 3, rot: 0 },
				{ src: 2, rot: 90 },
				{ src: 1, rot: 270 },
				{ src: 3, rot: 180 } // duplicate with its own rotation
			])
		);
		const pages = out.getPages();
		expect(pages.map((p) => [p.getWidth(), p.getHeight()])).toEqual([
			[500, 600],
			[300, 400],
			[100, 200],
			[500, 600]
		]);
		// extra rotation adds to the page's existing rotation
		expect(pages.map((p) => p.getRotation().angle)).toEqual([0, 180, 270, 180]);
	});

	it('drops deleted pages', async () => {
		const out = await PDFDocument.load(await buildPdf(await sample(), [{ src: 2, rot: 0 }]));
		expect(out.getPageCount()).toBe(1);
	});
});
