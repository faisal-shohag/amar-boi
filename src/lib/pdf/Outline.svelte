<script lang="ts" module>
	export interface OutlineNode {
		title: string;
		dest: string | unknown[] | null;
		items: OutlineNode[];
	}
</script>

<script lang="ts">
	import Outline from './Outline.svelte';
	import ChevronIcon from '@lucide/svelte/icons/chevron-right';
	import type { Reader } from './reader.svelte.js';

	let { reader, items, depth = 0 }: { reader: Reader; items: OutlineNode[]; depth?: number } = $props();
	let open = $state<Record<number, boolean>>({});

	async function go(node: OutlineNode) {
		const pdf = reader.pdf;
		if (!pdf || !node.dest) return;
		try {
			const dest = typeof node.dest === 'string' ? await pdf.getDestination(node.dest) : node.dest;
			const ref = dest?.[0];
			const index = typeof ref === 'number' ? ref : ref ? await pdf.getPageIndex(ref as never) : null;
			if (index !== null) reader.goTo(index + 1);
		} catch (e) {
			console.warn('bad outline destination', e);
		}
	}
</script>

<ul class="grid gap-px">
	{#each items as node, i (i)}
		<li>
			<div class="flex items-center" style:padding-left="{depth * 12}px">
				{#if node.items.length}
					<button class="text-muted-foreground hover:text-foreground p-1" onclick={() => (open[i] = !open[i])} aria-label="Toggle section">
						<ChevronIcon class="size-3.5 transition-transform {open[i] ? 'rotate-90' : ''}" />
					</button>
				{:else}
					<span class="w-5.5"></span>
				{/if}
				<button class="hover:bg-muted flex-1 truncate rounded px-1.5 py-1 text-left text-sm" title={node.title} onclick={() => go(node)}>
					{node.title}
				</button>
			</div>
			{#if open[i] && node.items.length}
				<Outline {reader} items={node.items} depth={depth + 1} />
			{/if}
		</li>
	{/each}
</ul>
