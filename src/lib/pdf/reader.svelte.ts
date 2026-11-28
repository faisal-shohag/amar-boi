import { api } from '#lib/api.js';
import { settings } from '#lib/settings.svelte.js';
import type { Annotation, Bookmark, OcrPage, Tool, ViewMode } from '#lib/types.js';
import type { PDFDocumentProxy } from './pdfjs.js';

type Size = { w: number; h: number };
type Op =
	| { kind: 'add'; a: Annotation }
	| { kind: 'delete'; a: Annotation }
	| { kind: 'update'; before: Annotation; after: Annotation };

export const TEXT_TOOLS: Tool[] = ['highlight', 'underline', 'strike'];
export const DRAW_TOOLS: Tool[] = ['pen', 'marker', 'rect', 'note', 'eraser'];

export class Reader {
	docId: string;
	pdf = $state.raw<PDFDocumentProxy | null>(null);
	numPages = $state(0);
	page = $state(1);
	viewMode = $state<ViewMode>('continuous');
	zoomMode = $state<'auto' | 'width' | 'page' | 'custom'>('auto');
	customScale = $state(1);
	rotation = $state(0);
	tool = $state<Tool>('select');
	baseSize = $state<Size>({ w: 612, h: 792 });
	sizes = $state<Record<number, Size>>({});
	containerW = $state(800);
	containerH = $state(600);

	annotations = $state<Annotation[]>([]);
	bookmarks = $state<Bookmark[]>([]);
	ocr = $state<Record<number, OcrPage>>({});
	/** page -> has a native text layer */
	textPages = $state<Record<number, boolean>>({});
	selectedId = $state<string | null>(null);

	search = $state({ query: '', results: [] as { page: number; snippet: string }[], active: -1, busy: false });
	sidebarOpen = $state(true);
	sidebarTab = $state('thumbs');
	focusMode = $state(false);

	private undoStack = $state<Op[]>([]);
	private redoStack = $state<Op[]>([]);
	/** set by the active view: scrolls/flips to a page */
	navigator: ((page: number) => void) | null = null;

	constructor(docId: string, init: { annotations: Annotation[]; bookmarks: Bookmark[]; page: number; zoom?: string | null; view?: ViewMode | null }) {
		this.docId = docId;
		this.annotations = init.annotations;
		this.bookmarks = init.bookmarks;
		this.page = init.page;
		this.viewMode = init.view ?? settings.viewMode;
		this.setZoom(init.zoom ?? settings.zoom);
	}

	/** single / spread turn pages with the flip animation; continuous scrolls */
	get paged() {
		return this.viewMode !== 'continuous';
	}

	/** spread falls back to one page on narrow screens */
	get twoPage() {
		return this.viewMode === 'spread' && this.containerW >= 700;
	}

	/** total margin around pages (matches the views' p-2 / sm:p-6 padding) */
	get pad() {
		void this.containerW; // re-evaluate on resize
		return innerWidth < 640 ? 16 : 48; // same breakpoint as Tailwind's sm:
	}

	get rotated() {
		return this.rotation % 180 !== 0;
	}

	/** scale-1 size of a page as displayed (rotation applied) */
	displaySize(page: number): Size {
		const s = this.sizes[page] ?? this.baseSize;
		return this.rotated ? { w: s.h, h: s.w } : s;
	}

	scale = $derived.by(() => {
		if (this.zoomMode === 'custom') return this.customScale;
		// fit uses the first page's size so mixed-size documents don't make zoom jump while scrolling
		const s = this.rotated ? { w: this.baseSize.h, h: this.baseSize.w } : this.baseSize;
		const cols = this.twoPage ? 2 : 1;
		const availW = (this.containerW - this.pad - (cols - 1) * 16) / cols;
		const byW = availW / s.w;
		const byPage = Math.min(byW, (this.containerH - this.pad) / s.h);
		// auto: paged (flip) views show the whole page; scrolling fits width but caps small pages at "whole page visible" (min 125%)
		const auto = this.paged ? byPage : Math.min(byW, Math.max(byPage, 1.25));
		return Math.max(0.1, this.zoomMode === 'width' ? byW : this.zoomMode === 'page' ? byPage : auto);
	});

	get zoomSetting() {
		return this.zoomMode === 'custom' ? String(Math.round(this.customScale * 100) / 100) : this.zoomMode;
	}

	setZoom(z: string) {
		if (z === 'auto' || z === 'width' || z === 'page') this.zoomMode = z;
		else {
			const n = Number(z);
			if (Number.isFinite(n) && n > 0) {
				this.customScale = Math.min(8, Math.max(0.1, n));
				this.zoomMode = 'custom';
			}
		}
	}

	zoomBy(factor: number) {
		this.customScale = Math.min(8, Math.max(0.1, this.scale * factor));
		this.zoomMode = 'custom';
	}

	goTo(page: number) {
		const p = Math.min(Math.max(1, Math.round(page)), this.numPages || 1);
		this.page = p;
		this.navigator?.(p);
	}

	step(dir: 1 | -1) {
		const n = this.twoPage ? 2 : 1;
		this.goTo(this.page + dir * n);
	}

	pageHasText(page: number) {
		return !!this.textPages[page] || !!this.ocr[page]?.words.length;
	}

	// ---------- annotations with undo/redo ----------
	async addAnnotation(a: Omit<Annotation, 'id' | 'created_at' | 'updated_at'>) {
		const now = Date.now();
		const full: Annotation = { ...a, id: crypto.randomUUID(), created_at: now, updated_at: now };
		this.annotations.push(full);
		this.record({ kind: 'add', a: full });
		await this.persist({ kind: 'add', a: full });
		return full;
	}

	async deleteAnnotation(id: string) {
		const a = this.annotations.find((x) => x.id === id);
		if (!a) return;
		const snap = $state.snapshot(a) as Annotation;
		this.annotations = this.annotations.filter((x) => x.id !== id);
		if (this.selectedId === id) this.selectedId = null;
		this.record({ kind: 'delete', a: snap });
		await this.persist({ kind: 'delete', a: snap });
	}

	async updateAnnotation(id: string, patch: Partial<Pick<Annotation, 'color' | 'text' | 'width' | 'data'>>) {
		const i = this.annotations.findIndex((x) => x.id === id);
		if (i < 0) return;
		const before = $state.snapshot(this.annotations[i]) as Annotation;
		const after = { ...before, ...patch, updated_at: Date.now() };
		this.annotations[i] = after;
		this.record({ kind: 'update', before, after });
		await this.persist({ kind: 'update', before, after });
	}

	private record(op: Op) {
		this.undoStack.push(op);
		if (this.undoStack.length > 200) this.undoStack.shift();
		this.redoStack = [];
	}

	get canUndo() {
		return this.undoStack.length > 0;
	}
	get canRedo() {
		return this.redoStack.length > 0;
	}

	async undo() {
		const op = this.undoStack.pop();
		if (!op) return;
		this.redoStack.push(op);
		await this.apply(this.invert(op));
	}

	async redo() {
		const op = this.redoStack.pop();
		if (!op) return;
		this.undoStack.push(op);
		await this.apply(op);
	}

	private invert(op: Op): Op {
		if (op.kind === 'add') return { kind: 'delete', a: op.a };
		if (op.kind === 'delete') return { kind: 'add', a: op.a };
		return { kind: 'update', before: op.after, after: op.before };
	}

	private async apply(op: Op) {
		if (op.kind === 'add') this.annotations.push(op.a);
		else if (op.kind === 'delete') this.annotations = this.annotations.filter((x) => x.id !== op.a.id);
		else {
			const i = this.annotations.findIndex((x) => x.id === op.after.id);
			if (i >= 0) this.annotations[i] = op.after;
		}
		await this.persist(op);
	}

	private async persist(op: Op) {
		if (op.kind === 'add') {
			const { id, page, type, color, width, data, text, created_at } = op.a;
			await api('POST', `/api/documents/${this.docId}/annotations`, { id, page, type, color, width, data, text, created_at });
		} else if (op.kind === 'delete') await api('DELETE', `/api/annotations/${op.a.id}`);
		else {
			const { color, text, width, data } = op.after;
			await api('PATCH', `/api/annotations/${op.after.id}`, { color, text, width, data });
		}
	}

	// ---------- bookmarks ----------
	bookmarkAt(page: number) {
		return this.bookmarks.find((b) => b.page === page);
	}

	async toggleBookmark(page = this.page) {
		const b = this.bookmarkAt(page);
		if (b) {
			this.bookmarks = this.bookmarks.filter((x) => x.id !== b.id);
			await api('DELETE', `/api/bookmarks/${b.id}`);
		} else {
			const nb = await api<Bookmark>('POST', `/api/documents/${this.docId}/bookmarks`, { page, label: `Page ${page}` });
			this.bookmarks = [...this.bookmarks, nb].sort((a, b) => a.page - b.page);
		}
	}
}
