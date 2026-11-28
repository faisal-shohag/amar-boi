<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { ModeWatcher } from 'mode-watcher';
	import { Toaster } from '#lib/components/ui/sonner/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import '#lib/settings.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Shelf — PDF Reader</title>
</svelte:head>

<ModeWatcher />
<Toaster richColors position="bottom-right" />
<Tooltip.Provider delayDuration={300}>
	{@render children()}
</Tooltip.Provider>
