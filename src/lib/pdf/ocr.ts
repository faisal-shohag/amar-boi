import { api } from '#lib/api.js';
import type { OcrWord } from '#lib/types.js';
import type { Reader } from './reader.svelte.js';
import { hasRealText } from './pdfjs.js';

/**
 * OCR pages without a text layer (English + Bengali), saving each page as it finishes.
 * tesseract.js is loaded only when this runs.
 */
export async function ocrDocument(reader: Reader, onProgress: (done: number, total: number) => void, signal: AbortSignal) {
	const pdf = reader.pdf!;
	const { createWorker } = await import('tesseract.js');
	const worker = await createWorker(['eng', 'ben']);
	try {
		const todo: number[] = [];
		for (let p = 1; p <= reader.numPages; p++) {
			if (reader.ocr[p]) continue;
			const page = await pdf.getPage(p);
			const tc = await page.getTextContent();
			if (!hasRealText(tc.items)) todo.push(p);
		}
		onProgress(0, todo.length);
		for (const [n, p] of todo.entries()) {
			if (signal.aborted) break;
			const page = await pdf.getPage(p);
			const scale = 2; // ~144 dpi: good accuracy/speed balance
			const vp = page.getViewport({ scale });
			const canvas = document.createElement('canvas');
			canvas.width = vp.width;
			canvas.height = vp.height;
			await page.render({ canvas, viewport: vp }).promise;
			const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
			const words: OcrWord[] = [];
			for (const b of data.blocks ?? [])
				for (const para of b.paragraphs)
					for (const line of para.lines)
						for (const w of line.words)
							if (w.text.trim() && w.confidence > 30)
								words.push([
									+(w.bbox.x0 / scale).toFixed(1),
									+(w.bbox.y0 / scale).toFixed(1),
									+(w.bbox.x1 / scale).toFixed(1),
									+(w.bbox.y1 / scale).toFixed(1),
									w.text
								]);
			const text = data.text ?? '';
			reader.ocr[p] = { page: p, text, words };
			await api('PUT', `/api/documents/${reader.docId}/ocr`, { page: p, text, words });
			onProgress(n + 1, todo.length);
		}
		return todo.length;
	} finally {
		await worker.terminate();
	}
}
