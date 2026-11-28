<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import { toggleMode } from 'mode-watcher';
	import SunIcon from '@lucide/svelte/icons/sun';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import LibraryIcon from '@lucide/svelte/icons/library-big';
	import ChartIcon from '@lucide/svelte/icons/chart-column';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import type { Snippet } from 'svelte';

	let { children }: { children?: Snippet } = $props();

	const links = [
		{ href: '/', label: 'Library', icon: LibraryIcon },
		{ href: '/stats', label: 'Stats', icon: ChartIcon },
		{ href: '/settings', label: 'Settings', icon: SettingsIcon }
	];
</script>

<header class="bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
	<div class="mx-auto flex h-14 max-w-screen-2xl items-center gap-3 px-4">
		<a href="/" class="flex items-center gap-2 font-semibold tracking-tight">
			<span class="bg-primary text-primary-foreground grid size-7 place-items-center rounded-md text-sm">S</span>
			<span class="hidden sm:inline">Shelf</span>
		</a>
		<nav class="ml-2 flex items-center gap-1">
			{#each links as l (l.href)}
				{@const active = page.url.pathname === l.href}
				<Button href={l.href} variant={active ? 'secondary' : 'ghost'} size="sm" aria-current={active ? 'page' : undefined}>
					<l.icon />
					<span class="hidden md:inline">{l.label}</span>
				</Button>
			{/each}
		</nav>
		<div class="ml-auto flex items-center gap-2">
			{@render children?.()}
			<Button variant="ghost" size="icon" onclick={toggleMode} aria-label="Toggle dark mode">
				<SunIcon class="scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
				<MoonIcon class="absolute scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
			</Button>
		</div>
	</div>
</header>
