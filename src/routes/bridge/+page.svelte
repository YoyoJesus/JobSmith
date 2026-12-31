<script lang="ts">
	import { onMount } from 'svelte';
	import { answer, BRIDGE_TOOLS } from '#lib/bridge.ts';
	import { openStore } from '#lib/db.ts';

	onMount(() => {
		if (window.parent === window) return;
		const channel = new BroadcastChannel('jobsmith');
		const deps = { open: () => openStore(), storage: window.localStorage, channel, now: () => new Date() };

		async function onmessage({ data, origin, source }: MessageEvent<unknown>) {
			const tool = BRIDGE_TOOLS[origin];
			if (source !== window.parent || !tool) return;
			window.parent.postMessage(await answer(data, tool, deps), origin);
		}

		window.addEventListener('message', onmessage);
		// The browser delivers this only to a parent on the list.
		for (const origin of Object.keys(BRIDGE_TOOLS)) window.parent.postMessage({ type: 'ready' }, origin);
		return () => {
			window.removeEventListener('message', onmessage);
			channel.close();
		};
	});
</script>

<svelte:head>
	<title>JobSmith file bridge</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<p>Other Toolsmith tools use this page to save files to your jobs. <a href="/">Open JobSmith</a></p>
