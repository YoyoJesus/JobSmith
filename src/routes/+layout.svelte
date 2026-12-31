<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<meta name="application-name" content="JobSmith" />
</svelte:head>

{@render children()}
