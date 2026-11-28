<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { api } from '#lib/api.js';
	import { settings, INK } from '#lib/settings.svelte.js';
	import { duration } from '#lib/format.js';
	import { titleFromUrl } from '#lib/url.js';
	import { openPdf, hasRealText } from '#lib/pdf/pdfjs.js';
	import { Reader, TEXT_TOOLS } from '#lib/pdf/reader.svelte.js';
	import { clientRectsToSvg } from '#lib/pdf/geometry.js';
	import { trackSession } from '#lib/pdf/session.js';
	import { ocrDocument } from '#lib/pdf/ocr.js';
	import ScrollView from '#lib/pdf/ScrollView.svelte';
	import BookView from '#lib/pdf/BookView.svelte';
	import Sidebar from '#lib/pdf/Sidebar.svelte';
	import ViewerContextMenu from '#lib/pdf/ViewerContextMenu.svelte';
	import type { OutlineNode } from '#lib/pdf/Outline.svelte';
	import type { OcrPage, PageTheme, Tool, ViewMode } from '#lib/types.js';
	import { toggleMode } from 'mode-watcher';
	import { fade } from 'svelte/transition';
	import type { PageData } from './$types';
	import { goto } from '$app/navigation';
	import { drive, refreshDrive, saveToDrive } from '#lib/drive.svelte.js';
	import GridIcon from '@lucide/svelte/icons/layout-grid';
	import CloudIcon from '@lucide/svelte/icons/cloud-upload';

	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import PanelLeftIcon from '@lucide/svelte/icons/panel-left';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import ZoomInIcon from '@lucide/svelte/icons/zoom-in';
	import ZoomOutIcon from '@lucide/svelte/icons/zoom-out';
	import RotateIcon from '@lucide/svelte/icons/rotate-cw';
	import BookmarkIcon from '@lucide/svelte/icons/bookmark';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis-vertical';
	import MousePointerIcon from '@lucide/svelte/icons/mouse-pointer-2';
	import HandIcon from '@lucide/svelte/icons/hand';
	import HighlighterIcon from '@lucide/svelte/icons/highlighter';
	import UnderlineIcon from '@lucide/svelte/icons/underline';
	import StrikeIcon from '@lucide/svelte/icons/strikethrough';
	import PenIcon from '@lucide/svelte/icons/pen-line';
	import BrushIcon from '@lucide/svelte/icons/paintbrush';
	import SquareIcon from '@lucide/svelte/icons/square';
	import NoteIcon from '@lucide/svelte/icons/sticky-note';
	import EraserIcon from '@lucide/svelte/icons/eraser';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import RedoIcon from '@lucide/svelte/icons/redo-2';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import XIcon from '@lucide/svelte/icons/x';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import ScanIcon from '@lucide/svelte/icons/scan-text';
	import ExpandIcon from '@lucide/svelte/icons/expand';
	import PresentationIcon from '@lucide/svelte/icons/presentation';
	import FocusIcon from '@lucide/svelte/icons/scan-eye';
	import KeyboardIcon from '@lucide/svelte/icons/keyboard';
	import LinkIcon from '@lucide/svelte/icons/link';
	import SunMoonIcon from '@lucide/svelte/icons/sun-moon';
	import BookOpenIcon from '@lucide/svelte/icons/book-open';
	import ScrollIcon from '@lucide/svelte/icons/scroll-text';
	import FileIcon from '@lucide/svelte/icons/file';
	import LoaderIcon from '@lucide/svelte/icons/loader-circle';

	let { data }: { data: PageData } = $props();
	const init = untrack(() => data);
	const doc = init.doc;
	const startPage = Number(new URLSearchParams(location.search).get('page')) || doc.page;

	const reader = new Reader(doc.id, {
		annotations: init.annotations,
		bookmarks: init.bookmarks,
		page: startPage,
		zoom: init.zoom,
		view: init.view
	});

	let title = $state(doc.title);
	let onDrive = $state(!!doc.drive_file_id);
	let outline = $state<OutlineNode[]>([]);
	let loading = $state(0); // 0..1
	let loadError = $state<string | null>(null);
	let sidebar: Sidebar | undefined = $state();
	let shortcutsOpen = $state(false);
	let pageInput = $state(String(startPage));
	let ocrState = $state<{ done: number; total: number; ctl: AbortController } | null>(null);
	let sessionSeconds = $state(0);

	// ---------- load ----------
	onMount(() => {
		refreshDrive();
		const task = openPdf(`/api/pdf/${doc.id}`);
		task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => total && (loading = loaded / total);
		let session: ReturnType<typeof trackSession> | undefined;
		const tick = setInterval(() => (sessionSeconds = session?.seconds ?? 0), 5000);

		task.promise
			.then(async (pdf) => {
				const first = await pdf.getPage(1);
				const vp = first.getViewport({ scale: 1 });
				reader.baseSize = { w: vp.width, h: vp.height };
				reader.sizes[1] = { w: vp.width, h: vp.height };
				reader.numPages = pdf.numPages;
				if (reader.page > pdf.numPages) reader.page = 1;
				reader.pdf = pdf;
				loading = 1;
				session = trackSession(doc.id, () => reader.page);
				pdf.getOutline().then((o) => (outline = (o ?? []) as OutlineNode[]));
				fetch(`/api/documents/${doc.id}/ocr`)
					.then((r) => (r.ok ? r.json() : []))
					.then((pages: OcrPage[]) => {
						for (const p of pages) reader.ocr[p.page] = p;
					});
				if (!doc.page_count || !doc.thumbnail) firstOpen(pdf, first);
			})
			.catch((e) => {
				loadError = e?.message?.includes('Unexpected server response')
					? 'The PDF host refused the request or the link is not public.'
					: (e?.message ?? 'Could not open PDF');
			});

		return () => {
			clearInterval(tick);
			session?.stop();
			task.destroy();
		};
	});

	async function firstOpen(pdf: NonNullable<Reader['pdf']>, first: Awaited<ReturnType<NonNullable<Reader['pdf']>['getPage']>>) {
		const vp = first.getViewport({ scale: 320 / first.getViewport({ scale: 1 }).width });
		const canvas = document.createElement('canvas');
		canvas.width = vp.width;
		canvas.height = vp.height;
		await first.render({ canvas, viewport: vp }).promise;
		const thumbnail = canvas.toDataURL('image/jpeg', 0.72);
		let hasText = false;
		for (let p = 1; p <= Math.min(3, pdf.numPages) && !hasText; p++)
			hasText = hasRealText((await (await pdf.getPage(p)).getTextContent()).items);
		const meta = await pdf.getMetadata().catch(() => null);
		const metaTitle = String((meta?.info as Record<string, unknown> | undefined)?.Title ?? '').trim();
		const patch: Record<string, unknown> = { page_count: pdf.numPages, thumbnail, has_text: hasText };
		if (metaTitle && metaTitle.length < 300 && doc.title === titleFromUrl(doc.url)) patch.title = title = metaTitle;
		await api('PATCH', `/api/documents/${doc.id}`, patch).catch(() => {});
		if (!hasText) toast.info('Scanned PDF detected', { description: 'Drawing and box-highlighting work on every page. Run OCR from the ⋮ menu to make text searchable.' });
	}

	// ---------- progress ----------
	let saveTimer: ReturnType<typeof setTimeout>;
	$effect(() => {
		const body = {
			page: reader.page,
			percent: reader.numPages ? Math.min(100, (reader.page / reader.numPages) * 100) : 0,
			zoom: reader.zoomSetting,
			view_mode: reader.viewMode
		};
		pageInput = String(reader.page);
		if (!reader.numPages) return;
		clearTimeout(saveTimer);
		saveTimer = setTimeout(() => api('PUT', `/api/documents/${doc.id}/progress`, body).catch(() => {}), 800);
		history.replaceState(history.state, '', `?page=${body.page}`);
	});

	const percent = $derived(reader.numPages ? Math.round((reader.page / reader.numPages) * 100) : 0);
	const pace = $derived(data.pace ?? (sessionSeconds > 60 ? sessionSeconds / 5 : null) ?? 90);
	const left = $derived(reader.numPages ? (reader.numPages - reader.page) * pace : 0);

	// ---------- text selection -> highlight ----------
	function onPointerUp() {
		if (!TEXT_TOOLS.includes(reader.tool)) return;
		const sel = getSelection();
		if (!sel || sel.isCollapsed || !sel.rangeCount) return;
		annotateSelection(reader.tool as 'highlight', sel.getRangeAt(0));
	}

	function annotateSelection(type: 'highlight' | 'underline' | 'strike', range: Range) {
		const text = range.toString().trim().slice(0, 5000);
		let rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
		const heights = rects.map((r) => r.height).sort((a, b) => a - b);
		const median = heights[Math.floor(heights.length / 2)] ?? 0;
		rects = rects.filter((r) => r.height < median * 2.5); // drop pdf.js endOfContent artefacts
		for (const pageEl of document.querySelectorAll<HTMLElement>('[data-page]')) {
			if (!range.intersectsNode(pageEl)) continue;
			const pr = pageEl.getBoundingClientRect();
			const mine = rects.filter((r) => r.top >= pr.top - 2 && r.bottom <= pr.bottom + 2 && r.left >= pr.left - 2 && r.right <= pr.right + 2);
			const svg = pageEl.querySelector('svg');
			if (!svg || !mine.length) continue;
			const pageRects = clientRectsToSvg(svg, mine);
			if (pageRects.length)
				reader.addAnnotation({
					page: Number(pageEl.dataset.page),
					type,
					color: settings.color,
					width: 1,
					data: { rects: pageRects },
					text
				});
		}
		getSelection()?.removeAllRanges();
	}

	// ---------- actions ----------
	function setView(v: ViewMode) {
		reader.viewMode = v;
	}

	async function runOcr() {
		if (ocrState) return;
		const ctl = new AbortController();
		ocrState = { done: 0, total: 0, ctl };
		const id = toast.loading('Preparing OCR (downloading language data)…');
		try {
			const n = await ocrDocument(
				reader,
				(done, total) => {
					ocrState = { done, total, ctl };
					toast.loading(`OCR: page ${done} of ${total}`, { id, description: 'You can keep reading.', action: { label: 'Stop', onClick: () => ctl.abort() } });
				},
				ctl.signal
			);
			toast.success(n ? `OCR finished — ${n} page(s) are now searchable` : 'All pages already have text', { id, description: undefined, action: undefined });
		} catch (e) {
			toast.error(`OCR failed: ${(e as Error).message}`, { id });
		} finally {
			ocrState = null;
		}
	}

	function print() {
		const frame = document.createElement('iframe');
		frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
		frame.src = `/api/pdf/${doc.id}`;
		frame.onload = () => {
			frame.contentWindow?.focus();
			frame.contentWindow?.print();
			setTimeout(() => frame.remove(), 60_000);
		};
		document.body.appendChild(frame);
		toast.info('Preparing print…');
	}

	let beforePresent: { view: ViewMode; zoom: string; focus: boolean } | null = null;
	async function present() {
		beforePresent = { view: reader.viewMode, zoom: reader.zoomSetting, focus: reader.focusMode };
		reader.viewMode = 'single';
		reader.setZoom('page');
		reader.focusMode = true;
		await document.documentElement.requestFullscreen?.().catch(() => {});
	}
	function onFullscreenChange() {
		if (!document.fullscreenElement && beforePresent) {
			reader.viewMode = beforePresent.view;
			reader.setZoom(beforePresent.zoom);
			reader.focusMode = beforePresent.focus;
			beforePresent = null;
		}
	}

	function copyLink() {
		navigator.clipboard.writeText(`${location.origin}/read/${doc.id}?page=${reader.page}`);
		toast.success(`Link to page ${reader.page} copied`);
	}

	const TOOLS: { id: Tool; label: string; key: string; icon: typeof PenIcon }[] = [
		{ id: 'select', label: 'Select', key: 'V', icon: MousePointerIcon },
		{ id: 'hand', label: 'Pan', key: 'H', icon: HandIcon },
		{ id: 'highlight', label: 'Highlight text', key: 'T', icon: HighlighterIcon },
		{ id: 'underline', label: 'Underline', key: 'U', icon: UnderlineIcon },
		{ id: 'strike', label: 'Strikethrough', key: 'S', icon: StrikeIcon },
		{ id: 'pen', label: 'Pen', key: 'P', icon: PenIcon },
		{ id: 'marker', label: 'Marker', key: 'M', icon: BrushIcon },
		{ id: 'rect', label: 'Box', key: 'R', icon: SquareIcon },
		{ id: 'note', label: 'Sticky note', key: 'N', icon: NoteIcon },
		{ id: 'eraser', label: 'Eraser', key: 'E', icon: EraserIcon }
	];
	const VIEWS: { id: ViewMode; label: string; icon: typeof PenIcon }[] = [
		{ id: 'single', label: 'Single page', icon: FileIcon },
		{ id: 'spread', label: 'Two-page spread', icon: BookOpenIcon },
		{ id: 'continuous', label: 'Continuous scroll', icon: ScrollIcon }
	];
	const THEMES: { id: PageTheme; label: string; swatch: string }[] = [
		{ id: 'normal', label: 'Paper', swatch: '#ffffff' },
		{ id: 'sepia', label: 'Sepia', swatch: '#f1e7d0' },
		{ id: 'night', label: 'Night', swatch: '#1f1f23' }
	];
	const ZOOMS = ['0.5', '0.75', '1', '1.25', '1.5', '2', '3'];

	// ---------- keyboard ----------
	function onKey(e: KeyboardEvent) {
		if ((e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
		const mod = e.ctrlKey || e.metaKey;
		const k = e.key.toLowerCase();
		if (mod && k === 'f') return e.preventDefault(), sidebar?.focusSearch();
		if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? reader.redo() : reader.undo();
		if (mod && k === 'y') return e.preventDefault(), reader.redo();
		if (mod && (k === '=' || k === '+')) return e.preventDefault(), reader.zoomBy(1.2);
		if (mod && k === '-') return e.preventDefault(), reader.zoomBy(1 / 1.2);
		if (mod || e.altKey) return;
		const tool = TOOLS.find((x) => x.key.toLowerCase() === k);
		if (tool && !e.shiftKey) return (reader.tool = tool.id);
		switch (e.key) {
			case 'ArrowRight':
			case 'j':
				if (reader.viewMode !== 'continuous' || e.key === 'j') e.preventDefault(), reader.step(1);
				break;
			case 'ArrowLeft':
			case 'k':
				if (reader.viewMode !== 'continuous' || e.key === 'k') e.preventDefault(), reader.step(-1);
				break;
			case 'Home':
				if (reader.viewMode !== 'continuous') reader.goTo(1);
				break;
			case 'End':
				if (reader.viewMode !== 'continuous') reader.goTo(reader.numPages);
				break;
			case '+':
			case '=':
				reader.zoomBy(1.2);
				break;
			case '-':
				reader.zoomBy(1 / 1.2);
				break;
			case '0':
				reader.setZoom('auto');
				break;
			case 'b':
				reader.toggleBookmark();
				break;
			case 'f':
				reader.focusMode = !reader.focusMode;
				break;
			case '[':
				reader.rotation = (reader.rotation + 270) % 360;
				break;
			case ']':
				reader.rotation = (reader.rotation + 90) % 360;
				break;
			case '\\':
				reader.sidebarOpen = !reader.sidebarOpen;
				break;
			case '?':
				shortcutsOpen = true;
				break;
			case 'Delete':
			case 'Backspace':
				if (reader.selectedId) reader.deleteAnnotation(reader.selectedId);
				break;
			case 'Escape':
				if (reader.selectedId) reader.selectedId = null;
				else if (reader.focusMode) reader.focusMode = false;
				else reader.tool = 'select';
				break;
		}
	}

	const sidebarShown = $derived(reader.sidebarOpen && !reader.focusMode);
	const phone = () => !matchMedia('(min-width: 768px)').matches;
	// phones: the sidebar is a drawer over the page; start closed and close it after jumping to a page
	if (phone()) reader.sidebarOpen = false;
	$effect(() => {
		void reader.page;
		if (untrack(() => reader.sidebarOpen) && phone()) untrack(() => (reader.sidebarOpen = false));
	});

	function searchFor(q: string) {
		sidebar?.searchFor(q);
	}

	const selected = $derived(reader.annotations.find((a) => a.id === reader.selectedId));
	let noteDraft = $state('');
	$effect(() => {
		noteDraft = selected?.text ?? '';
	});
</script>

<svelte:window onkeydown={onKey} />
<svelte:document onfullscreenchange={onFullscreenChange} />
<svelte:head><title>{title} — Shelf</title></svelte:head>

{#snippet tip(label: string, key?: string)}
	{label}{#if key}<kbd class="bg-background/20 ml-1.5 rounded px-1 text-[10px]">{key}</kbd>{/if}
{/snippet}

{#snippet iconBtn(label: string, onclick: () => void, Icon: typeof PenIcon, opts: { key?: string; active?: boolean; disabled?: boolean } = {})}
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant={opts.active ? 'secondary' : 'ghost'} size="icon-sm" aria-label={label} aria-pressed={opts.active} disabled={opts.disabled} {onclick}>
					<Icon />
				</Button>
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Content>{@render tip(label, opts.key)}</Tooltip.Content>
	</Tooltip.Root>
{/snippet}

<div class="bg-background flex h-dvh flex-col overflow-hidden" data-page-theme={settings.pageTheme}>
	<!-- top bar -->
	{#if !reader.focusMode}
		<header class="flex h-12 min-w-0 shrink-0 items-center gap-0.5 border-b px-1 sm:gap-1 sm:px-2">
			{@render iconBtn('Back to library', () => history.length > 1 ? history.back() : (location.href = '/'), ArrowLeftIcon)}
			{@render iconBtn('Toggle sidebar', () => (reader.sidebarOpen = !reader.sidebarOpen), PanelLeftIcon, { key: '\\', active: reader.sidebarOpen })}
			<h1 class="mx-2 hidden max-w-[28ch] truncate text-sm font-medium lg:block" {title}>{title}</h1>

			<div class="mx-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
				<span class="hidden sm:contents">
					{@render iconBtn('Previous page', () => reader.step(-1), ChevronLeftIcon, { key: 'K', disabled: reader.page <= 1 })}
				</span>
				<form
					class="flex items-center gap-1 text-sm"
					onsubmit={(e) => (e.preventDefault(), reader.goTo(Number(pageInput)), (e.currentTarget.querySelector('input') as HTMLInputElement).blur())}
				>
					<Input class="h-7 w-11 px-1 text-center tabular-nums sm:w-12" bind:value={pageInput} inputmode="numeric" aria-label="Page number" />
					<span class="text-muted-foreground tabular-nums">/ {reader.numPages || '…'}</span>
				</form>
				<span class="hidden sm:contents">
					{@render iconBtn('Next page', () => reader.step(1), ChevronRightIcon, { key: 'J', disabled: reader.page >= reader.numPages })}
					<Separator orientation="vertical" class="mx-1 !h-5" />
					{@render iconBtn('Zoom out', () => reader.zoomBy(1 / 1.2), ZoomOutIcon, { key: '−' })}
				</span>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="sm" class="w-14 px-1 tabular-nums sm:w-16">{Math.round(reader.scale * 100)}%</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content>
						<DropdownMenu.Item onclick={() => reader.setZoom('auto')}>Automatic</DropdownMenu.Item>
						<DropdownMenu.Item onclick={() => reader.setZoom('width')}>Fit width</DropdownMenu.Item>
						<DropdownMenu.Item onclick={() => reader.setZoom('page')}>Fit page</DropdownMenu.Item>
						<DropdownMenu.Separator />
						{#each ZOOMS as z (z)}
							<DropdownMenu.Item onclick={() => reader.setZoom(z)}>{Number(z) * 100}%</DropdownMenu.Item>
						{/each}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
				<span class="hidden sm:contents">
					{@render iconBtn('Zoom in', () => reader.zoomBy(1.2), ZoomInIcon, { key: '+' })}
					{@render iconBtn('Rotate', () => (reader.rotation = (reader.rotation + 90) % 360), RotateIcon, { key: ']' })}
				</span>
			</div>

			<div class="flex shrink-0 items-center gap-0.5 sm:gap-1">
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							{@const V = VIEWS.find((v) => v.id === reader.viewMode)!}
							<Button {...props} variant="ghost" size="sm" aria-label="View mode"><V.icon /><span class="hidden xl:inline">{V.label}</span></Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="w-52">
						<DropdownMenu.Label>Layout</DropdownMenu.Label>
						<DropdownMenu.RadioGroup value={reader.viewMode} onValueChange={(v) => setView(v as ViewMode)}>
							{#each VIEWS as v (v.id)}
								<DropdownMenu.RadioItem value={v.id}><v.icon />{v.label}</DropdownMenu.RadioItem>
							{/each}
						</DropdownMenu.RadioGroup>
						<DropdownMenu.Separator />
						<DropdownMenu.CheckboxItem bind:checked={settings.flipSound} disabled={!reader.paged}>Page-turn sound</DropdownMenu.CheckboxItem>
						<DropdownMenu.Separator />
						<DropdownMenu.Label>Page color</DropdownMenu.Label>
						<DropdownMenu.RadioGroup bind:value={settings.pageTheme}>
							{#each THEMES as t (t.id)}
								<DropdownMenu.RadioItem value={t.id}>
									<span class="size-3.5 rounded-full border" style:background={t.swatch}></span>{t.label}
								</DropdownMenu.RadioItem>
							{/each}
						</DropdownMenu.RadioGroup>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
				{@render iconBtn(reader.bookmarkAt(reader.page) ? 'Remove bookmark' : 'Bookmark page', () => reader.toggleBookmark(), BookmarkIcon, { key: 'B', active: !!reader.bookmarkAt(reader.page) })}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="icon-sm" aria-label="More"><EllipsisIcon /></Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="w-56">
						<DropdownMenu.Item onclick={() => (reader.focusMode = true)}><FocusIcon />Focus mode<DropdownMenu.Shortcut>F</DropdownMenu.Shortcut></DropdownMenu.Item>
						<DropdownMenu.Item onclick={() => document.documentElement.requestFullscreen?.()}><ExpandIcon />Fullscreen</DropdownMenu.Item>
						<DropdownMenu.Item onclick={present}><PresentationIcon />Presentation</DropdownMenu.Item>
						<DropdownMenu.Item onclick={toggleMode}><SunMoonIcon />Toggle dark mode</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item onclick={runOcr} disabled={!!ocrState || !reader.pdf}>
							{#if ocrState}<LoaderIcon class="animate-spin" />OCR {ocrState.done}/{ocrState.total}{:else}<ScanIcon />Make searchable (OCR){/if}
						</DropdownMenu.Item>
						<DropdownMenu.Item onclick={() => goto(`/organize/${doc.id}`)}><GridIcon />Organize pages</DropdownMenu.Item>
						{#if drive.connected && !onDrive}
							<DropdownMenu.Item onclick={async () => { if (await saveToDrive({ id: doc.id, title })) onDrive = true; }}><CloudIcon />Save to Google Drive</DropdownMenu.Item>
						{/if}
						<DropdownMenu.Item onclick={copyLink}><LinkIcon />Copy link to page</DropdownMenu.Item>
						<DropdownMenu.Item onclick={() => window.open(`/api/pdf/${doc.id}?download`, '_blank')}><DownloadIcon />Download</DropdownMenu.Item>
						<DropdownMenu.Item onclick={print}><PrinterIcon />Print</DropdownMenu.Item>
						<DropdownMenu.Separator />
						<DropdownMenu.Item onclick={() => (shortcutsOpen = true)}><KeyboardIcon />Keyboard shortcuts<DropdownMenu.Shortcut>?</DropdownMenu.Shortcut></DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>
		</header>
	{/if}

	<!-- reading progress -->
	<div class="bg-muted relative h-1 shrink-0" title="{percent}% read">
		<div class="bg-primary absolute inset-y-0 left-0 transition-[width] duration-300" style:width="{percent}%"></div>
	</div>

	<div class="relative flex min-h-0 flex-1">
		{#if sidebarShown}
			<button class="absolute inset-0 z-20 bg-black/40 md:hidden" onclick={() => (reader.sidebarOpen = false)} aria-label="Close sidebar" transition:fade={{ duration: 200 }}></button>
		{/if}
		<aside
			class="bg-background shrink-0 overflow-hidden transition-[width,opacity,border-color] duration-300 ease-out motion-reduce:transition-none max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-30 max-md:shadow-2xl
				{sidebarShown ? 'w-64 border-r opacity-100' : 'w-0 opacity-0'}"
			inert={!sidebarShown}
			aria-hidden={!sidebarShown}
		>
			<div class="flex h-full w-64 flex-col">
				<Sidebar bind:this={sidebar} {reader} {outline} onocr={runOcr} />
				<div class="text-muted-foreground border-t px-3 py-2 text-xs">
					<div class="flex justify-between"><span>{percent}% read</span><span>{reader.numPages ? `~${duration(left)} left` : ''}</span></div>
					<div class="mt-0.5">Time in this book: {duration(data.totalSeconds + sessionSeconds)}</div>
				</div>
			</div>
		</aside>

		<main class="relative min-w-0 flex-1" onpointerup={onPointerUp}>
			{#if loadError}
				<div class="grid h-full place-items-center p-6">
					<div class="max-w-md text-center">
						<p class="mb-1 font-medium">Couldn’t open this PDF</p>
						<p class="text-muted-foreground mb-4 text-sm">{loadError}</p>
						<div class="flex justify-center gap-2">
							<Button variant="outline" onclick={() => location.reload()}>Retry</Button>
							<Button href="/">Back to library</Button>
						</div>
					</div>
				</div>
			{:else if !reader.pdf}
				<div class="grid h-full place-items-center">
					<div class="flex w-64 flex-col items-center gap-3">
						<LoaderIcon class="text-muted-foreground size-6 animate-spin" />
						<div class="bg-muted h-1.5 w-full overflow-hidden rounded-full">
							<div class="bg-primary h-full transition-[width]" style:width="{Math.max(5, loading * 100)}%"></div>
						</div>
						<p class="text-muted-foreground text-sm">Loading {title}…</p>
					</div>
				</div>
			{:else}
				<ViewerContextMenu {reader} {annotateSelection} {copyLink} search={searchFor}>
					{#if reader.paged}
						<BookView {reader} />
					{:else}
						<ScrollView {reader} />
					{/if}
				</ViewerContextMenu>
			{/if}

			{#if reader.focusMode}
				<div class="absolute top-3 right-3 z-20 flex items-center gap-1 rounded-full border bg-background/90 px-2 py-1 text-xs opacity-30 shadow transition-opacity hover:opacity-100">
					<span class="px-1 tabular-nums">{reader.page} / {reader.numPages}</span>
					<Button variant="ghost" size="icon-xs" onclick={() => (reader.focusMode = false)} aria-label="Exit focus mode"><XIcon /></Button>
				</div>
			{/if}

			<!-- selected annotation editor -->
			{#if selected}
				<div class="bg-popover absolute bottom-20 left-1/2 z-20 w-80 -translate-x-1/2 rounded-xl border p-3 shadow-xl">
					<div class="mb-2 flex items-center gap-1.5">
						{#each INK as c (c)}
							<button
								class="size-5 rounded-full ring-offset-2 ring-offset-popover {selected.color === c ? 'ring-2 ring-foreground' : ''}"
								style:background={c}
								onclick={() => reader.updateAnnotation(selected.id, { color: c })}
								aria-label="Color {c}"
							></button>
						{/each}
						<Button variant="ghost" size="icon-xs" class="ml-auto" onclick={() => reader.deleteAnnotation(selected.id)} aria-label="Delete annotation"><TrashIcon /></Button>
						<Button variant="ghost" size="icon-xs" onclick={() => (reader.selectedId = null)} aria-label="Close"><XIcon /></Button>
					</div>
					<Textarea
						rows={selected.type === 'note' ? 4 : 2}
						placeholder={selected.type === 'note' ? 'Write a note…' : 'Add a comment…'}
						bind:value={noteDraft}
						onblur={() => noteDraft !== selected.text && reader.updateAnnotation(selected.id, { text: noteDraft })}
						class="text-sm"
					/>
					<p class="text-muted-foreground mt-1 text-[11px]">Page {selected.page} · saved on blur</p>
				</div>
			{/if}

			<!-- tool palette -->
			{#if reader.pdf && !reader.focusMode}
				<div class="bg-background/95 no-scrollbar absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-xl border p-1 shadow-lg backdrop-blur">
					{#each TOOLS as t (t.id)}
						{#if t.id === 'highlight' || t.id === 'pen'}<Separator orientation="vertical" class="mx-0.5 !h-5" />{/if}
						{@render iconBtn(t.label, () => (reader.tool = t.id), t.icon, { key: t.key, active: reader.tool === t.id })}
					{/each}
					<Separator orientation="vertical" class="mx-0.5 !h-5" />
					<Popover.Root>
						<Popover.Trigger>
							{#snippet child({ props })}
								<Button {...props} variant="ghost" size="icon-sm" aria-label="Color and width">
									<span class="size-4 rounded-full ring-1 ring-black/20" style:background={settings.color}></span>
								</Button>
							{/snippet}
						</Popover.Trigger>
						<Popover.Content class="w-56" side="top">
							<div class="mb-3 grid grid-cols-8 gap-1.5">
								{#each INK as c (c)}
									<button
										class="size-5 rounded-full ring-offset-2 ring-offset-popover {settings.color === c ? 'ring-2 ring-foreground' : ''}"
										style:background={c}
										onclick={() => (settings.color = c)}
										aria-label="Color {c}"
									></button>
								{/each}
							</div>
							<div class="text-muted-foreground mb-2 flex items-center justify-between text-xs">
								Stroke width <span class="tabular-nums">{settings.penWidth}</span>
							</div>
							<Slider type="single" min={0.5} max={10} step={0.5} bind:value={settings.penWidth} />
						</Popover.Content>
					</Popover.Root>
					{@render iconBtn('Undo', () => reader.undo(), UndoIcon, { key: 'Ctrl Z', disabled: !reader.canUndo })}
					{@render iconBtn('Redo', () => reader.redo(), RedoIcon, { key: 'Ctrl ⇧ Z', disabled: !reader.canRedo })}
				</div>
			{/if}
		</main>
	</div>
</div>

<Dialog.Root bind:open={shortcutsOpen}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header><Dialog.Title>Keyboard shortcuts</Dialog.Title></Dialog.Header>
		<div class="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
			{#each [
				['Next / previous page', 'J / K, → / ←'],
				['First / last page', 'Home / End'],
				['Zoom in / out', '+ / −'],
				['Automatic zoom', '0'],
				['Rotate', '[ / ]'],
				['Search', 'Ctrl F'],
				['Bookmark page', 'B'],
				['Focus mode', 'F'],
				['Toggle sidebar', '\\'],
				['Undo / redo', 'Ctrl Z / Ctrl ⇧ Z'],
				['Delete selected', 'Del'],
				['Cancel / select tool', 'Esc'],
				...TOOLS.map((t) => [t.label, t.key])
			] as [label, key] (label)}
				<div class="flex justify-between gap-2 border-b py-1">
					<span class="text-muted-foreground">{label}</span><kbd class="bg-muted rounded px-1.5 text-xs">{key}</kbd>
				</div>
			{/each}
		</div>
	</Dialog.Content>
</Dialog.Root>
