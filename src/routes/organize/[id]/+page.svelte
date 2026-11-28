<script lang="ts">
	import OrganizerApp from '#lib/organizer/OrganizerApp.svelte';

	let { data } = $props();
</script>

{#key data.doc.id}
	<OrganizerApp {data} />
{/key}
