<script lang="ts">
	import { enhance } from '$app/forms';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';

	let { data, form } = $props();
	let busy = $state(false);
</script>

<svelte:head><title>Sign in — Shelf</title></svelte:head>

<main class="grid min-h-dvh place-items-center p-4">
	<Card.Root class="w-full max-w-sm">
		<Card.Header>
			<div class="bg-primary text-primary-foreground mb-2 grid size-9 place-items-center rounded-lg font-semibold">S</div>
			<Card.Title>Shelf</Card.Title>
			<Card.Description>Enter the app password to continue.</Card.Description>
		</Card.Header>
		<Card.Content>
			<form
				method="POST"
				class="grid gap-3"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update();
						busy = false;
					};
				}}
			>
				<div class="grid gap-2">
					<Label for="password">Password</Label>
					<Input id="password" name="password" type="password" required autocomplete="current-password" autofocus />
				</div>
				{#if form?.message || data.misconfigured}
					<p class="text-destructive text-sm" role="alert">
						{form?.message ?? 'Server misconfigured: TOKEN_SECRET is required with APP_PASSWORD'}
					</p>
				{/if}
				<Button type="submit" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</Button>
			</form>
		</Card.Content>
	</Card.Root>
</main>
