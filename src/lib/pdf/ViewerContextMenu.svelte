<script lang="ts">
	import * as ContextMenu from '#lib/components/ui/context-menu/index.js';
	import { toast } from 'svelte-sonner';
	import { settings, INK } from '#lib/settings.svelte.js';
	import { clientToSvg } from './geometry.js';
	import type { Reader } from './reader.svelte.js';
	import type { PageTheme, ViewMode } from '#lib/types.js';
	import type { Snippet } from 'svelte';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import HighlighterIcon from '@lucide/svelte/icons/highlighter';
	import UnderlineIcon from '@lucide/svelte/icons/underline';
	import StrikeIcon from '@lucide/svelte/icons/strikethrough';
	import SearchIcon from '@lucide/svelte/icons/search';
	import NoteIcon from '@lucide/svelte/icons/sticky-note';
	import BookmarkIcon from '@lucide/svelte/icons/bookmark';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import ZoomInIcon from '@lucide/svelte/icons/zoom-in';
	import ZoomOutIcon from '@lucide/svelte/icons/zoom-out';
	import RotateIcon from '@lucide/svelte/icons/rotate-cw';
	import FitIcon from '@lucide/svelte/icons/scan';
	import LayoutIcon from '@lucide/svelte/icons/layout-template';
	import PaletteIcon from '@lucide/svelte/icons/palette';
	import LinkIcon from '@lucide/svelte/icons/link';
	import FocusIcon from '@lucide/svelte/icons/scan-eye';
	import ExpandIcon from '@lucide/svelte/icons/expand';
	import PanelLeftIcon from '@lucide/svelte/icons/panel-left';
	import GridIcon from '@lucide/svelte/icons/layout-grid';
	import { goto } from '$app/navigation';

	let {
		reader,
		children,
		annotateSelection,
		copyLink,
		search
	}: {
		reader: Reader;
		children: Snippet;
		annotateSelection: (type: 'highlight' | 'underline' | 'strike', range: Range) => void;
		copyLink: () => void;
		search: (q: string) => void;
	} = $props();

	/** what was under the cursor when the menu opened */
	let ctx = $state<{ page: number | null; point: [number, number] | null; annotationId: string | null; text: string }>({
		page: null, point: null, annotationId: null, text: ''
	});

	let range: Range | null = null;

	function capture(e: MouseEvent) {
		const target = e.target as Element;
		const pageEl = target.closest<HTMLElement>('[data-page]');
		const svg = pageEl?.querySelector('svg');
		const sel = getSelection();
		range = sel && !sel.isCollapsed && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
		ctx = {
			page: pageEl ? Number(pageEl.dataset.page) : null,
			point: svg ? clientToSvg(svg, e.clientX, e.clientY) : null,
			// shapes ignore the pointer outside select mode, so hit-test the point
			annotationId:
				document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.closest('[data-aid]'))?.closest<SVGElement>('[data-aid]')
					?.dataset.aid ?? null,
			text: sel && !sel.isCollapsed ? sel.toString().trim() : ''
		};
	}

	const annotation = $derived(reader.annotations.find((a) => a.id === ctx.annotationId));
	const page = $derived(ctx.page ?? reader.page);

	function addNote() {
		if (!ctx.point || !ctx.page) return;
		reader
			.addAnnotation({ page: ctx.page, type: 'note', color: settings.color, width: 1, data: { x: ctx.point[0], y: ctx.point[1] }, text: '' })
			.then((a) => (reader.selectedId = a.id));
	}

	async function copy() {
		await navigator.clipboard.writeText(ctx.text);
		toast.success('Copied');
	}

	const VIEWS: { id: ViewMode; label: string }[] = [
		{ id: 'single', label: 'Single page' },
		{ id: 'spread', label: 'Two-page spread' },
		{ id: 'continuous', label: 'Continuous scroll' }
	];
	const THEMES: { id: PageTheme; label: string }[] = [
		{ id: 'normal', label: 'Paper' },
		{ id: 'sepia', label: 'Sepia' },
		{ id: 'night', label: 'Night' }
	];
</script>

<ContextMenu.Root>
	<ContextMenu.Trigger class="absolute inset-0" oncontextmenucapture={capture}>
		{@render children()}
	</ContextMenu.Trigger>
	<ContextMenu.Content class="w-60">
		{#if ctx.text}
			<ContextMenu.Label class="text-muted-foreground max-w-56 truncate text-xs font-normal">“{ctx.text}”</ContextMenu.Label>
			<ContextMenu.Item onclick={copy}><CopyIcon />Copy<ContextMenu.Shortcut>Ctrl C</ContextMenu.Shortcut></ContextMenu.Item>
			<ContextMenu.Item onclick={() => range && annotateSelection('highlight', range)}><HighlighterIcon />Highlight</ContextMenu.Item>
			<ContextMenu.Item onclick={() => range && annotateSelection('underline', range)}><UnderlineIcon />Underline</ContextMenu.Item>
			<ContextMenu.Item onclick={() => range && annotateSelection('strike', range)}><StrikeIcon />Strikethrough</ContextMenu.Item>
			<ContextMenu.Item onclick={() => search(ctx.text.slice(0, 100))}><SearchIcon />Search in document</ContextMenu.Item>
			<ContextMenu.Separator />
		{/if}

		{#if annotation}
			<ContextMenu.Item onclick={() => (reader.tool = 'select', reader.selectedId = annotation.id)}>
				<PencilIcon />{annotation.type === 'note' ? 'Edit note' : 'Edit annotation'}
			</ContextMenu.Item>
			<ContextMenu.Sub>
				<ContextMenu.SubTrigger><PaletteIcon />Color</ContextMenu.SubTrigger>
				<ContextMenu.SubContent class="p-2">
					<div class="grid grid-cols-4 gap-2">
						{#each INK as c (c)}
							<ContextMenu.Item
								class="size-6 rounded-full p-0 ring-offset-2 ring-offset-popover data-highlighted:ring-2 data-highlighted:ring-foreground/40 {annotation.color === c ? 'ring-2 ring-foreground' : ''}"
								style="background: {c}"
								aria-label="Color {c}"
								onclick={() => reader.updateAnnotation(annotation.id, { color: c })}
							/>
						{/each}
					</div>
				</ContextMenu.SubContent>
			</ContextMenu.Sub>
			<ContextMenu.Item variant="destructive" onclick={() => reader.deleteAnnotation(annotation.id)}>
				<TrashIcon />Delete annotation<ContextMenu.Shortcut>Del</ContextMenu.Shortcut>
			</ContextMenu.Item>
			<ContextMenu.Separator />
		{/if}

		{#if ctx.page}
			<ContextMenu.Item onclick={addNote}><NoteIcon />Add note here</ContextMenu.Item>
			<ContextMenu.Item onclick={() => reader.toggleBookmark(page)}>
				<BookmarkIcon />{reader.bookmarkAt(page) ? `Remove bookmark (p. ${page})` : `Bookmark page ${page}`}
				<ContextMenu.Shortcut>B</ContextMenu.Shortcut>
			</ContextMenu.Item>
			<ContextMenu.Separator />
		{/if}

		<ContextMenu.Item disabled={reader.page <= 1} onclick={() => reader.step(-1)}>
			<ChevronLeftIcon />Previous page<ContextMenu.Shortcut>K</ContextMenu.Shortcut>
		</ContextMenu.Item>
		<ContextMenu.Item disabled={reader.page >= reader.numPages} onclick={() => reader.step(1)}>
			<ChevronRightIcon />Next page<ContextMenu.Shortcut>J</ContextMenu.Shortcut>
		</ContextMenu.Item>
		<ContextMenu.Separator />
		<ContextMenu.Item onclick={() => reader.zoomBy(1.2)}><ZoomInIcon />Zoom in<ContextMenu.Shortcut>+</ContextMenu.Shortcut></ContextMenu.Item>
		<ContextMenu.Item onclick={() => reader.zoomBy(1 / 1.2)}><ZoomOutIcon />Zoom out<ContextMenu.Shortcut>−</ContextMenu.Shortcut></ContextMenu.Item>
		<ContextMenu.Item onclick={() => reader.setZoom('auto')}><FitIcon />Automatic zoom<ContextMenu.Shortcut>0</ContextMenu.Shortcut></ContextMenu.Item>
		<ContextMenu.Item onclick={() => (reader.rotation = (reader.rotation + 90) % 360)}><RotateIcon />Rotate<ContextMenu.Shortcut>]</ContextMenu.Shortcut></ContextMenu.Item>
		<ContextMenu.Sub>
			<ContextMenu.SubTrigger><LayoutIcon />Layout</ContextMenu.SubTrigger>
			<ContextMenu.SubContent>
				<ContextMenu.RadioGroup bind:value={reader.viewMode}>
					{#each VIEWS as v (v.id)}<ContextMenu.RadioItem value={v.id}>{v.label}</ContextMenu.RadioItem>{/each}
				</ContextMenu.RadioGroup>
			</ContextMenu.SubContent>
		</ContextMenu.Sub>
		<ContextMenu.Sub>
			<ContextMenu.SubTrigger><PaletteIcon />Page color</ContextMenu.SubTrigger>
			<ContextMenu.SubContent>
				<ContextMenu.RadioGroup bind:value={settings.pageTheme}>
					{#each THEMES as t (t.id)}<ContextMenu.RadioItem value={t.id}>{t.label}</ContextMenu.RadioItem>{/each}
				</ContextMenu.RadioGroup>
			</ContextMenu.SubContent>
		</ContextMenu.Sub>
		<ContextMenu.Separator />
		<ContextMenu.Item onclick={() => (reader.sidebarOpen = !reader.sidebarOpen)}>
			<PanelLeftIcon />{reader.sidebarOpen ? 'Hide' : 'Show'} sidebar<ContextMenu.Shortcut>\</ContextMenu.Shortcut>
		</ContextMenu.Item>
		<ContextMenu.Item onclick={() => (reader.focusMode = !reader.focusMode)}>
			<FocusIcon />{reader.focusMode ? 'Exit focus mode' : 'Focus mode'}<ContextMenu.Shortcut>F</ContextMenu.Shortcut>
		</ContextMenu.Item>
		<ContextMenu.Item onclick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>
			<ExpandIcon />{document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'}
		</ContextMenu.Item>
		<ContextMenu.Item onclick={copyLink}><LinkIcon />Copy link to page</ContextMenu.Item>
		<ContextMenu.Item onclick={() => goto(`/organize/${reader.docId}`)}><GridIcon />Organize pages</ContextMenu.Item>
	</ContextMenu.Content>
</ContextMenu.Root>
