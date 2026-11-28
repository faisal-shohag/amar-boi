<script lang="ts">
	import PageView from './PageView.svelte';
	import type { Reader } from './reader.svelte.js';

	let { reader, num, scale }: { reader: Reader; num: number; scale: number } = $props();
	const active = $derived(Math.abs(num - reader.page) <= 3);
</script>

<div class="grid size-full place-items-center bg-white">
	<PageView {reader} {num} {active} fixedScale={scale} />
</div>
