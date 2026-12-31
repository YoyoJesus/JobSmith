<script lang="ts">
	import { ConfirmDialog } from 'smithui';
	import { downloadBlob } from '../browser-download';
	import { formatDate, localDate, type JobDocument, type Stage, type Tool } from '../job';
	import type { Tracker } from '../tracker.svelte';

	let {
		jobId,
		stage,
		today,
		tracker,
		beforeChange,
	}: {
		jobId: string;
		stage: Stage;
		today: string;
		tracker: Tracker;
		/** Saves pending edits, so the stored stage is current before a file changes. */
		beforeChange: () => Promise<void>;
	} = $props();

	const id = $props.id();
	let documents = $state.raw<JobDocument[]>();
	let error = $state('');
	let busy = $state(false);
	let confirmOpen = $state(false);
	let fileInput = $state<HTMLInputElement>();
	let signatureInput = $state<HTMLInputElement>();

	const find = (tool: Tool, kind: JobDocument['kind']) =>
		documents?.find((document) => document.tool === tool && document.kind === kind);
	let working = $derived(find('resume', 'working'));
	let sent = $derived(find('resume', 'sent'));
	let signature = $derived(find('signature', 'working'));
	let beforeApplying = $derived(stage === 'saved' || stage === 'applying');
	let canMarkSent = $derived(!beforeApplying && working !== undefined && working.content !== sent?.content);

	$effect(() => {
		void tracker.revision;
		let current = true;
		tracker.documents(jobId).then(
			(loaded) => current && (documents = loaded),
			() => current && (error = 'Could not load the files for this job.'),
		);
		return () => (current = false);
	});

	/** Returns an error message, or null when it worked. */
	async function change(action: () => Promise<void>): Promise<string | null> {
		busy = true;
		error = '';
		try {
			await beforeChange();
			await action();
			return null;
		} catch (cause) {
			return cause instanceof Error && !(cause instanceof DOMException)
				? cause.message
				: 'Could not save the file in this browser.';
		} finally {
			busy = false;
		}
	}

	async function attach(tool: Tool, event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		error = (await change(() => tracker.attach(jobId, tool, file))) ?? '';
		// Lets the same file be picked again.
		input.value = '';
	}

	const markSent = () => change(() => tracker.markSent(jobId));

	async function onMarkSent() {
		if (sent) confirmOpen = true;
		else error = (await markSent()) ?? '';
	}

	function download(document: JobDocument | undefined) {
		if (!document) return;
		downloadBlob(new Blob([document.content], { type: 'application/json' }), document.name);
	}

	function savedOn(document: JobDocument) {
		const date = new Date(document.savedAt);
		return Number.isNaN(date.getTime()) ? '' : `Saved ${formatDate(localDate(date), today)}`;
	}
</script>

{#snippet editLink(name: string, origin: string)}
	<!-- The job is named after the #, which browsers do not send to the server. -->
	<a
		class="editor-action rounded-md font-medium"
		href="{origin}/#job={encodeURIComponent(jobId)}"
		target="_blank"
		rel="noopener noreferrer"
	>
		Edit in {name}<span class="sr-only"> (opens in a new tab)</span>
	</a>
{/snippet}

<section class="editor-card" aria-labelledby="{id}-title">
	<h3 id="{id}-title" class="text-base font-semibold text-gray-900">Resume and signature</h3>
	<input
		bind:this={fileInput}
		type="file"
		accept=".json,application/json"
		hidden
		onchange={(event) => attach('resume', event)}
	/>
	<input
		bind:this={signatureInput}
		type="file"
		accept=".json,application/json"
		hidden
		onchange={(event) => attach('signature', event)}
	/>

	{#if documents}
		<div class="space-y-2">
			<h4 class="text-sm font-medium text-gray-700">Current resume</h4>
			{#if working}
				<p class="text-sm break-all text-gray-900">{working.name}</p>
			{:else}
				<p class="text-sm text-gray-600">
					Save one here from ResumeSmith, or choose More, then Backup / restore there, and attach the backup.
				</p>
			{/if}
			<div class="flex flex-wrap gap-2">
				{@render editLink('ResumeSmith', 'https://resume.toolsmith.online')}
				{#if working}
					<button
						type="button"
						class="editor-action"
						aria-label="Download current resume"
						onclick={() => download(working)}
					>
						Download
					</button>
				{/if}
				<button
					type="button"
					class="editor-action"
					aria-label={working ? 'Replace current resume' : undefined}
					disabled={busy}
					onclick={() => fileInput?.click()}
				>
					{working ? 'Replace' : 'Attach ResumeSmith backup'}
				</button>
			</div>
		</div>
		<div class="space-y-2 border-t border-gray-200 pt-3">
			<h4 class="text-sm font-medium text-gray-700">Sent copy</h4>
			{#if sent}
				<p class="text-sm break-all text-gray-900">
					{sent.name} <span class="block text-gray-600">{savedOn(sent)}</span>
				</p>
			{:else}
				<p class="text-sm text-gray-600">None yet.{beforeApplying ? ' Saved when you move to Applied.' : ''}</p>
			{/if}
			<div class="flex flex-wrap gap-2">
				{#if sent}
					<button type="button" class="editor-action" aria-label="Download sent copy" onclick={() => download(sent)}>
						Download
					</button>
				{/if}
				{#if canMarkSent}
					<button type="button" class="editor-action" disabled={busy} onclick={onMarkSent}>
						Save current resume as sent copy
					</button>
				{/if}
			</div>
		</div>
		<div class="space-y-2 border-t border-gray-200 pt-3">
			<h4 class="text-sm font-medium text-gray-700">Email signature</h4>
			{#if signature}
				<p class="text-sm break-all text-gray-900">{signature.name}</p>
			{:else}
				<p class="text-sm text-gray-600">Save one here from EmailSmith, or choose Export there and attach the file.</p>
			{/if}
			<div class="flex flex-wrap gap-2">
				{@render editLink('EmailSmith', 'https://email.toolsmith.online')}
				{#if signature}
					<button
						type="button"
						class="editor-action"
						aria-label="Download email signature"
						onclick={() => download(signature)}
					>
						Download
					</button>
				{/if}
				<button
					type="button"
					class="editor-action"
					aria-label={signature ? 'Replace email signature' : undefined}
					disabled={busy}
					onclick={() => signatureInput?.click()}
				>
					{signature ? 'Replace' : 'Attach EmailSmith signature'}
				</button>
			</div>
		</div>
	{/if}
	{#if error}<p role="alert" class="text-sm text-red-700">{error}</p>{/if}
</section>

<ConfirmDialog bind:open={confirmOpen} title="Replace the sent copy?" confirmLabel="Replace" onConfirm={markSent}>
	<p>{sent?.name} will be replaced by {working?.name}. Download it first if you want to keep it.</p>
</ConfirmDialog>
