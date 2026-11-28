<script lang="ts">
	import ReaderApp from './ReaderApp.svelte';

	let { data } = $props();
</script>

<!-- fresh reader state per document -->
{#key data.doc.id}
	<ReaderApp {data} />
{/key}
