<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { ConfirmDialog } from 'smithui';
	import { createAutosave } from '../autosave';
	import { JobMissingError } from '../db';
	import { inputErrors, localDate, normalizeLink, sourceLabel, withStage, type Job, type JobInput } from '../job';
	import type { Tracker } from '../tracker.svelte';
	import JobFields from './JobFields.svelte';
	import ResumeSection from './ResumeSection.svelte';

	let {
		job,
		deleted,
		today,
		tracker,
		takeUnsaved,
		onUnsaved,
		onDeleted,
		onClose,
	}: {
		job: Job;
		/** Another tab deleted this job. */
		deleted: boolean;
		today: string;
		tracker: Tracker;
		/** Returns text that could not be saved when this job was last closed. */
		takeUnsaved: () => Job | undefined;
		/** Called when the job was closed, for example with Back, and its text could not be saved. */
		onUnsaved: (draft: Job) => void;
		onDeleted: () => void;
		onClose: () => void;
	} = $props();

	const id = $props.id();
	let saved = $state.raw(untrack(() => job));
	const unsaved = untrack(() => takeUnsaved());
	let draft = $state.raw(unsaved ?? untrack(() => job));
	let dirty = $state(unsaved !== undefined);
	let saveState = $state<'idle' | 'saving' | 'saved' | 'failed'>(unsaved ? 'failed' : 'idle');
	let confirmOpen = $state(false);
	let removing = $state(false);
	let heading = $state<HTMLHeadingElement>();

	let errors = $derived(inputErrors(draft));
	let invalid = $derived(Object.keys(errors).length > 0);
	let link = $derived(normalizeLink(draft.link));

	const autosave = createAutosave<Job>(
		async (value) => {
			saveState = 'saving';
			const bad = inputErrors(value);
			try {
				// A field that is not valid yet keeps its last good value, so the rest is never held back.
				saved = await tracker.save({
					...value,
					company: value.company.trim() || saved.company,
					role: value.role.trim() || saved.role,
					link: normalizeLink(value.link) ?? saved.link,
					deadline: bad.deadline ? saved.deadline : value.deadline,
					followUp: bad.followUp ? saved.followUp : value.followUp,
					appliedOn: bad.appliedOn ? saved.appliedOn : value.appliedOn,
				});
				if (draft === value) dirty = invalid;
				saveState = 'saved';
			} catch (error) {
				saveState = error instanceof JobMissingError ? 'idle' : 'failed';
				throw error;
			}
		},
		undefined,
		unsaved,
	);

	const save = () => autosave.flush().catch(() => {});

	/** Saves pending edits. Resolves to false when they could not be saved. */
	export async function settle(): Promise<boolean> {
		await save();
		return deleted || saveState !== 'failed';
	}

	export function discard(): void {
		autosave.cancel();
	}

	// Take in changes from other tabs, but not our own saves, which may differ from what is being typed.
	$effect(() => {
		if (dirty || job.updatedAt === saved.updatedAt) return;
		saved = job;
		draft = job;
		saveState = 'idle';
	});

	onMount(() => {
		if (matchMedia('(width < 64rem)').matches) heading?.focus();
	});
	onDestroy(() => {
		autosave.flush().catch((error: unknown) => {
			if (!(error instanceof JobMissingError)) onUnsaved(draft);
		});
	});

	function change(next: Job) {
		draft = next;
		dirty = true;
		if (!deleted) autosave.queue(next);
	}

	function changeFields(value: JobInput) {
		const next = { ...draft, ...value };
		if (value.stage === draft.stage) return change(next);
		change(withStage(next, value.stage, localDate(new Date())));
		void save();
	}

	async function remove(): Promise<string | null> {
		autosave.cancel();
		removing = true;
		try {
			await tracker.remove(job.id);
		} catch {
			removing = false;
			if (dirty) autosave.queue(draft);
			return 'Could not delete this job. Try again.';
		}
		onDeleted();
		return null;
	}
</script>

<svelte:window onpagehide={save} />
<svelte:document onvisibilitychange={() => document.visibilityState === 'hidden' && void save()} />

<div class="editor-heading">
	<h2 bind:this={heading} tabindex="-1" class="min-w-0 break-words focus:outline-none">
		{saved.company}, {saved.role}
	</h2>
	{#if !deleted}
		<button type="button" class="editor-action-danger" onclick={() => (confirmOpen = true)}>Delete</button>
	{/if}
</div>

{#if deleted && !removing}
	<div role="alert" class="space-y-2 rounded border border-yellow-400 bg-yellow-100 px-3 py-2 text-sm text-yellow-800">
		<p>This job was deleted in another tab. Copy anything you want to keep, then close it.</p>
		<button type="button" class="editor-action" onclick={onClose}>Close</button>
	</div>
{/if}

{#if link}
	<p class="text-sm">
		<a
			href={link}
			target="_blank"
			rel="noopener noreferrer"
			class="rounded-sm font-medium break-words text-blue-700 underline underline-offset-2 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
		>
			Open posting on {sourceLabel(link)}<span class="sr-only"> (opens in a new tab)</span>
		</a>
	</p>
{/if}

<div class="contents" onfocusout={save}>
	<JobFields value={draft} {errors} onChange={changeFields}>
		{#snippet dates()}
			<div>
				<label for="{id}-applied">Applied</label>
				<input
					id="{id}-applied"
					type="date"
					max="9999-12-31"
					aria-invalid={errors.appliedOn ? 'true' : undefined}
					aria-describedby={errors.appliedOn ? `${id}-applied-error` : undefined}
					value={draft.appliedOn}
					oninput={(event) => change({ ...draft, appliedOn: event.currentTarget.value })}
				/>
				{#if errors.appliedOn}<p id="{id}-applied-error" class="mt-1 text-sm text-red-700">{errors.appliedOn}</p>{/if}
			</div>
		{/snippet}
	</JobFields>
</div>

{#if !deleted}
	{#if saveState === 'failed'}
		<div role="alert" class="flex flex-wrap items-center gap-3 text-sm text-red-700">
			<p>Could not save. Your text is still here.</p>
			<button type="button" class="editor-action" onclick={save}>Try again</button>
		</div>
	{/if}
	<p role="status" class="min-h-5 text-sm text-gray-600">
		{#if saveState === 'saving'}
			Saving...
		{:else if saveState === 'saved'}
			{invalid ? 'Saved, except the fields marked above.' : 'Saved'}
		{/if}
	</p>
	<ResumeSection jobId={job.id} stage={saved.stage} {today} {tracker} beforeChange={() => autosave.flush()} />
{/if}

<ConfirmDialog bind:open={confirmOpen} title="Delete this job?" confirmLabel="Delete job" onConfirm={remove}>
	<p>This also deletes its saved resumes.</p>
</ConfirmDialog>
