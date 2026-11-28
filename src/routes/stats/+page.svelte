<script lang="ts">
	import AppHeader from '#lib/components/AppHeader.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { duration } from '#lib/format.js';
	import { dayKey, perDay, streak } from '#lib/stats.js';
	import FlameIcon from '@lucide/svelte/icons/flame';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import BookCheckIcon from '@lucide/svelte/icons/book-check';
	import FileStackIcon from '@lucide/svelte/icons/file-stack';

	let { data } = $props();

	const days = $derived(perDay(data.sessions));
	const last30 = $derived(
		Array.from({ length: 30 }, (_, i) => {
			const d = new Date();
			d.setDate(d.getDate() - (29 - i));
			const k = dayKey(d.getTime());
			return { key: k, label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), seconds: days.get(k) ?? 0 };
		})
	);
	const max = $derived(Math.max(60, ...last30.map((d) => d.seconds)));
	const total30 = $derived(last30.reduce((s, d) => s + d.seconds, 0));
	const pages30 = $derived(
		data.sessions.filter((s) => s.started_at >= Date.now() - 30 * 86400_000).reduce((s, x) => s + x.pages_read, 0)
	);
	const today = $derived(days.get(dayKey(Date.now())) ?? 0);
	const currentStreak = $derived(streak(days));

	const tiles = $derived([
		{ label: 'Today', value: duration(today), icon: ClockIcon },
		{ label: 'Day streak', value: String(currentStreak), icon: FlameIcon },
		{ label: 'Last 30 days', value: duration(total30), sub: `${pages30} pages`, icon: FileStackIcon },
		{ label: 'Finished', value: `${data.counts?.finished ?? 0} / ${data.counts?.total ?? 0}`, sub: `${data.counts?.reading ?? 0} in progress`, icon: BookCheckIcon }
	]);
</script>

<svelte:head><title>Stats — Shelf</title></svelte:head>
<AppHeader />

<main class="mx-auto grid max-w-5xl gap-6 px-4 py-8">
	<h1 class="text-2xl font-semibold tracking-tight">Reading stats</h1>

	<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
		{#each tiles as t (t.label)}
			<Card.Root class="gap-1 py-4">
				<Card.Header class="px-4">
					<Card.Description class="flex items-center gap-1.5"><t.icon class="size-4" />{t.label}</Card.Description>
				</Card.Header>
				<Card.Content class="px-4">
					<div class="text-2xl font-semibold tabular-nums">{t.value}</div>
					{#if t.sub}<div class="text-muted-foreground text-xs">{t.sub}</div>{/if}
				</Card.Content>
			</Card.Root>
		{/each}
	</div>

	<Card.Root>
		<Card.Header>
			<Card.Title>Reading time, last 30 days</Card.Title>
			<Card.Description>Active reading only — idle time and hidden tabs are not counted.</Card.Description>
		</Card.Header>
		<Card.Content>
			<div class="flex h-44 items-end gap-[3px]" role="img" aria-label="Daily reading time bar chart">
				{#each last30 as d (d.key)}
					<div class="group relative flex h-full flex-1 items-end">
						<div
							class="w-full rounded-t-sm transition-colors {d.seconds ? 'bg-primary/80 group-hover:bg-primary' : 'bg-muted'}"
							style:height="{d.seconds ? Math.max(4, (d.seconds / max) * 100) : 2}%"
						></div>
						<div class="bg-popover pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow group-hover:block">
							{d.label}: {duration(d.seconds)}
						</div>
					</div>
				{/each}
			</div>
			<div class="text-muted-foreground mt-2 flex justify-between text-xs">
				<span>{last30[0].label}</span><span>Today</span>
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header><Card.Title>Most read</Card.Title></Card.Header>
		<Card.Content class="grid gap-2">
			{#each data.perDoc as d (d.id)}
				<a href="/read/{d.id}" class="hover:bg-muted flex items-center gap-3 rounded-md p-1.5">
					<div class="bg-muted h-10 w-8 shrink-0 overflow-hidden rounded-sm">
						{#if d.thumbnail}<img src={d.thumbnail} alt="" class="size-full object-cover" />{/if}
					</div>
					<span class="flex-1 truncate text-sm">{d.title}</span>
					<span class="text-muted-foreground text-sm tabular-nums">{duration(Number(d.seconds))}</span>
				</a>
			{:else}
				<p class="text-muted-foreground text-sm">Open a document and start reading — your time shows up here.</p>
			{/each}
		</Card.Content>
	</Card.Root>
</main>
