<script lang="ts">
	import type { Reader } from './reader.svelte.js';

	let { reader, num }: { reader: Reader; num: number } = $props();

	let el: HTMLButtonElement;
	let canvas: HTMLCanvasElement;
	let seen = $state(false);
	const current = $derived(reader.page === num);
	const marked = $derived(!!reader.bookmarkAt(num));
	const notes = $derived(reader.annotations.some((a) => a.page === num));
	const size = $derived(reader.sizes[num] ?? reader.baseSize);

	$effect(() => {
		const io = new IntersectionObserver(([e]) => e.isIntersecting && (seen = true), { rootMargin: '200px' });
		io.observe(el);
		return () => io.disconnect();
	});

	$effect(() => {
		const pdf = reader.pdf;
		if (!seen || !pdf) return;
		let task: { cancel(): void; promise: Promise<void> } | undefined;
		let cancelled = false;
		pdf.getPage(num).then((page) => {
			if (cancelled) return;
			const vp = page.getViewport({ scale: 1 });
			const v = page.getViewport({ scale: (220 / vp.width) });
			canvas.width = v.width;
			canvas.height = v.height;
			task = page.render({ canvas, viewport: v });
			task.promise.catch(() => {});
		});
		return () => {
			cancelled = true;
			task?.cancel();
		};
	});

	$effect(() => {
		if (current) el.scrollIntoView({ block: 'nearest' });
	});
</script>

<button bind:this={el} class="group flex w-full flex-col items-center gap-1 py-1.5" onclick={() => reader.goTo(num)} aria-label="Go to page {num}" aria-current={current ? 'page' : undefined}>
	<div
		class="relative w-[110px] overflow-hidden rounded-sm bg-white shadow-sm ring-offset-2 ring-offset-background transition {current ? 'ring-primary ring-2' : 'group-hover:ring-border ring-1 ring-transparent'}"
		style:aspect-ratio="{size.w} / {size.h}"
	>
		<canvas bind:this={canvas} class="pdf-canvas size-full"></canvas>
		{#if marked}<span class="bg-primary absolute top-0 right-1.5 h-4 w-2.5 [clip-path:polygon(0_0,100%_0,100%_100%,50%_70%,0_100%)]"></span>{/if}
		{#if notes}<span class="absolute bottom-1 left-1 size-2 rounded-full bg-amber-400 ring-1 ring-white"></span>{/if}
	</div>
	<span class="text-xs tabular-nums {current ? 'text-foreground font-medium' : 'text-muted-foreground'}">{num}</span>
</button>
