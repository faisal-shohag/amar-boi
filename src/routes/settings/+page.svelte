<script lang="ts">
	import AppHeader from '#lib/components/AppHeader.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { settings, ACCENTS, type Accent } from '#lib/settings.svelte.js';
	import { setMode, userPrefersMode } from 'mode-watcher';
	import CheckIcon from '@lucide/svelte/icons/check';
	import Volume2Icon from '@lucide/svelte/icons/volume-2';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { playFlipSound } from '#lib/pdf/flip-sound.js';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { toast } from 'svelte-sonner';
	import { api } from '#lib/api.js';
	import { drive, refreshDrive } from '#lib/drive.svelte.js';
	import CloudIcon from '@lucide/svelte/icons/cloud';

	onMount(async () => {
		await refreshDrive();
		const r = page.url.searchParams.get('drive');
		if (r === 'connected') toast.success(`Google Drive connected${drive.email ? ` as ${drive.email}` : ''}`);
		else if (r === 'no_drive_scope')
			toast.error('Drive access was not granted', {
				description: 'Connect again and tick “See, edit, create and delete all of your Google Drive files” (or “Select all”).',
				duration: 15000
			});
		else if (r) toast.error(`Google Drive was not connected (${r})`);
		if (r) history.replaceState(history.state, '', '/settings');
	});

	async function disconnectDrive() {
		await api('POST', '/api/drive/disconnect');
		await refreshDrive();
		toast.success('Google Drive disconnected');
	}
	import type { PageTheme, ViewMode } from '#lib/types.js';

	const pageThemes: { id: PageTheme; label: string; bg: string; fg: string }[] = [
		{ id: 'normal', label: 'Paper', bg: '#ffffff', fg: '#111' },
		{ id: 'sepia', label: 'Sepia', bg: '#f1e7d0', fg: '#5b4636' },
		{ id: 'night', label: 'Night', bg: '#1f1f23', fg: '#ddd' }
	];
	const views: { id: ViewMode; label: string }[] = [
		{ id: 'single', label: 'Single page' },
		{ id: 'continuous', label: 'Continuous' },
		{ id: 'spread', label: 'Two-page' }
	];
</script>

<svelte:head><title>Settings — Shelf</title></svelte:head>
<AppHeader />

<main class="mx-auto grid max-w-3xl gap-6 px-4 py-8">
	<h1 class="text-2xl font-semibold tracking-tight">Settings</h1>

	<Card.Root>
		<Card.Header>
			<Card.Title>Appearance</Card.Title>
			<Card.Description>Theme and accent color for the whole app.</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-6">
			<div class="grid gap-2">
				<span class="text-sm font-medium">Theme</span>
				<ToggleGroup.Root type="single" variant="outline" value={userPrefersMode.current} onValueChange={(v) => v && setMode(v as 'light' | 'dark' | 'system')}>
					<ToggleGroup.Item value="light" class="px-4">Light</ToggleGroup.Item>
					<ToggleGroup.Item value="dark" class="px-4">Dark</ToggleGroup.Item>
					<ToggleGroup.Item value="system" class="px-4">System</ToggleGroup.Item>
				</ToggleGroup.Root>
			</div>
			<div class="grid gap-2">
				<span class="text-sm font-medium">Accent color</span>
				<div class="flex flex-wrap gap-3">
					{#each Object.entries(ACCENTS) as [name, hex] (name)}
						<button
							class="grid size-9 place-items-center rounded-full text-white ring-offset-2 ring-offset-background transition {settings.accent === name ? 'ring-2 ring-foreground' : 'hover:scale-110'}"
							style:background={hex}
							onclick={() => (settings.accent = name as Accent)}
							aria-label="{name} accent"
							aria-pressed={settings.accent === name}
						>
							{#if settings.accent === name}<CheckIcon class="size-4" />{/if}
						</button>
					{/each}
				</div>
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Reading</Card.Title>
			<Card.Description>Defaults for documents you haven't opened yet. Each document remembers its own layout and zoom.</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-6">
			<div class="grid gap-2">
				<span class="text-sm font-medium">Page color</span>
				<div class="flex gap-3">
					{#each pageThemes as t (t.id)}
						<button
							class="flex h-16 w-24 flex-col items-center justify-center rounded-lg border text-sm ring-offset-2 ring-offset-background {settings.pageTheme === t.id ? 'ring-primary ring-2' : ''}"
							style:background={t.bg}
							style:color={t.fg}
							onclick={() => (settings.pageTheme = t.id)}
						>
							<span class="font-serif text-lg leading-none">Aa</span>{t.label}
						</button>
					{/each}
				</div>
			</div>
			<div class="grid gap-2">
				<span class="text-sm font-medium">Default layout</span>
				<ToggleGroup.Root type="single" variant="outline" value={settings.viewMode} onValueChange={(v) => v && (settings.viewMode = v as ViewMode)}>
					{#each views as v (v.id)}<ToggleGroup.Item value={v.id} class="px-3">{v.label}</ToggleGroup.Item>{/each}
				</ToggleGroup.Root>
			</div>
			<div class="flex items-center justify-between gap-4">
				<div class="grid gap-0.5">
					<Label for="flip-sound">Page-turn sound</Label>
					<span class="text-muted-foreground text-xs">Soft paper sound when turning pages in single and two-page views.</span>
				</div>
				<div class="flex items-center gap-2">
					<Button variant="ghost" size="icon-sm" onclick={() => playFlipSound()} aria-label="Preview sound"><Volume2Icon /></Button>
					<Switch id="flip-sound" bind:checked={settings.flipSound} />
				</div>
			</div>
			<div class="grid gap-2">
				<span class="text-sm font-medium">Default zoom</span>
				<ToggleGroup.Root type="single" variant="outline" value={settings.zoom} onValueChange={(v) => v && (settings.zoom = v)}>
					<ToggleGroup.Item value="auto" class="px-3">Automatic</ToggleGroup.Item>
					<ToggleGroup.Item value="width" class="px-3">Fit width</ToggleGroup.Item>
					<ToggleGroup.Item value="page" class="px-3">Fit page</ToggleGroup.Item>
					<ToggleGroup.Item value="1" class="px-3">100%</ToggleGroup.Item>
				</ToggleGroup.Root>
			</div>
		</Card.Content>
	</Card.Root>
	<Card.Root>
		<Card.Header>
			<Card.Title class="flex items-center gap-2"><CloudIcon class="size-5" />Google Drive</Card.Title>
			<Card.Description>Save PDFs into your Drive (folder “Shelf”) and replace them after organizing pages. Private Drive files open without public sharing.</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-wrap items-center justify-between gap-3">
			{#if !drive.loaded}
				<span class="text-muted-foreground text-sm">Checking…</span>
			{:else if !drive.configured}
				<p class="text-muted-foreground text-sm">
					Not set up. Add <code class="bg-muted rounded px-1">GOOGLE_CLIENT_ID</code>, <code class="bg-muted rounded px-1">GOOGLE_CLIENT_SECRET</code> and
					<code class="bg-muted rounded px-1">TOKEN_SECRET</code> to the server environment, then restart.
				</p>
			{:else if drive.connected}
				<span class="text-sm">Connected as <span class="font-medium">{drive.email}</span></span>
				<Button variant="outline" size="sm" onclick={disconnectDrive}>Disconnect</Button>
			{:else}
				<span class="text-sm {drive.needsReconnect ? 'text-destructive' : 'text-muted-foreground'}">
					{drive.needsReconnect ? 'Login expired — reconnect to keep using Drive.' : 'Not connected.'}
				</span>
				<Button size="sm" href="/api/drive/connect" data-sveltekit-reload>{drive.needsReconnect ? 'Reconnect' : 'Connect Google Drive'}</Button>
			{/if}
		</Card.Content>
	</Card.Root>
</main>
