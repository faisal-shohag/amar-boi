<script lang="ts">
	import type { OcrWord } from '#lib/types.js';

	let { words, scale, query }: { words: OcrWord[]; scale: number; query: string } = $props();

	let ctx: CanvasRenderingContext2D | null = null;
	/** horizontal stretch so the invisible text spans exactly cover each word */
	function stretch(text: string, fontPx: number, targetPx: number) {
		ctx ??= document.createElement('canvas').getContext('2d');
		if (!ctx) return 1;
		ctx.font = `${fontPx}px Kalpurush, sans-serif`;
		const w = ctx.measureText(text).width;
		return w > 0 ? targetPx / w : 1;
	}

	const needle = $derived(query.trim().toLowerCase());
</script>

<div class="ocrLayer select-text" style:pointer-events="auto">
	{#each words as [x0, y0, x1, y1, text], i (i)}
		{@const fs = (y1 - y0) * scale}
		<span
			class:search-hit={needle && text.toLowerCase().includes(needle)}
			style:left="{x0 * scale}px"
			style:top="{y0 * scale}px"
			style:font-size="{fs}px"
			style:transform="scaleX({stretch(text, fs, (x1 - x0) * scale)})">{text}{' '}</span
		>
	{/each}
</div>
