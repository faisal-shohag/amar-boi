<script lang="ts">
	import { untrack } from 'svelte';
	import { pdfjs, hasRealText } from './pdfjs.js';
	import type { Reader } from './reader.svelte.js';
	import AnnotationLayer from './AnnotationLayer.svelte';
	import OcrLayer from './OcrLayer.svelte';

	let { reader, num, active, fixedScale }: { reader: Reader; num: number; active: boolean; fixedScale?: number } = $props();

	const scale = $derived(fixedScale ?? reader.scale);
	const base = $derived(reader.sizes[num] ?? reader.baseSize);
	const disp = $derived(reader.displaySize(num));
	const hasText = $derived(!!reader.textPages[num]);

	let canvasHost: HTMLDivElement;
	let textDiv: HTMLDivElement;

	// free memory when the page scrolls far away
	$effect(() => {
		if (active) return;
		canvasHost.replaceChildren();
		textDiv.replaceChildren();
	});

	$effect(() => {
		const pdf = reader.pdf;
		if (!active || !pdf) return;
		const s = scale;
		const rotation = reader.rotation;
		let cancelled = false;
		let task: ReturnType<pdfjs.PDFPageProxy['render']> | undefined;
		let textLayer: pdfjs.TextLayer | undefined;

		// small debounce so ctrl+wheel zoom doesn't render every frame (old canvas just stretches meanwhile)
		const timer = setTimeout(async () => {
			try {
				const page = await pdf.getPage(num);
				if (cancelled) return;
				const vp1 = page.getViewport({ scale: 1 });
				untrack(() => {
					const known = reader.sizes[num];
					if (!known || Math.abs(known.w - vp1.width) > 0.5 || Math.abs(known.h - vp1.height) > 0.5)
						reader.sizes[num] = { w: vp1.width, h: vp1.height };
				});
				const vp = page.getViewport({ scale: s, rotation: (page.rotate + rotation) % 360 });
				let ratio = Math.min(window.devicePixelRatio || 1, 2);
				const maxPixels = 12_000_000;
				if (vp.width * vp.height * ratio * ratio > maxPixels) ratio = Math.sqrt(maxPixels / (vp.width * vp.height));
				const canvas = document.createElement('canvas');
				canvas.className = 'pdf-canvas absolute inset-0 size-full';
				canvas.width = Math.floor(vp.width * ratio);
				canvas.height = Math.floor(vp.height * ratio);
				task = page.render({ canvas, viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined });
				await task.promise;
				if (cancelled) return;
				canvasHost.replaceChildren(canvas);

				const content = await page.getTextContent();
				if (cancelled) return;
				const text = hasRealText(content.items);
				untrack(() => {
					if (reader.textPages[num] !== text) reader.textPages[num] = text;
				});
				textDiv.replaceChildren();
				if (text) {
					textLayer = new pdfjs.TextLayer({ textContentSource: content, container: textDiv, viewport: vp });
					await textLayer.render();
					markHits(untrack(() => reader.search.query));
				}
			} catch (e) {
				if ((e as Error)?.name !== 'RenderingCancelledException') console.error(`page ${num}`, e);
			}
		}, 40);

		return () => {
			cancelled = true;
			clearTimeout(timer);
			task?.cancel();
			textLayer?.cancel();
		};
	});

	function markHits(q: string) {
		const needle = q.trim().toLowerCase();
		for (const span of textDiv?.querySelectorAll('span') ?? [])
			span.classList.toggle('search-hit', !!needle && !!span.textContent?.toLowerCase().includes(needle));
	}

	$effect(() => markHits(reader.search.query));
</script>

<div
	class="pdf-page select-none"
	data-page={num}
	style:width="{disp.w * scale}px"
	style:height="{disp.h * scale}px"
	style:--scale-factor={scale}
>
	<div bind:this={canvasHost} class="absolute inset-0"></div>
	{#if !active}
		<div class="text-muted-foreground absolute inset-0 grid place-items-center text-sm">{num}</div>
	{/if}
	<div bind:this={textDiv} class="textLayer select-text" class:pointer-events-none={!hasText}></div>
	<!-- page-space overlay (rotation applied via CSS so stored coords stay rotation-free) -->
	<div
		class="absolute top-1/2 left-1/2"
		style:width="{base.w * scale}px"
		style:height="{base.h * scale}px"
		style:transform="translate(-50%, -50%) rotate({reader.rotation}deg)"
		style:pointer-events="none"
	>
		{#if !hasText && reader.ocr[num]?.words.length}
			<OcrLayer words={reader.ocr[num].words} {scale} query={reader.search.query} />
		{/if}
		<AnnotationLayer {reader} {num} w={base.w} h={base.h} {scale} />
	</div>
</div>
