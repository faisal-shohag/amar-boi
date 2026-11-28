// Copies pdf.js runtime assets (CMaps, standard fonts, wasm decoders, ICC profiles) into static/.
import { cpSync } from 'node:fs';
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs'])
	cpSync(`node_modules/pdfjs-dist/${dir}`, `static/pdfjs/${dir}`, { recursive: true });
