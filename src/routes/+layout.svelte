<script lang="ts">
	import '../app.css';

	let { children } = $props();
</script>

<svelte:head>
	<title>JobSmith | Track your job applications</title>
	<meta name="application-name" content="JobSmith" />
	<meta
		name="description"
		content="Track the jobs you are applying to, what is due next, and which resume you sent. Everything stays in your browser."
	/>
</svelte:head>

{@render children()}
