<script lang="ts">
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import Thumb from './Thumb.svelte';
	import Outline, { type OutlineNode } from './Outline.svelte';
	import { runSearch } from './search.js';
	import type { Reader } from './reader.svelte.js';
	import type { AnnotationType } from '#lib/types.js';
	import ImagesIcon from '@lucide/svelte/icons/gallery-vertical-end';
	import ListTreeIcon from '@lucide/svelte/icons/list-tree';
	import BookmarkIcon from '@lucide/svelte/icons/bookmark';
	import HighlighterIcon from '@lucide/svelte/icons/highlighter';
	import SearchIcon from '@lucide/svelte/icons/search';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import ScanIcon from '@lucide/svelte/icons/scan-text';
	import LoaderIcon from '@lucide/svelte/icons/loader-circle';

	let { reader, outline, onocr }: { reader: Reader; outline: OutlineNode[]; onocr: () => void } = $props();

	let controller: AbortController | undefined;
	let timer: ReturnType<typeof setTimeout>;
	let searchInput = $state<HTMLInputElement | null>(null);

	export function focusSearch() {
		reader.sidebarOpen = true;
		reader.sidebarTab = 'search';
		setTimeout(() => searchInput?.select(), 50);
	}

	export function searchFor(q: string) {
		reader.search.query = q;
		focusSearch();
		onQuery();
	}

	function onQuery() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			controller?.abort();
			controller = new AbortController();
			runSearch(reader, reader.search.query, controller.signal);
		}, 250);
	}

	export function nextResult(dir: 1 | -1) {
		const r = reader.search.results;
		if (!r.length) return;
		reader.search.active = (reader.search.active + dir + r.length) % r.length;
		reader.goTo(r[reader.search.active].page);
	}

	const LABEL: Record<AnnotationType, string> = {
		highlight: 'Highlight', underline: 'Underline', strike: 'Strikethrough', pen: 'Drawing',
		marker: 'Marker', rect: 'Box', note: 'Note'
	};
	let typeFilter = $state<'all' | AnnotationType>('all');
	const annotations = $derived(
		reader.annotations
			.filter((a) => typeFilter === 'all' || a.type === typeFilter)
			.toSorted((a, b) => a.page - b.page || a.created_at - b.created_at)
	);
	const noTextAnywhere = $derived(
		reader.numPages > 0 &&
			Object.keys(reader.textPages).length > 0 &&
			!Object.values(reader.textPages).some(Boolean) &&
			!Object.keys(reader.ocr).length
	);
	const tabs = [
		{ v: 'thumbs', icon: ImagesIcon, label: 'Pages' },
		{ v: 'outline', icon: ListTreeIcon, label: 'Contents' },
		{ v: 'bookmarks', icon: BookmarkIcon, label: 'Bookmarks' },
		{ v: 'notes', icon: HighlighterIcon, label: 'Annotations' },
		{ v: 'search', icon: SearchIcon, label: 'Search' }
	];
</script>

<Tabs.Root bind:value={reader.sidebarTab} class="flex min-h-0 flex-1 flex-col gap-0">
	<Tabs.List class="m-2 grid w-auto grid-cols-5">
		{#each tabs as t (t.v)}
			<Tabs.Trigger value={t.v} title={t.label} aria-label={t.label}><t.icon /></Tabs.Trigger>
		{/each}
	</Tabs.List>

	<Tabs.Content value="thumbs" class="min-h-0 flex-1 no-scrollbar overflow-y-auto px-2 pb-4">
		{#each { length: reader.numPages }, i (i)}
			<Thumb {reader} num={i + 1} />
		{/each}
	</Tabs.Content>

	<Tabs.Content value="outline" class="min-h-0 flex-1 no-scrollbar overflow-y-auto px-2 pb-4">
		{#if outline.length}
			<Outline {reader} items={outline} />
		{:else}
			<p class="text-muted-foreground p-4 text-center text-sm">This PDF has no table of contents.</p>
		{/if}
	</Tabs.Content>

	<Tabs.Content value="bookmarks" class="min-h-0 flex-1 no-scrollbar overflow-y-auto px-2 pb-4">
		<Button variant="outline" size="sm" class="mb-2 w-full" onclick={() => reader.toggleBookmark()}>
			<BookmarkIcon />{reader.bookmarkAt(reader.page) ? 'Remove' : 'Bookmark'} page {reader.page}
		</Button>
		{#each reader.bookmarks as b (b.id)}
			<div class="group hover:bg-muted flex items-center gap-2 rounded-md px-2 py-1.5">
				<button class="flex flex-1 items-center gap-2 text-left text-sm" onclick={() => reader.goTo(b.page)}>
					<BookmarkIcon class="text-primary size-4 shrink-0" />
					<span class="flex-1 truncate">{b.label || `Page ${b.page}`}</span>
					<span class="text-muted-foreground text-xs tabular-nums">p. {b.page}</span>
				</button>
				<Button variant="ghost" size="icon-xs" class="opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100" onclick={() => reader.toggleBookmark(b.page)} aria-label="Remove bookmark"><TrashIcon /></Button>
			</div>
		{:else}
			<p class="text-muted-foreground p-4 text-center text-sm">No bookmarks yet. Press <kbd class="bg-muted rounded px-1">B</kbd> to bookmark the current page.</p>
		{/each}
	</Tabs.Content>

	<Tabs.Content value="notes" class="min-h-0 flex-1 no-scrollbar overflow-y-auto px-2 pb-4">
		<select bind:value={typeFilter} class="border-input bg-background mb-2 h-8 w-full rounded-md border px-2 text-sm">
			<option value="all">All types ({reader.annotations.length})</option>
			{#each Object.entries(LABEL) as [v, l] (v)}<option value={v}>{l}</option>{/each}
		</select>
		{#each annotations as a (a.id)}
			<button
				class="hover:bg-muted mb-1 flex w-full gap-2 rounded-md p-2 text-left text-sm {reader.selectedId === a.id ? 'bg-muted' : ''}"
				onclick={() => (reader.goTo(a.page), (reader.selectedId = a.id))}
			>
				<span class="mt-1 size-3 shrink-0 rounded-sm" style:background={a.color}></span>
				<span class="min-w-0 flex-1">
					<span class="text-muted-foreground flex justify-between text-xs"><span>{LABEL[a.type]}</span><span>p. {a.page}</span></span>
					{#if a.text}<span class="line-clamp-3 break-words">{a.text}</span>{/if}
				</span>
			</button>
		{:else}
			<p class="text-muted-foreground p-4 text-center text-sm">Highlights, drawings and notes appear here.</p>
		{/each}
	</Tabs.Content>

	<Tabs.Content value="search" class="flex min-h-0 flex-1 flex-col px-2 pb-2">
		<div class="relative mb-2">
			<SearchIcon class="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
			<Input
				bind:ref={searchInput}
				class="h-8 pl-8"
				placeholder="Search in document…"
				bind:value={reader.search.query}
				oninput={onQuery}
				onkeydown={(e) => e.key === 'Enter' && nextResult(e.shiftKey ? -1 : 1)}
			/>
		</div>
		<div class="text-muted-foreground mb-1 flex items-center gap-2 px-1 text-xs">
			{#if reader.search.busy}<LoaderIcon class="size-3 animate-spin" />Searching…{:else if reader.search.query}{reader.search.results.length} results{/if}
		</div>
		{#if noTextAnywhere}
			<div class="bg-muted/60 mb-2 rounded-md p-3 text-xs">
				<p class="mb-2">This looks like a scanned PDF — no searchable text. Run OCR to make it searchable and selectable.</p>
				<Button size="sm" variant="secondary" onclick={onocr}><ScanIcon />Make searchable</Button>
			</div>
		{/if}
		<div class="min-h-0 flex-1 no-scrollbar overflow-y-auto">
			{#each reader.search.results as r, i (i)}
				<button
					class="hover:bg-muted mb-0.5 block w-full rounded-md p-2 text-left text-xs {reader.search.active === i ? 'bg-muted' : ''}"
					onclick={() => ((reader.search.active = i), reader.goTo(r.page))}
				>
					<span class="text-muted-foreground mb-0.5 block">Page {r.page}</span>
					<span class="line-clamp-2">{r.snippet}</span>
				</button>
			{/each}
		</div>
	</Tabs.Content>
</Tabs.Root>
