<script lang="ts">
	import { parseBackup, type Backup } from '../backup';
	import { downloadBlob } from '../browser-download';
	import { formatDate, localDate } from '../job';
	import type { Tracker } from '../tracker.svelte';

	let {
		open = $bindable(),
		tracker,
		today,
		settle,
		onRestored,
	}: {
		open: boolean;
		tracker: Tracker;
		today: string;
		/** Saves pending edits. Resolves to false when they could not be saved. */
		settle: () => Promise<boolean>;
		onRestored: () => void;
	} = $props();

	const id = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let fileInput = $state<HTMLInputElement>();
	let pending = $state.raw<Backup>();
	let error = $state('');
	let status = $state('');
	let busy = $state(false);

	const count = (jobs: number) => `${jobs} ${jobs === 1 ? 'job' : 'jobs'}`;

	$effect(() => {
		if (open) dialog?.showModal();
		else dialog?.close();
	});

	function reset() {
		pending = undefined;
		error = '';
		status = '';
		if (fileInput) fileInput.value = '';
	}

	function onclose() {
		open = false;
		reset();
	}

	async function run(action: () => Promise<void>, failure: string) {
		error = '';
		status = '';
		busy = true;
		try {
			if (await settle()) await action();
			else error = 'Your latest edits could not be saved. Go back to the job and try again first.';
		} catch {
			error = failure;
		} finally {
			busy = false;
		}
	}

	const download = () =>
		run(async () => {
			const text = await tracker.exportBackup();
			downloadBlob(new Blob([text], { type: 'application/json' }), `jobsmith-backup-${localDate(new Date())}.json`);
			tracker.confirmBackup();
			status = 'Backup downloaded.';
		}, 'Could not make a backup. Try again.');

	async function pick(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		pending = undefined;
		error = '';
		status = '';
		if (!file) return;
		try {
			pending = parseBackup(await file.text());
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Could not read this file.';
		}
	}

	const restore = () =>
		run(async () => {
			if (!pending) return;
			const restored = pending.jobs.length;
			await tracker.restore(pending);
			reset();
			status = `Restored ${count(restored)}.`;
			onRestored();
		}, 'Could not restore this backup. Your current jobs have not changed.');
</script>

<dialog
	bind:this={dialog}
	{onclose}
	aria-labelledby="{id}-title"
	class="m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-lg bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/40"
>
	<div class="editor-form">
		<div class="editor-heading">
			<h2 id="{id}-title">Backup / restore</h2>
			<button type="button" class="editor-action" onclick={() => dialog?.close()}>Close</button>
		</div>
		<p class="text-sm text-gray-700">
			Your jobs are saved only in this browser. Clearing site data removes them, and some browsers delete saved data
			after a period without visits. Download a backup to keep a copy.
		</p>
		<div class="editor-card">
			<p class="text-sm text-gray-900">
				{tracker.backup.lastBackup
					? `Last backup: ${formatDate(localDate(new Date(tracker.backup.lastBackup)), today)}.`
					: 'No backup yet.'}
				{#if tracker.backup.lastBackup && tracker.backup.changedSince}
					Jobs have changed since your last backup.
				{/if}
			</p>
			<button type="button" class="primary editor-add self-start" disabled={busy} onclick={download}>
				Download backup
			</button>
			<p class="text-sm text-gray-600">Includes every job and its attached files. Keep the file private.</p>
		</div>
		<div class="editor-card">
			<div>
				<label for="{id}-file">Restore a JobSmith backup</label>
				<input bind:this={fileInput} id="{id}-file" type="file" accept=".json,application/json" onchange={pick} />
			</div>
			{#if pending}
				<p class="text-sm text-gray-900">
					Replace everything with this backup? It contains {count(pending.jobs.length)}. Your current
					{count(tracker.jobs.length)} and their attached files will be removed.
					{#if tracker.unreadable}Saved records that could not be read will also be removed.{/if}
				</p>
				<button type="button" class="danger editor-add self-start" disabled={busy} onclick={restore}>
					Replace everything
				</button>
			{/if}
		</div>
		{#if error}<p role="alert" class="text-sm text-red-700">{error}</p>{/if}
		<p role="status" class="text-sm text-green-700">{status}</p>
	</div>
</dialog>
