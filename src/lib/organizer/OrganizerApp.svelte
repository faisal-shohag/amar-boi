<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { dndzone, type DndEvent } from 'svelte-dnd-action';
	import { beforeNavigate, goto } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { api } from '#lib/api.js';
	import { openPdfData, type PDFDocumentProxy } from '#lib/pdf/pdfjs.js';
	import { drive, refreshDrive } from '#lib/drive.svelte.js';
	import { uploadToDrive } from '#lib/drive-upload.js';
	import { addRot, buildRemap, type OrgItem } from '#lib/organize.js';
	import PageTile from './PageTile.svelte';
	import { buildPdf } from './build.js';
	import type { Doc } from '#lib/types.js';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import RotateCwIcon from '@lucide/svelte/icons/rotate-cw';
	import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import UndoIcon from '@lucide/svelte/icons/undo-2';
	import RedoIcon from '@lucide/svelte/icons/redo-2';
	import ToStartIcon from '@lucide/svelte/icons/arrow-up-to-line';
	import ToEndIcon from '@lucide/svelte/icons/arrow-down-to-line';
	import ResetIcon from '@lucide/svelte/icons/list-restart';
	import SaveIcon from '@lucide/svelte/icons/cloud-upload';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import LoaderIcon from '@lucide/svelte/icons/loader-circle';
	import SelectAllIcon from '@lucide/svelte/icons/check-check';

	let { data }: { data: { doc: Doc; marks: Record<number, number> } } = $props();
	const doc = untrack(() => data.doc);
	let marks = $state(untrack(() => data.marks));

	let bytes: ArrayBuffer | null = null; // original PDF, for pdf-lib
	let pdf = $state.raw<PDFDocumentProxy | null>(null);
	let sizes = $state<Record<number, [number, number]>>({});
	let loading = $state(0);
	let loadError = $state<string | null>(null);

	let items = $state<OrgItem[]>([]);
	let original = '';
	let selected = $state(new Set<string>());
	let anchor: string | null = null; // for shift-range selection
	// phones: two columns even on 360px screens
	let tileWidth = $state(innerWidth < 640 ? Math.min(150, Math.floor((innerWidth - 40) / 2) - 16) : 150);
	let saving = $state<string | null>(null);
	let confirmReplace = $state(false);
	let onDrive = $state(!!doc.drive_file_id);

	let past = $state<string[]>([]);
	let future = $state<string[]>([]);

	const dirty = $derived(JSON.stringify(items.map(({ src, rot }) => [src, rot])) !== original);
	const n = $derived(items.length);

	let uid = 0;
	const newId = () => `p${++uid}`;

	// ---------- load ----------
	onMount(() => {
		refreshDrive();
		let cancelled = false;
		(async () => {
			try {
				const res = await fetch(`/api/pdf/${doc.id}`);
				if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? 'Could not download the PDF');
				const total = Number(res.headers.get('content-length')) || 0;
				const reader = res.body!.getReader();
				const chunks: Uint8Array[] = [];
				let got = 0;
				for (;;) {
					const { done, value } = await reader.read();
					if (done || cancelled) break;
					chunks.push(value);
					got += value.length;
					if (total) loading = got / total;
				}
				if (cancelled) return;
				const buf = new Uint8Array(got);
				let o = 0;
				for (const c of chunks) buf.set(c, o), (o += c.length);
				bytes = buf.buffer;
				const doc_ = await openPdfData(buf.slice());
				const s: Record<number, [number, number]> = {};
				const first = await doc_.getPage(1);
				const v = first.getViewport({ scale: 1 });
				for (let p = 1; p <= doc_.numPages; p++) s[p] = [v.width, v.height];
				sizes = s;
				pdf = doc_;
				items = Array.from({ length: doc_.numPages }, (_, i) => ({ id: newId(), src: i + 1, rot: 0 as const }));
				original = JSON.stringify(items.map(({ src, rot }) => [src, rot]));
				loading = 1;
			} catch (e) {
				loadError = (e as Error).message;
			}
		})();
		return () => (cancelled = true);
	});


	// ---------- thumbnails (rendered once per original page, cached as object URLs) ----------
	const cache = new Map<number, Promise<string>>();
	const urls: string[] = [];
	function thumb(src: number) {
		let p = cache.get(src);
		if (!p) {
			p = (async () => {
				const page = await pdf!.getPage(src);
				const real = page.getViewport({ scale: 1 });
				if (Math.abs(real.width - sizes[src][0]) > 0.5 || Math.abs(real.height - sizes[src][1]) > 0.5)
					sizes[src] = [real.width, real.height];
				const vp = page.getViewport({ scale: 360 / real.width });
				const canvas = document.createElement('canvas');
				canvas.width = vp.width;
				canvas.height = vp.height;
				await page.render({ canvas, viewport: vp }).promise;
				const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
				const u = URL.createObjectURL(blob!);
				urls.push(u);
				return u;
			})();
			cache.set(src, p);
		}
		return p;
	}
	onDestroy(() => urls.forEach((u) => URL.revokeObjectURL(u)));

	// ---------- edits with undo ----------
	function snapshot() {
		return JSON.stringify(items);
	}
	function commit(prev: string) {
		if (prev === snapshot()) return;
		past = [...past.slice(-99), prev];
		future = [];
	}
	function edit(fn: () => void) {
		const prev = snapshot();
		fn();
		commit(prev);
	}
	function undo() {
		const prev = past.at(-1);
		if (!prev) return;
		future = [...future, snapshot()];
		past = past.slice(0, -1);
		items = JSON.parse(prev);
	}
	function redo() {
		const next = future.at(-1);
		if (!next) return;
		past = [...past, snapshot()];
		future = future.slice(0, -1);
		items = JSON.parse(next);
	}

	const targets = (id?: string) => (id ? [id] : [...selected]);

	function rotate(by: number, id?: string) {
		const ids = new Set(targets(id));
		edit(() => (items = items.map((it) => (ids.has(it.id) ? { ...it, rot: addRot(it.rot, by) } : it))));
	}
	function remove(id?: string) {
		const ids = new Set(targets(id));
		if (ids.size >= items.length) return toast.error('A PDF needs at least one page');
		edit(() => (items = items.filter((it) => !ids.has(it.id))));
		selected = new Set([...selected].filter((s) => !ids.has(s)));
	}
	function duplicate(id?: string) {
		const ids = new Set(targets(id));
		edit(() => (items = items.flatMap((it) => (ids.has(it.id) ? [it, { ...it, id: newId() }] : [it]))));
	}
	function moveTo(end: boolean) {
		const ids = new Set(targets());
		edit(() => {
			const moving = items.filter((it) => ids.has(it.id));
			const rest = items.filter((it) => !ids.has(it.id));
			items = end ? [...rest, ...moving] : [...moving, ...rest];
		});
	}
	function reset() {
		edit(() => {
			items = Array.from({ length: pdf!.numPages }, (_, i) => ({ id: newId(), src: i + 1, rot: 0 as const }));
		});
		selected = new Set();
	}

	// drag & drop
	let dragStart: string | null = null;
	function consider(e: CustomEvent<DndEvent<OrgItem>>) {
		dragStart ??= snapshot();
		items = e.detail.items;
	}
	function finalize(e: CustomEvent<DndEvent<OrgItem>>) {
		items = e.detail.items;
		if (dragStart) commit(dragStart);
		dragStart = null;
	}

	// selection: click, ctrl/cmd toggles, shift selects range
	function select(e: MouseEvent, id: string) {
		// touch has no Ctrl/Shift: once something is selected, taps add/remove pages
		const touchMulti = (e as PointerEvent).pointerType === 'touch' && selected.size > 0;
		const next = new Set(e.ctrlKey || e.metaKey || e.shiftKey || touchMulti ? selected : []);
		if (e.shiftKey && anchor) {
			const a = items.findIndex((it) => it.id === anchor);
			const b = items.findIndex((it) => it.id === id);
			for (let i = Math.min(a, b); i <= Math.max(a, b); i++) next.add(items[i].id);
		} else if ((e.ctrlKey || e.metaKey || touchMulti) && next.has(id)) next.delete(id);
		else next.add(id);
		anchor = id;
		selected = next;
	}

	function onKey(e: KeyboardEvent) {
		if ((e.target as Element | null)?.closest?.('input, textarea, [contenteditable="true"]')) return;
		const mod = e.ctrlKey || e.metaKey;
		const k = e.key.toLowerCase();
		if (mod && k === 'z') return e.preventDefault(), e.shiftKey ? redo() : undo();
		if (mod && k === 'y') return e.preventDefault(), redo();
		if (mod && k === 'a') return e.preventDefault(), (selected = new Set(items.map((i) => i.id)));
		if (mod) return;
		if (e.key === 'Escape') selected = new Set();
		else if (!selected.size) return;
		else if (e.key === 'Delete' || e.key === 'Backspace') remove();
		else if (k === 'r') rotate(e.shiftKey ? -90 : 90);
		else if (k === 'd') duplicate();
	}

	// ---------- output ----------
	async function build(): Promise<Blob> {
		const out = await buildPdf(bytes!, items, doc.title);
		return new Blob([out as BlobPart], { type: 'application/pdf' });
	}

	async function download() {
		saving = 'Building PDF…';
		try {
			const blob = await build();
			const a = document.createElement('a');
			a.href = URL.createObjectURL(blob);
			a.download = `${doc.title}.pdf`;
			a.click();
			setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
		} catch (e) {
			toast.error(`Could not build PDF: ${(e as Error).message}`);
		} finally {
			saving = null;
		}
	}

	async function save(asCopy: boolean) {
		confirmReplace = false;
		const id = toast.loading('Building PDF…');
		saving = 'Saving…';
		try {
			const blob = await build();
			const progress = (f: number) => toast.loading(`Uploading to Google Drive… ${Math.round(f * 100)}%`, { id });
			if (asCopy) {
				const copy = await uploadToDrive(doc.id, blob, { mode: 'new', asCopy: true, title: `${doc.title} (organized)` }, progress);
				toast.success('Saved as a new document', { id, action: { label: 'Open', onClick: () => goto(`/read/${copy.id}`) } });
				return;
			}
			await uploadToDrive(doc.id, blob, { mode: onDrive ? 'replace' : 'new' }, progress);
			toast.loading('Moving annotations to their new pages…', { id });
			// exact sizes for rotated pages (thumbnails may not have rendered them yet)
			for (const src of new Set(items.filter((i) => i.rot).map((i) => i.src))) {
				const vp = (await pdf!.getPage(src)).getViewport({ scale: 1 });
				sizes[src] = [vp.width, vp.height];
			}
			await api('POST', `/api/documents/${doc.id}/remap`, {
				items: items.map(({ src, rot }) => ({ src, rot })),
				sizes
			});
			const map = buildRemap(items);
			marks = Object.fromEntries([...map].filter(([src]) => marks[src]).map(([src, m]) => [m.to, marks[src]]));
			// the saved file is now the original: restart numbering from it
			const saved = await openPdfData(new Uint8Array(await blob.arrayBuffer()));
			bytes = await blob.arrayBuffer();
			cache.clear();
			const first = (await saved.getPage(1)).getViewport({ scale: 1 });
			sizes = Object.fromEntries(Array.from({ length: saved.numPages }, (_, i) => [i + 1, [first.width, first.height]]));
			pdf = saved;
			items = Array.from({ length: saved.numPages }, (_, i) => ({ id: newId(), src: i + 1, rot: 0 as const }));
			original = JSON.stringify(items.map(({ src, rot }) => [src, rot]));
			past = [];
			future = [];
			selected = new Set();
			onDrive = true;
			toast.success('Saved to Google Drive', {
				id,
				description: 'Previous version is kept in Drive’s version history.',
				action: { label: 'Open', onClick: () => goto(`/read/${doc.id}`) }
			});
		} catch (e) {
			toast.error((e as Error).message, { id });
		} finally {
			saving = null;
		}
	}

	beforeNavigate(({ cancel, type }) => {
		if (dirty && type !== 'leave' && !confirm('Discard your page changes?')) cancel();
	});
	function beforeUnload(e: BeforeUnloadEvent) {
		if (dirty) e.preventDefault();
	}

	const canDrive = $derived(drive.connected);
</script>

<svelte:window onkeydown={onKey} onbeforeunload={beforeUnload} />
<svelte:head><title>Organize · {doc.title} — Shelf</title></svelte:head>

{#snippet tool(label: string, onclick: () => void, Icon: typeof TrashIcon, disabled = false, key = '')}
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon-sm" aria-label={label} {disabled} {onclick}><Icon /></Button>
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Content>{label}{#if key}<kbd class="bg-background/20 ml-1.5 rounded px-1 text-[10px]">{key}</kbd>{/if}</Tooltip.Content>
	</Tooltip.Root>
{/snippet}

<div class="bg-background flex h-dvh flex-col">
	<header class="flex min-h-12 shrink-0 flex-wrap items-center gap-1 border-b px-2 py-1">
		<Button variant="ghost" size="icon-sm" href="/read/{doc.id}" aria-label="Back to reader"><ArrowLeftIcon /></Button>
		<div class="mx-2 min-w-0 flex-1 sm:flex-none">
			<h1 class="truncate text-sm font-medium" title={doc.title}>{doc.title}</h1>
			<p class="text-muted-foreground text-xs">
				Organize pages · {n} page{n === 1 ? '' : 's'}{selected.size ? ` · ${selected.size} selected` : ''}{dirty ? ' · unsaved changes' : ''}
			</p>
		</div>

		<div class="no-scrollbar order-last flex w-full items-center gap-0.5 overflow-x-auto sm:order-none sm:mx-auto sm:w-auto">
			{@render tool('Undo', undo, UndoIcon, !past.length, 'Ctrl Z')}
			{@render tool('Redo', redo, RedoIcon, !future.length, 'Ctrl ⇧ Z')}
			<Separator orientation="vertical" class="mx-1 !h-5" />
			{@render tool('Select all', () => (selected = new Set(items.map((i) => i.id))), SelectAllIcon, !n, 'Ctrl A')}
			{@render tool('Rotate left', () => rotate(-90), RotateCcwIcon, !selected.size, '⇧ R')}
			{@render tool('Rotate right', () => rotate(90), RotateCwIcon, !selected.size, 'R')}
			{@render tool('Duplicate', () => duplicate(), CopyIcon, !selected.size, 'D')}
			{@render tool('Move to start', () => moveTo(false), ToStartIcon, !selected.size)}
			{@render tool('Move to end', () => moveTo(true), ToEndIcon, !selected.size)}
			{@render tool('Delete', () => remove(), TrashIcon, !selected.size, 'Del')}
			<Separator orientation="vertical" class="mx-1 !h-5" />
			{@render tool('Reset to original order', reset, ResetIcon, !dirty)}
			<div class="ml-2 hidden w-28 items-center lg:flex" title="Thumbnail size">
				<Slider type="single" min={90} max={260} step={10} bind:value={tileWidth} aria-label="Thumbnail size" />
			</div>
		</div>

		<div class="flex shrink-0 items-center gap-1">
			<Button variant="outline" size="sm" onclick={download} disabled={!pdf || !!saving} aria-label="Download"><DownloadIcon /><span class="hidden sm:inline">Download</span></Button>
			<div class="flex">
				<Button
					size="sm"
					class="rounded-r-none"
					disabled={!pdf || !!saving || !dirty || !canDrive}
					title={canDrive ? undefined : 'Connect Google Drive in Settings to save'}
					onclick={() => (confirmReplace = true)}
				>
					{#if saving}<LoaderIcon class="animate-spin" />{:else}<SaveIcon />{/if}
					Save to Drive
				</Button>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} size="sm" class="rounded-l-none border-l border-l-primary-foreground/20 px-1.5" disabled={!pdf || !!saving || !canDrive} aria-label="More save options">
								<ChevronDownIcon />
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="w-64">
						<DropdownMenu.Item disabled={!dirty} onclick={() => (confirmReplace = true)}>
							{onDrive ? 'Replace the Drive file' : 'Upload to Drive and use it'}
						</DropdownMenu.Item>
						<DropdownMenu.Item onclick={() => save(true)}>Save as copy (new document)</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>
		</div>
	</header>

	{#if drive.loaded && !canDrive}
		<div class="bg-muted/60 text-muted-foreground border-b px-4 py-1.5 text-center text-xs">
			Google Drive is not connected — you can still reorder and <b>Download</b>. <a class="text-foreground underline" href="/settings">Connect Drive</a> to save back.
		</div>
	{/if}

	<main class="bg-muted/40 min-h-0 flex-1 overflow-y-auto">
		{#if loadError}
			<div class="grid h-full place-items-center p-6 text-center">
				<div>
					<p class="mb-1 font-medium">Couldn’t load this PDF</p>
					<p class="text-muted-foreground mb-4 text-sm">{loadError}</p>
					<Button variant="outline" onclick={() => location.reload()}>Retry</Button>
				</div>
			</div>
		{:else if !pdf}
			<div class="grid h-full place-items-center">
				<div class="flex w-64 flex-col items-center gap-3">
					<LoaderIcon class="text-muted-foreground size-6 animate-spin" />
					<div class="bg-muted h-1.5 w-full overflow-hidden rounded-full">
						<div class="bg-primary h-full transition-[width]" style:width="{Math.max(5, loading * 100)}%"></div>
					</div>
					<p class="text-muted-foreground text-sm">Loading pages…</p>
				</div>
			</div>
		{:else}
			<!-- click on empty space clears selection -->
			<div
				class="flex flex-wrap content-start justify-center gap-2 p-2 sm:justify-start sm:p-4"
				role="listbox"
				aria-label="Pages — drag to reorder"
				aria-multiselectable="true"
				tabindex="-1"
				use:dndzone={{ items, flipDurationMs: 200, type: 'pages', dropTargetStyle: {}, dragDisabled: !!saving, delayTouchStart: true }}
				onconsider={consider}
				onfinalize={finalize}
				onclick={(e) => e.target === e.currentTarget && (selected = new Set())}
				onkeydown={() => {}}
			>
				{#each items as it, i (it.id)}
					<div animate:flip={{ duration: 200 }}>
						<PageTile
							item={it}
							index={i}
							width={tileWidth}
							size={sizes[it.src] ?? [612, 792]}
							selected={selected.has(it.id)}
							marks={items.findIndex((x) => x.src === it.src) === i ? (marks[it.src] ?? 0) : 0}
							{thumb}
							onselect={(e) => select(e, it.id)}
							onrotate={() => rotate(90, it.id)}
							onduplicate={() => duplicate(it.id)}
							ondelete={() => remove(it.id)}
						/>
					</div>
				{/each}
			</div>
			<p class="text-muted-foreground pb-6 text-center text-xs">
				<span class="[@media(hover:none)]:hidden">Drag pages to reorder · click to select, Ctrl/⌘-click to add, Shift-click for a range · R rotate · D duplicate · Del delete</span>
				<span class="hidden [@media(hover:none)]:inline">Press and hold a page, then drag to move it · tap to select, then tap more pages to add them</span>
			</p>
		{/if}
	</main>
</div>

<AlertDialog.Root bind:open={confirmReplace}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{onDrive ? 'Replace the file on Google Drive?' : 'Upload the organized PDF to Google Drive?'}</AlertDialog.Title>
			<AlertDialog.Description>
				{#if onDrive}
					The Drive file keeps its link and gets the new page order. Google keeps the previous version in the file’s version history,
					where you can restore it.
				{:else}
					The organized PDF is uploaded to your Drive (folder “Shelf”) and this document will use it from now on. The original link is not
					changed.
				{/if}
				Annotations and bookmarks move with their pages; those on deleted pages are removed. The PDF’s own table of contents is not kept.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
			<AlertDialog.Action onclick={() => save(false)}>{onDrive ? 'Replace' : 'Upload'}</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
