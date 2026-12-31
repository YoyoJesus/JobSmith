<script lang="ts">
	import { onMount } from 'svelte';
	import { answer, BRIDGE_ORIGINS } from '#lib/bridge.ts';
	import { openStore } from '#lib/db.ts';

	onMount(() => {
		if (window.parent === window) return;
		const channel = new BroadcastChannel('jobsmith');
		const deps = { open: () => openStore(), storage: window.localStorage, channel, now: () => new Date() };

		async function onmessage({ data, origin, source }: MessageEvent<unknown>) {
			if (source !== window.parent || !BRIDGE_ORIGINS.includes(origin)) return;
			window.parent.postMessage(await answer(data, deps), origin);
		}

		window.addEventListener('message', onmessage);
		// The browser delivers this only to a parent on the list.
		for (const origin of BRIDGE_ORIGINS) window.parent.postMessage({ type: 'ready' }, origin);
		return () => {
			window.removeEventListener('message', onmessage);
			channel.close();
		};
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<p>Other Toolsmith tools use this page to save resumes to your jobs. <a href="/">Open JobSmith</a></p>
