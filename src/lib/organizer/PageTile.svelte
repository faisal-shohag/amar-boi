<script lang="ts">
	import type { OrgItem } from '#lib/organize.js';
	import RotateIcon from '@lucide/svelte/icons/rotate-cw';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import CheckIcon from '@lucide/svelte/icons/check';
	import NoteIcon from '@lucide/svelte/icons/highlighter';

	let {
		item,
		index,
		width,
		size,
		selected,
		marks = 0,
		thumb,
		onselect,
		onrotate,
		onduplicate,
		ondelete
	}: {
		item: OrgItem;
		index: number;
		width: number;
		size: [number, number];
		selected: boolean;
		marks?: number;
		thumb: (src: number) => Promise<string>;
		onselect: (e: MouseEvent) => void;
		onrotate: () => void;
		onduplicate: () => void;
		ondelete: () => void;
	} = $props();

	let el: HTMLDivElement;
	let url = $state<string | null>(null);

	$effect(() => {
		const src = item.src;
		const io = new IntersectionObserver(
			([e]) => {
				if (!e.isIntersecting) return;
				io.disconnect();
				thumb(src).then((u) => (url = u));
			},
			{ rootMargin: '400px' }
		);
		io.observe(el);
		return () => io.disconnect();
	});

	const sideways = $derived(item.rot % 180 !== 0);
	const ratio = $derived(Math.min(1.6, Math.max(0.5, size[1] / size[0]))); // page height / width
	// constant box (portrait page) so rows stay even; a sideways page is fitted inside it
	const boxH = $derived(Math.round(width * ratio));
	// page element size before the CSS rotation
	const pageW = $derived(sideways ? Math.round(width / ratio) : width);
	const pageH = $derived(sideways ? width : boxH);
</script>

<div
	bind:this={el}
	class="group relative flex select-none flex-col items-center gap-1.5 rounded-xl p-2 transition-colors {selected ? 'bg-primary/10 ring-primary ring-2' : 'hover:bg-muted'}"
	style:width="{width + 16}px"
	role="option"
	aria-selected={selected}
	aria-label="Page {index + 1}, original page {item.src}{item.rot ? `, rotated ${item.rot}°` : ''}"
	tabindex="-1"
	onclick={onselect}
	onkeydown={() => {}}
>
	<div class="grid place-items-center" style:width="{width}px" style:height="{boxH}px">
		<div
			class="overflow-hidden rounded-sm bg-white shadow-md transition-transform duration-300 ease-out"
			style:width="{pageW}px"
			style:height="{pageH}px"
			style:transform="rotate({item.rot}deg)"
		>
			{#if url}
				<img src={url} alt="" class="size-full object-fill" draggable="false" />
			{:else}
				<div class="bg-muted size-full animate-pulse"></div>
			{/if}
		</div>
	</div>

	<div class="flex w-full items-center justify-between gap-1 px-0.5 text-xs">
		<span class="font-medium tabular-nums">{index + 1}</span>
		{#if item.src !== index + 1 || item.rot}
			<span class="text-muted-foreground tabular-nums" title="Original page">was {item.src}</span>
		{/if}
		{#if marks}
			<span class="text-amber-600 dark:text-amber-400" title="{marks} annotation(s)/bookmark(s) move with this page"><NoteIcon class="size-3" /></span>
		{/if}
	</div>

	{#if selected}
		<span class="bg-primary text-primary-foreground absolute top-1 left-1 grid size-5 place-items-center rounded-full"><CheckIcon class="size-3" /></span>
	{/if}

	<!-- quick actions on hover -->
	<div class="bg-background/95 absolute top-2 right-2 flex gap-0.5 rounded-md border p-0.5 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
		<button class="hover:bg-muted rounded p-1" onclick={(e) => (e.stopPropagation(), onrotate())} aria-label="Rotate page {index + 1}" title="Rotate">
			<RotateIcon class="size-3.5" />
		</button>
		<button class="hover:bg-muted rounded p-1" onclick={(e) => (e.stopPropagation(), onduplicate())} aria-label="Duplicate page {index + 1}" title="Duplicate">
			<CopyIcon class="size-3.5" />
		</button>
		<button class="hover:bg-muted text-destructive rounded p-1" onclick={(e) => (e.stopPropagation(), ondelete())} aria-label="Delete page {index + 1}" title="Delete">
			<TrashIcon class="size-3.5" />
		</button>
	</div>
</div>
