<script lang="ts">
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { api } from '#lib/api.js';
	import { drive } from '#lib/drive.svelte.js';
	import { uploadToDrive } from '#lib/drive-upload.js';
	import { STATUS_LABEL } from '#lib/format.js';
	import { toast } from 'svelte-sonner';
	import type { Collection, Doc, Status } from '#lib/types.js';

	let {
		open = $bindable(false),
		doc = null,
		collections,
		defaultCollection = null,
		onsaved
	}: {
		open?: boolean;
		doc?: Doc | null;
		collections: Collection[];
		defaultCollection?: string | null;
		onsaved: (d: Doc) => void;
	} = $props();

	let url = $state('');
	let title = $state('');
	let collection = $state('');
	let tags = $state('');
	let status = $state<Status>('to-read');
	let busy = $state(false);
	let file = $state<File | null>(null);
	let dragging = $state(false);
	let progress = $state<number | null>(null);

	function pick(f: File | undefined) {
		if (!f) return;
		if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return toast.error('Only PDF files');
		file = f;
	}

	$effect(() => {
		if (!open) return;
		url = doc?.url ?? '';
		title = doc?.title ?? '';
		collection = doc?.collection_id ?? defaultCollection ?? '';
		tags = doc?.tags.join(', ') ?? '';
		status = doc?.status ?? 'to-read';
		file = null;
		progress = null;
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		const payload = {
			title: title.trim() || undefined,
			collection_id: collection || null,
			tags: tags.split(',').map((t) => t.trim()).filter(Boolean)
		};
		try {
			const saved = doc
				? await api<Doc>('PATCH', `/api/documents/${doc.id}`, { ...payload, status, title: title.trim() || doc.title })
				: file
					? await uploadFile(file, payload)
					: await api<Doc>('POST', '/api/documents', { ...payload, url });
			onsaved(saved);
			open = false;
		} catch (err) {
			if (file) toast.error((err as Error).message);
			else throw err;
		} finally {
			busy = false;
			progress = null;
		}
	}

	async function uploadFile(f: File, payload: object) {
		const title = (payload as { title?: string }).title ?? f.name.replace(/\.pdf$/i, '');
		const placeholder = await api<Doc>('POST', '/api/documents', { ...payload, title, upload: true });
		try {
			progress = 0;
			return await uploadToDrive(placeholder.id, f, { mode: 'new' }, (p) => (progress = p));
		} catch (err) {
			await api('DELETE', `/api/documents/${placeholder.id}`).catch(() => {});
			throw err;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>{doc ? 'Edit document' : 'Add PDF'}</Dialog.Title>
			<Dialog.Description>
				{doc ? 'Update details and organisation.' : 'Paste a direct PDF link or a Google Drive share link (file must be shared with "Anyone with the link").'}
			</Dialog.Description>
		</Dialog.Header>
		<form class="grid gap-4" onsubmit={submit}>
			{#if !doc}
				<div class="grid gap-2">
					<Label for="url">PDF URL</Label>
					<Input id="url" type="url" required={!file} disabled={!!file} placeholder="https://example.com/book.pdf" bind:value={url} autofocus />
				</div>
				{#if drive.connected}
					<label
						class="border-input text-muted-foreground hover:bg-accent/50 flex cursor-pointer flex-col items-center gap-1 rounded-md border border-dashed p-4 text-center text-sm transition-colors {dragging ? 'border-primary bg-accent/50' : ''}"
						ondragover={(e) => { e.preventDefault(); dragging = true; }}
						ondragleave={() => (dragging = false)}
						ondrop={(e) => { e.preventDefault(); dragging = false; pick(e.dataTransfer?.files[0]); }}
					>
						<input type="file" accept="application/pdf,.pdf" class="sr-only" onchange={(e) => pick(e.currentTarget.files?.[0])} />
						{#if file}
							<span class="text-foreground font-medium">{file.name}</span>
							{#if progress !== null}
								<span>Uploading to Google Drive… {Math.round(progress * 100)}%</span>
							{:else}
								<button type="button" class="underline" onclick={(e) => { e.preventDefault(); file = null; }}>Remove</button>
							{/if}
						{:else}
							<span>…or drop a PDF here, or click to choose</span>
							<span class="text-xs">Uploaded to your Google Drive</span>
						{/if}
					</label>
				{:else}
					<p class="text-muted-foreground text-xs">Connect Google Drive in Settings to upload PDFs from your device.</p>
				{/if}
			{/if}
			<div class="grid gap-2">
				<Label for="title">Title <span class="text-muted-foreground font-normal">{doc ? '' : '(optional — read from PDF)'}</span></Label>
				<Input id="title" maxlength={300} bind:value={title} />
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="grid gap-2">
					<Label>Collection</Label>
					<Select.Root type="single" bind:value={collection}>
						<Select.Trigger class="w-full">
							{collections.find((c) => c.id === collection)?.name ?? 'None'}
						</Select.Trigger>
						<Select.Content>
							<Select.Item value="" label="None" />
							{#each collections as c (c.id)}
								<Select.Item value={c.id} label={c.name}>
									<span class="size-2.5 rounded-full" style:background={c.color}></span>{c.name}
								</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
				{#if doc}
					<div class="grid gap-2">
						<Label>Status</Label>
						<Select.Root type="single" bind:value={status}>
							<Select.Trigger class="w-full">{STATUS_LABEL[status]}</Select.Trigger>
							<Select.Content>
								{#each Object.entries(STATUS_LABEL) as [v, l] (v)}
									<Select.Item value={v} label={l} />
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
				{/if}
			</div>
			<div class="grid gap-2">
				<Label for="tags">Tags</Label>
				<Input id="tags" placeholder="novel, bangla, study" bind:value={tags} />
			</div>
			<Dialog.Footer>
				<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit" disabled={busy}>{busy ? 'Saving…' : doc ? 'Save' : 'Add to library'}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
