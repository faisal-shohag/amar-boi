<script lang="ts">
	import { tick, untrack } from 'svelte';
	import PageView from './PageView.svelte';
	import { pinchZoom } from './gestures.js';
	import type { Reader } from './reader.svelte.js';

	let { reader }: { reader: Reader } = $props();

	let scroller: HTMLDivElement;
	let content: HTMLDivElement;
	let visible = $state(new Set<number>());

	/** continuous scroll; paged layouts live in BookView */
	const pages = $derived(Array.from({ length: reader.numPages }, (_, i) => i + 1));

	let programmatic = false;
	function scrollToPage(page: number, offsetFraction = 0) {
		const el = scroller.querySelector<HTMLElement>(`[data-page="${page}"]`);
		if (!el) return;
		programmatic = true;
		scroller.scrollTop = el.offsetTop - 16 + el.offsetHeight * offsetFraction;
		requestAnimationFrame(() => (programmatic = false));
	}

	$effect(() => {
		reader.navigator = (p) => scrollToPage(p);
		return () => (reader.navigator = null);
	});

	// restore position once the document is ready
	$effect(() => {
		if (!reader.numPages) return;
		untrack(() => tick().then(() => scrollToPage(reader.page)));
	});

	// keep the reading position stable when zoom / rotation changes
	let lastScale = 0;
	$effect(() => {
		const s = reader.scale;
		void reader.rotation;
		if (!lastScale) {
			lastScale = s;
			return;
		}
		lastScale = s;
		untrack(() => {
			const el = scroller.querySelector<HTMLElement>(`[data-page="${reader.page}"]`);
			const frac = el ? Math.max(0, (scroller.scrollTop - el.offsetTop + 16) / el.offsetHeight) : 0;
			tick().then(() => scrollToPage(reader.page, frac));
		});
	});

	function onScroll() {
		if (programmatic) return;
		const mid = scroller.scrollTop + scroller.clientHeight * 0.35;
		let lo = 0;
		let hi = pages.length - 1;
		const els = scroller.querySelectorAll<HTMLElement>('[data-page]');
		while (lo < hi) {
			const m = Math.ceil((lo + hi) / 2);
			if (els[m].offsetTop <= mid) lo = m;
			else hi = m - 1;
		}
		const p = pages[lo];
		if (p && p !== reader.page) reader.page = p;
	}

	function observe(el: HTMLElement, p: number) {
		const io = new IntersectionObserver(
			(entries) => {
				const next = new Set(visible);
				for (const e of entries) e.isIntersecting ? next.add(p) : next.delete(p);
				visible = next;
			},
			{ root: scroller, rootMargin: '150% 0px' }
		);
		io.observe(el);
		return { destroy: () => io.disconnect() };
	}

	// ctrl/⌘ + wheel (and trackpad pinch) zoom
	function wheel(e: WheelEvent) {
		if (!e.ctrlKey && !e.metaKey) return;
		e.preventDefault();
		reader.zoomBy(Math.exp(-e.deltaY * 0.0025));
	}

	$effect(() => {
		scroller.addEventListener('wheel', wheel, { passive: false });
		return () => scroller.removeEventListener('wheel', wheel);
	});

	// hand tool drag-to-pan
	let pan = $state<{ x: number; y: number; l: number; t: number } | null>(null);
	function down(e: PointerEvent) {
		if (reader.tool !== 'hand' || e.button !== 0) return;
		pan = { x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop };
		scroller.setPointerCapture(e.pointerId);
	}
	function move(e: PointerEvent) {
		if (!pan) return;
		scroller.scrollLeft = pan.l - (e.clientX - pan.x);
		scroller.scrollTop = pan.t - (e.clientY - pan.y);
	}
</script>

<div
	bind:this={scroller}
	bind:clientWidth={reader.containerW}
	bind:clientHeight={reader.containerH}
	class="reader-surface bg-muted/60 absolute inset-0 overflow-auto"
	class:cursor-grab={reader.tool === 'hand' && !pan}
	class:cursor-grabbing={!!pan}
	onscroll={onScroll}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={() => (pan = null)}
	role="presentation"
	use:pinchZoom={{ reader, target: () => content }}
>
	<div class="flex min-w-fit flex-col items-center gap-2 p-2 sm:gap-4 sm:px-6 sm:py-4" bind:this={content}>
		{#each pages as p (p)}
			<div use:observe={p}>
				<PageView {reader} num={p} active={visible.has(p)} />
			</div>
		{/each}
	</div>
</div>
