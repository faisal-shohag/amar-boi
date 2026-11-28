<script lang="ts">
	import AppHeader from '#lib/components/AppHeader.svelte';
	import DocCard from '#lib/components/DocCard.svelte';
	import DocDialog from '#lib/components/DocDialog.svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import { api } from '#lib/api.js';
	import { settings } from '#lib/settings.svelte.js';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { refreshDrive } from '#lib/drive.svelte.js';
	import type { Collection, Doc } from '#lib/types.js';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SearchIcon from '@lucide/svelte/icons/search';
	import GridIcon from '@lucide/svelte/icons/layout-grid';
	import ListIcon from '@lucide/svelte/icons/list';
	import BookOpenIcon from '@lucide/svelte/icons/book-open';
	import LibraryIcon from '@lucide/svelte/icons/library';
	import StarIcon from '@lucide/svelte/icons/star';
	import CheckIcon from '@lucide/svelte/icons/circle-check';
	import ClockIcon from '@lucide/svelte/icons/clock';
	import XIcon from '@lucide/svelte/icons/x';
	import TrashIcon from '@lucide/svelte/icons/trash-2';
	import PencilIcon from '@lucide/svelte/icons/pencil';

	let { data } = $props();
	onMount(refreshDrive);

	// local, mutable copies of server data
	let docs = $state<Doc[]>([]);
	let collections = $state<Collection[]>([]);
	$effect.pre(() => {
		docs = data.docs;
		collections = data.collections;
	});

	let section = $state<string>('all');
	let query = $state('');
	let tag = $state<string | null>(null);
	let sort = $state<'recent' | 'title' | 'progress' | 'added'>('recent');

	let docDialog = $state(false);
	let editing = $state<Doc | null>(null);
	let deleting = $state<Doc | null>(null);
	let colDialog = $state(false);
	let colEditing = $state<Collection | null>(null);
	let colName = $state('');
	let colColor = $state('#6366f1');
	const COL_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#64748b'];

	const SORTS = { recent: 'Recently opened', added: 'Recently added', title: 'Title', progress: 'Progress' };

	const sections = $derived([
		{ id: 'all', label: 'All documents', icon: LibraryIcon, count: docs.length },
		{ id: 'reading', label: 'Reading', icon: BookOpenIcon, count: docs.filter((d) => d.status === 'reading').length },
		{ id: 'to-read', label: 'To read', icon: ClockIcon, count: docs.filter((d) => d.status === 'to-read').length },
		{ id: 'finished', label: 'Finished', icon: CheckIcon, count: docs.filter((d) => d.status === 'finished').length },
		{ id: 'favorites', label: 'Favorites', icon: StarIcon, count: docs.filter((d) => d.favorite).length }
	]);

	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		const list = docs.filter((d) => {
			if (section === 'favorites' && !d.favorite) return false;
			if (['reading', 'to-read', 'finished'].includes(section) && d.status !== section) return false;
			if (section.startsWith('col:') && d.collection_id !== section.slice(4)) return false;
			if (tag && !d.tags.includes(tag)) return false;
			return !q || d.title.toLowerCase().includes(q) || d.tags.some((t) => t.toLowerCase().includes(q));
		});
		const key: Record<typeof sort, (d: Doc) => number | string> = {
			recent: (d) => -(d.last_opened_at ?? d.created_at),
			added: (d) => -d.created_at,
			title: (d) => d.title.toLowerCase(),
			progress: (d) => -d.percent
		};
		return list.toSorted((a, b) => (key[sort](a) < key[sort](b) ? -1 : key[sort](a) > key[sort](b) ? 1 : 0));
	});

	const continueReading = $derived(
		docs.filter((d) => d.status === 'reading' && d.last_opened_at).toSorted((a, b) => b.last_opened_at! - a.last_opened_at!).slice(0, 4)
	);
	const allTags = $derived([...new Set(docs.flatMap((d) => d.tags))].sort());
	const heading = $derived(
		section.startsWith('col:') ? collections.find((c) => `col:${c.id}` === section)?.name : sections.find((s) => s.id === section)?.label
	);

	function saved(d: Doc) {
		const i = docs.findIndex((x) => x.id === d.id);
		if (i >= 0) docs[i] = d;
		else {
			docs.unshift(d);
			toast.success('Added to library', { action: { label: 'Open', onClick: () => goto(`/read/${d.id}`) } });
		}
	}

	async function update(d: Doc, patch: Partial<Doc>) {
		saved(await api<Doc>('PATCH', `/api/documents/${d.id}`, patch));
	}

	async function remove() {
		const d = deleting!;
		deleting = null;
		await api('DELETE', `/api/documents/${d.id}`);
		docs = docs.filter((x) => x.id !== d.id);
		toast.success(`Deleted “${d.title}”`);
	}

	function openCollection(c: Collection | null) {
		colEditing = c;
		colName = c?.name ?? '';
		colColor = c?.color ?? COL_COLORS[collections.length % COL_COLORS.length];
		colDialog = true;
	}

	async function saveCollection(e: SubmitEvent) {
		e.preventDefault();
		if (colEditing) {
			await api('PATCH', `/api/collections/${colEditing.id}`, { name: colName, color: colColor });
			Object.assign(colEditing, { name: colName.trim(), color: colColor });
			collections = [...collections];
		} else {
			const c = await api<Collection>('POST', '/api/collections', { name: colName, color: colColor });
			collections = [...collections, c].sort((a, b) => a.name.localeCompare(b.name));
			section = `col:${c.id}`;
		}
		colDialog = false;
	}

	async function deleteCollection(c: Collection) {
		await api('DELETE', `/api/collections/${c.id}`);
		collections = collections.filter((x) => x.id !== c.id);
		docs = docs.map((d) => (d.collection_id === c.id ? { ...d, collection_id: null } : d));
		if (section === `col:${c.id}`) section = 'all';
		colDialog = false;
	}
</script>

<AppHeader>
	<Button size="sm" onclick={() => ((editing = null), (docDialog = true))}><PlusIcon />Add PDF</Button>
</AppHeader>

<div class="mx-auto flex max-w-screen-2xl gap-6 px-4 py-6">
	<aside class="hidden w-56 shrink-0 md:block">
		<nav class="sticky top-20 grid gap-0.5 text-sm">
			{#each sections as s (s.id)}
				<button
					class="hover:bg-muted flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left {section === s.id ? 'bg-muted font-medium' : 'text-muted-foreground'}"
					onclick={() => (section = s.id)}
				>
					<s.icon class="size-4" /><span class="flex-1">{s.label}</span><span class="text-xs tabular-nums">{s.count}</span>
				</button>
			{/each}
			<div class="text-muted-foreground mt-5 mb-1 flex items-center justify-between px-2.5 text-xs font-medium tracking-wide uppercase">
				Collections
				<Button variant="ghost" size="icon-xs" onclick={() => openCollection(null)} aria-label="New collection"><PlusIcon /></Button>
			</div>
			{#each collections as c (c.id)}
				<div class="group flex items-center">
					<button
						class="hover:bg-muted flex flex-1 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left {section === `col:${c.id}` ? 'bg-muted font-medium' : 'text-muted-foreground'}"
						onclick={() => (section = `col:${c.id}`)}
					>
						<span class="size-2.5 rounded-full" style:background={c.color}></span>
						<span class="flex-1 truncate">{c.name}</span>
						<span class="text-xs tabular-nums">{docs.filter((d) => d.collection_id === c.id).length}</span>
					</button>
					<Button variant="ghost" size="icon-xs" class="opacity-0 group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100" onclick={() => openCollection(c)} aria-label="Edit {c.name}"><PencilIcon /></Button>
				</div>
			{:else}
				<p class="text-muted-foreground px-2.5 text-xs">Group documents into collections.</p>
			{/each}
			{#if allTags.length}
				<div class="text-muted-foreground mt-5 mb-1 px-2.5 text-xs font-medium tracking-wide uppercase">Tags</div>
				<div class="flex flex-wrap gap-1 px-2">
					{#each allTags as t (t)}
						<button onclick={() => (tag = tag === t ? null : t)}>
							<Badge variant={tag === t ? 'default' : 'outline'}>#{t}</Badge>
						</button>
					{/each}
				</div>
			{/if}
		</nav>
	</aside>

	<main class="min-w-0 flex-1">
		{#if continueReading.length && section === 'all' && !query && !tag}
			<section class="mb-8">
				<h2 class="mb-3 text-lg font-semibold tracking-tight">Continue reading</h2>
				<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
					{#each continueReading as d (d.id)}
						<a href="/read/{d.id}" class="bg-card hover:bg-muted/50 flex gap-3 rounded-xl border p-3 transition-colors">
							<div class="bg-muted h-20 w-14 shrink-0 overflow-hidden rounded">
								{#if d.thumbnail}<img src={d.thumbnail} alt="" class="size-full object-cover object-top" />{/if}
							</div>
							<div class="flex min-w-0 flex-1 flex-col">
								<span class="line-clamp-2 text-sm font-medium">{d.title}</span>
								<span class="text-muted-foreground mt-auto text-xs">Page {d.page}{d.page_count ? ` of ${d.page_count}` : ''}</span>
								<Progress value={d.percent} class="mt-1.5 h-1" />
							</div>
						</a>
					{/each}
				</div>
			</section>
		{/if}

		<div class="mb-4 flex flex-wrap items-center gap-2">
			<h1 class="mr-auto text-xl font-semibold tracking-tight">{heading}</h1>
			{#if tag}
				<Badge class="gap-1">#{tag}<button onclick={() => (tag = null)} aria-label="Clear tag"><XIcon class="size-3" /></button></Badge>
			{/if}
			<div class="relative">
				<SearchIcon class="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
				<Input class="h-8 w-48 pl-8 lg:w-64" placeholder="Search title or tag…" bind:value={query} />
			</div>
			<Select.Root type="single" bind:value={sort}>
				<Select.Trigger size="sm" class="w-40">{SORTS[sort]}</Select.Trigger>
				<Select.Content>
					{#each Object.entries(SORTS) as [v, l] (v)}<Select.Item value={v} label={l} />{/each}
				</Select.Content>
			</Select.Root>
			<ToggleGroup.Root type="single" variant="outline" size="sm" bind:value={settings.libraryView}>
				<ToggleGroup.Item value="grid" aria-label="Grid view"><GridIcon /></ToggleGroup.Item>
				<ToggleGroup.Item value="list" aria-label="List view"><ListIcon /></ToggleGroup.Item>
			</ToggleGroup.Root>
			<Select.Root type="single" value={section} onValueChange={(v) => (section = v)}>
				<Select.Trigger size="sm" class="md:hidden">Filter</Select.Trigger>
				<Select.Content>
					{#each sections as s (s.id)}<Select.Item value={s.id} label={s.label} />{/each}
					{#each collections as c (c.id)}<Select.Item value="col:{c.id}" label={c.name} />{/each}
				</Select.Content>
			</Select.Root>
		</div>

		{#if filtered.length}
			<div class={settings.libraryView === 'grid' ? 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6' : 'grid gap-2'}>
				{#each filtered as d (d.id)}
					<DocCard
						doc={d}
						layout={settings.libraryView}
						collection={collections.find((c) => c.id === d.collection_id)}
						seconds={data.time[d.id]}
						onedit={() => ((editing = d), (docDialog = true))}
						ondelete={() => (deleting = d)}
						onupdate={(p) => update(d, p)}
						onreplace={saved}
						ontag={(t) => (tag = t)}
					/>
				{/each}
			</div>
		{:else}
			<div class="text-muted-foreground grid place-items-center gap-3 rounded-xl border border-dashed py-20 text-center">
				<LibraryIcon class="size-10 opacity-40" />
				{#if docs.length}
					<p>No documents match.</p>
				{:else}
					<p>Your shelf is empty. Add a PDF link to start reading.</p>
					<Button onclick={() => ((editing = null), (docDialog = true))}><PlusIcon />Add your first PDF</Button>
				{/if}
			</div>
		{/if}
	</main>
</div>

<DocDialog
	bind:open={docDialog}
	doc={editing}
	{collections}
	defaultCollection={section.startsWith('col:') ? section.slice(4) : null}
	onsaved={saved}
/>

<AlertDialog.Root open={!!deleting} onOpenChange={(o) => !o && (deleting = null)}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Delete “{deleting?.title}”?</AlertDialog.Title>
			<AlertDialog.Description>
				Removes it from your library with its progress, bookmarks, annotations and OCR text. The original PDF is not touched. This cannot be undone.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
			<AlertDialog.Action onclick={remove}>Delete</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<Dialog.Root bind:open={colDialog}>
	<Dialog.Content class="sm:max-w-sm">
		<Dialog.Header><Dialog.Title>{colEditing ? 'Edit collection' : 'New collection'}</Dialog.Title></Dialog.Header>
		<form class="grid gap-4" onsubmit={saveCollection}>
			<Input placeholder="Name" required maxlength={80} bind:value={colName} autofocus />
			<div class="flex gap-2">
				{#each COL_COLORS as c (c)}
					<button
						type="button"
						class="size-7 rounded-full ring-offset-2 ring-offset-background {colColor === c ? 'ring-2 ring-foreground' : ''}"
						style:background={c}
						onclick={() => (colColor = c)}
						aria-label="Color {c}"
					></button>
				{/each}
			</div>
			<Dialog.Footer>
				{#if colEditing}
					<Button variant="destructive" class="mr-auto" onclick={() => deleteCollection(colEditing!)}><TrashIcon />Delete</Button>
				{/if}
				<Button type="submit">Save</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
