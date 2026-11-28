<script lang="ts">
	import { clientToSvg, strokePath, type Rect } from './geometry.js';
	import { TEXT_TOOLS, type Reader } from './reader.svelte.js';
	import { settings } from '#lib/settings.svelte.js';

	let { reader, num, w, h, scale }: { reader: Reader; num: number; w: number; h: number; scale: number } = $props();

	let svg: SVGSVGElement;
	let draft = $state<{ points: [number, number][] } | { rect: Rect; origin: [number, number] } | null>(null);
	let erasing = false;

	const items = $derived(reader.annotations.filter((a) => a.page === num));
	const tool = $derived(reader.tool);
	const textTool = $derived(TEXT_TOOLS.includes(tool));
	/** text tools fall back to box-highlighting on pages without text (scans) */
	const boxHighlight = $derived(textTool && !reader.pageHasText(num));
	const drawing = $derived(['pen', 'marker', 'rect', 'note', 'eraser'].includes(tool) || boxHighlight);
	const clickable = $derived(tool === 'select' || tool === 'eraser');
	const noteSize = $derived(22 / scale);
	const penSize = $derived(settings.penWidth);

	function pt(e: PointerEvent) {
		return clientToSvg(svg, e.clientX, e.clientY).map((n) => Math.round(n * 100) / 100) as [number, number];
	}

	function eraseAt(e: PointerEvent) {
		const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGElement>('[data-aid]');
		if (el?.dataset.aid) reader.deleteAnnotation(el.dataset.aid);
	}

	function down(e: PointerEvent) {
		if (!drawing || e.button !== 0) return;
		e.preventDefault();
		svg.setPointerCapture(e.pointerId);
		const p = pt(e);
		if (tool === 'eraser') {
			erasing = true;
			// pointer capture retargets events; release so elementFromPoint sees shapes
			svg.releasePointerCapture(e.pointerId);
			eraseAt(e);
		} else if (tool === 'note') {
			reader.addAnnotation({ page: num, type: 'note', color: settings.color, width: 1, data: { x: p[0], y: p[1] }, text: '' }).then((a) => (reader.selectedId = a.id));
		} else if (tool === 'rect' || boxHighlight) draft = { rect: [p[0], p[1], 0, 0], origin: p };
		else draft = { points: [p] };
	}

	function move(e: PointerEvent) {
		if (erasing) return eraseAt(e);
		if (!draft) return;
		const p = pt(e);
		if ('points' in draft) draft.points.push(p);
		else {
			const [ox, oy] = draft.origin;
			draft.rect = [Math.min(ox, p[0]), Math.min(oy, p[1]), Math.abs(p[0] - ox), Math.abs(p[1] - oy)];
		}
	}

	function up() {
		erasing = false;
		const d = draft;
		draft = null;
		if (!d) return;
		const color = settings.color;
		if ('points' in d) {
			if (d.points.length < 2) return;
			const marker = tool === 'marker';
			reader.addAnnotation({ page: num, type: marker ? 'marker' : 'pen', color, width: marker ? penSize * 6 : penSize, data: { points: d.points }, text: '' });
		} else if (d.rect[2] > 3 && d.rect[3] > 3) {
			const type = tool === 'rect' ? 'rect' : (tool as 'highlight' | 'underline' | 'strike');
			reader.addAnnotation({ page: num, type, color, width: penSize, data: { rects: [d.rect] }, text: '' });
		}
	}

	function select(e: MouseEvent, id: string) {
		if (tool !== 'select') return;
		e.stopPropagation();
		reader.selectedId = id;
	}

	// keep page-flip (paged views) from turning the page while drawing
	function stop(e: Event) {
		if (drawing) e.stopPropagation();
	}
</script>

<svg
	bind:this={svg}
	viewBox="0 0 {w} {h}"
	class="absolute inset-0 size-full overflow-visible"
	style:pointer-events={drawing ? 'auto' : 'none'}
	style:touch-action={drawing ? 'none' : 'auto'}
	style:cursor={tool === 'eraser' ? 'cell' : drawing ? 'crosshair' : 'default'}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	onmousedown={stop}
	ontouchstart={stop}
	role="presentation"
>
	{#each items as a (a.id)}
		{@const sel = reader.selectedId === a.id}
		<g
			data-aid={a.id}
			style:pointer-events={clickable ? 'visiblePainted' : 'none'}
			style:cursor={tool === 'select' ? 'pointer' : undefined}
			onclick={(e) => select(e, a.id)}
			role="presentation"
			class:sel
		>
			{#if a.type === 'highlight'}
				{#each a.data.rects ?? [] as [x, y, rw, rh], i (i)}
					<rect x={x} y={y} width={rw} height={rh} rx={rh * 0.12} fill={a.color} opacity="0.38" style="mix-blend-mode: multiply" />
				{/each}
			{:else if a.type === 'underline' || a.type === 'strike'}
				{#each a.data.rects ?? [] as [x, y, rw, rh], i (i)}
					{@const ly = a.type === 'underline' ? y + rh * 0.95 : y + rh * 0.55}
					<rect x={x} y={y} width={rw} height={rh} fill="transparent" />
					<line x1={x} x2={x + rw} y1={ly} y2={ly} stroke={a.color} stroke-width={Math.max(1, rh * 0.09)} stroke-linecap="round" />
				{/each}
			{:else if a.type === 'pen' || a.type === 'marker'}
				<path
					d={strokePath(a.data.points ?? [], a.width, a.type === 'marker')}
					fill={a.color}
					opacity={a.type === 'marker' ? 0.4 : 1}
					style={a.type === 'marker' ? 'mix-blend-mode: multiply' : ''}
				/>
			{:else if a.type === 'rect'}
				{#each a.data.rects ?? [] as [x, y, rw, rh], i (i)}
					<rect x={x} y={y} width={rw} height={rh} fill="none" stroke={a.color} stroke-width={a.width} rx="2" />
				{/each}
			{:else if a.type === 'note'}
				<g transform="translate({a.data.x} {a.data.y}) scale({noteSize / 24})">
					<path d="M2 2h20v14l-6 6H2z" fill={a.color} stroke="rgb(0 0 0 / .35)" stroke-width="1.2" />
					<path d="M16 22v-6h6" fill="rgb(0 0 0 / .15)" />
					{#if a.text}<path d="M6 8h12M6 12h8" stroke="rgb(0 0 0 / .55)" stroke-width="1.6" stroke-linecap="round" />{/if}
				</g>
			{/if}
		</g>
	{/each}

	{#if draft}
		{#if 'points' in draft}
			<path
				d={strokePath(draft.points, tool === 'marker' ? penSize * 6 : penSize, tool === 'marker')}
				fill={settings.color}
				opacity={tool === 'marker' ? 0.4 : 1}
			/>
		{:else}
			{@const [x, y, rw, rh] = draft.rect}
			<rect
				{x} {y} width={rw} height={rh}
				fill={tool === 'rect' ? 'none' : settings.color}
				opacity={tool === 'rect' ? 1 : 0.38}
				stroke={tool === 'rect' ? settings.color : 'none'}
				stroke-width={penSize}
			/>
		{/if}
	{/if}
</svg>

<style>
	.sel {
		filter: drop-shadow(0 0 2px var(--primary)) drop-shadow(0 0 1px var(--primary));
	}
</style>
