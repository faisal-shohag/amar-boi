<script lang="ts">
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import { STATUS_LABEL, ago, duration } from '#lib/format.js';
	import type { Collection, Doc, Status } from '#lib/types.js';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import StarIcon from '@lucide/svelte/icons/star';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import ScanIcon from '@lucide/svelte/icons/scan-text';
	import CloudIcon from '@lucide/svelte/icons/cloud';
	import { goto } from '$app/navigation';
	import { drive, saveToDrive } from '#lib/drive.svelte.js';

	let {
		doc,
		collection,
		seconds = 0,
		layout = 'grid',
		onedit,
		ondelete,
		onupdate,
		onreplace,
		ontag
	}: {
		doc: Doc;
		collection?: Collection;
		seconds?: number;
		layout?: 'grid' | 'list';
		onedit: () => void;
		ondelete: () => void;
		onupdate: (patch: Partial<Doc>) => void;
		onreplace: (d: Doc) => void;
		ontag: (t: string) => void;
	} = $props();

	const pct = $derived(Math.round(doc.percent));
</script>

{#snippet menu()}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon-sm" aria-label="Document actions"><EllipsisIcon /></Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end">
			<DropdownMenu.Item onclick={onedit}>Edit details</DropdownMenu.Item>
			<DropdownMenu.Item onclick={() => onupdate({ favorite: !doc.favorite })}>
				{doc.favorite ? 'Remove from favorites' : 'Add to favorites'}
			</DropdownMenu.Item>
			<DropdownMenu.Sub>
				<DropdownMenu.SubTrigger>Mark as</DropdownMenu.SubTrigger>
				<DropdownMenu.SubContent>
					{#each Object.entries(STATUS_LABEL) as [s, l] (s)}
						<DropdownMenu.Item onclick={() => onupdate({ status: s as Status })}>{l}</DropdownMenu.Item>
					{/each}
				</DropdownMenu.SubContent>
			</DropdownMenu.Sub>
			<DropdownMenu.Item onclick={() => goto(`/organize/${doc.id}`)}>Organize pages</DropdownMenu.Item>
			{#if drive.connected && !doc.drive_file_id}
				<DropdownMenu.Item onclick={async () => { const d = await saveToDrive(doc); if (d) onreplace(d); }}>Save to Google Drive</DropdownMenu.Item>
			{/if}
			<DropdownMenu.Item onclick={() => window.open(`/api/pdf/${doc.id}?download`, '_blank')}>Download</DropdownMenu.Item>
			<DropdownMenu.Separator />
			<DropdownMenu.Item variant="destructive" onclick={ondelete}>Delete</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/snippet}

{#snippet cover(cls: string)}
	<div class="bg-muted relative overflow-hidden {cls}">
		{#if doc.thumbnail}
			<img src={doc.thumbnail} alt="" class="size-full object-cover object-top" loading="lazy" />
		{:else}
			<div class="text-muted-foreground grid size-full place-items-center"><FileTextIcon class="size-10 opacity-40" /></div>
		{/if}
	</div>
{/snippet}

{#if layout === 'grid'}
	<div class="group bg-card relative flex flex-col overflow-hidden rounded-xl border transition-shadow hover:shadow-lg">
		<a href="/read/{doc.id}" class="block" aria-label="Open {doc.title}">
			{@render cover('aspect-[3/4] w-full')}
		</a>
		{#if doc.favorite}
			<StarIcon class="absolute top-2 left-2 size-5 fill-amber-400 text-amber-400 drop-shadow" />
		{/if}
		{#if doc.has_text === 0}
			<Badge variant="secondary" class="absolute top-2 right-2 gap-1"><ScanIcon class="size-3" />Scanned</Badge>
		{/if}
		{#if pct > 0}
			<Progress value={pct} class="h-1 rounded-none" />
		{/if}
		<div class="flex flex-1 flex-col gap-1.5 p-3">
			<div class="flex items-start gap-1">
				<a href="/read/{doc.id}" class="line-clamp-2 flex-1 text-sm leading-snug font-medium hover:underline">{doc.title}</a>
				{@render menu()}
			</div>
			<div class="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
				{#if collection}
					<span class="flex items-center gap-1"><span class="size-2 rounded-full" style:background={collection.color}></span>{collection.name}</span>
				{/if}
				<span>{STATUS_LABEL[doc.status]}{pct ? ` · ${pct}%` : ''}</span>
				{#if doc.drive_file_id}<span class="flex items-center gap-0.5" title="Stored on Google Drive"><CloudIcon class="size-3" />Drive</span>{/if}
				{#if seconds > 60}<span>· {duration(seconds)}</span>{/if}
			</div>
			{#if doc.tags.length}
				<div class="mt-auto flex flex-wrap gap-1 pt-1">
					{#each doc.tags as t (t)}
						<button onclick={() => ontag(t)}><Badge variant="outline" class="text-[10px]">#{t}</Badge></button>
					{/each}
				</div>
			{/if}
		</div>
	</div>
{:else}
	<div class="bg-card hover:bg-muted/40 flex items-center gap-4 rounded-lg border p-2 pr-3 transition-colors">
		<a href="/read/{doc.id}" class="shrink-0">{@render cover('h-16 w-12 rounded')}</a>
		<div class="min-w-0 flex-1">
			<a href="/read/{doc.id}" class="flex items-center gap-1.5 truncate font-medium hover:underline">
				{#if doc.favorite}<StarIcon class="size-4 shrink-0 fill-amber-400 text-amber-400" />{/if}
				<span class="truncate">{doc.title}</span>
			</a>
			<div class="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
				{#if collection}<span class="flex items-center gap-1"><span class="size-2 rounded-full" style:background={collection.color}></span>{collection.name}</span>{/if}
				<span>{STATUS_LABEL[doc.status]}</span>
				{#if doc.drive_file_id}<span class="flex items-center gap-0.5"><CloudIcon class="size-3" />Drive</span>{/if}
				{#if doc.page_count}<span>· p. {doc.page} / {doc.page_count}</span>{/if}
				<span>· opened {ago(doc.last_opened_at)}</span>
				{#each doc.tags as t (t)}<button class="hover:text-foreground" onclick={() => ontag(t)}>#{t}</button>{/each}
			</div>
		</div>
		<div class="hidden w-32 items-center gap-2 sm:flex">
			<Progress value={pct} class="h-1.5" /><span class="text-muted-foreground w-9 text-right text-xs tabular-nums">{pct}%</span>
		</div>
		{@render menu()}
	</div>
{/if}
