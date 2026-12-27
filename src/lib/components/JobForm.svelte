<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { inputErrors, normalizeLink, type JobInput } from '../job';
	import JobFields from './JobFields.svelte';

	let {
		draft = $bindable(),
		onSave,
		onCancel,
	}: { draft: JobInput; onSave: (input: JobInput) => Promise<void>; onCancel: () => void } = $props();

	let form = $state<HTMLFormElement>();
	let attempted = $state(false);
	let saving = $state(false);
	let failed = $state(false);
	let errors = $derived(attempted ? inputErrors(draft) : {});

	onMount(() => form?.querySelector('input')?.focus());

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		attempted = true;
		const link = normalizeLink(draft.link);
		if (link === null || Object.keys(inputErrors(draft)).length) {
			await tick();
			form?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
			return;
		}
		saving = true;
		failed = false;
		try {
			await onSave({ ...draft, link });
		} catch {
			failed = true;
		} finally {
			saving = false;
		}
	}
</script>

<form bind:this={form} class="editor-form" novalidate onsubmit={submit}>
	<div class="editor-heading"><h2>Add job</h2></div>
	<JobFields value={draft} {errors} onChange={(value) => (draft = value)} />
	{#if failed}
		<p role="alert" class="text-sm text-red-700">Could not save this job. Your text is still here, so try again.</p>
	{/if}
	<div class="flex justify-end gap-2">
		<button type="button" class="secondary" onclick={onCancel}>Cancel</button>
		<button type="submit" class="primary" disabled={saving}>Save job</button>
	</div>
</form>
