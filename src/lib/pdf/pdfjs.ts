import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjs };
export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

const ASSETS = {
	cMapUrl: '/pdfjs/cmaps/',
	cMapPacked: true,
	standardFontDataUrl: '/pdfjs/standard_fonts/',
	wasmUrl: '/pdfjs/wasm/',
	iccUrl: '/pdfjs/iccs/'
};

export function openPdf(url: string) {
	return pdfjs.getDocument({ url, ...ASSETS, rangeChunkSize: 256 * 1024 });
}

/** Open from bytes. pdf.js takes ownership of (detaches) the buffer, so pass a copy if you keep it. */
export function openPdfData(data: Uint8Array) {
	return pdfjs.getDocument({ data, ...ASSETS }).promise;
}

/** True when a page carries real text, not just a watermark/link line (scans often have one). */
export function hasRealText(items: readonly unknown[]) {
	let n = 0;
	for (const i of items) if (i && typeof i === 'object' && 'str' in i) n += String(i.str).replace(/\s/g, '').length;
	return n >= 50;
}
