<script lang="ts">
	import type { Snippet } from 'svelte';
	import { STAGE_LABELS, STAGES, type JobErrors, type JobInput, type Stage } from '../job';

	let {
		value,
		errors,
		onChange,
		dates,
	}: {
		value: JobInput;
		errors: JobErrors;
		onChange: (value: JobInput) => void;
		/** Extra date fields shown beside the shared ones. */
		dates?: Snippet;
	} = $props();

	const id = $props.id();
	let viaKeyboard = false;
	let heldStage = $state<Stage>();

	const set = (change: Partial<JobInput>) => onChange({ ...value, ...change });

	// Arrow keys step through every stage, and passing Applied would lock the resume. Wait for the final choice.
	function applyStage() {
		viaKeyboard = false;
		if (heldStage && heldStage !== value.stage) set({ stage: heldStage });
		heldStage = undefined;
	}
</script>

{#snippet error(field: 'company' | 'role' | 'link' | 'deadline' | 'followUp')}
	{#if errors[field]}<p id="{id}-{field}-error" class="mt-1 text-sm text-red-700">{errors[field]}</p>{/if}
{/snippet}

<div class="flex flex-col gap-4">
	<section class="editor-card" aria-labelledby="{id}-application">
		<h3 id="{id}-application" class="editor-subheading">Application</h3>
		<div class="editor-grid">
			<div>
				<label for="{id}-company">Company <span class="font-normal text-gray-500">(required)</span></label>
				<input
					id="{id}-company"
					value={value.company}
					required
					autocomplete="off"
					aria-invalid={errors.company ? 'true' : undefined}
					aria-describedby={errors.company ? `${id}-company-error` : undefined}
					oninput={(event) => set({ company: event.currentTarget.value })}
				/>
				{@render error('company')}
			</div>
			<div>
				<label for="{id}-role">Role <span class="font-normal text-gray-500">(required)</span></label>
				<input
					id="{id}-role"
					value={value.role}
					required
					autocomplete="off"
					aria-invalid={errors.role ? 'true' : undefined}
					aria-describedby={errors.role ? `${id}-role-error` : undefined}
					oninput={(event) => set({ role: event.currentTarget.value })}
				/>
				{@render error('role')}
			</div>
			<div class="editor-span">
				<label for="{id}-link">Posting link</label>
				<input
					id="{id}-link"
					value={value.link}
					inputmode="url"
					autocomplete="off"
					autocapitalize="none"
					spellcheck="false"
					aria-invalid={errors.link ? 'true' : undefined}
					aria-describedby={errors.link ? `${id}-link-error` : undefined}
					oninput={(event) => set({ link: event.currentTarget.value })}
				/>
				{@render error('link')}
			</div>
			<div class="editor-span">
				<label for="{id}-stage">Stage</label>
				<select
					id="{id}-stage"
					value={heldStage ?? value.stage}
					onpointerdown={() => (viaKeyboard = false)}
					onkeydown={(event) => {
						viaKeyboard = true;
						if (event.key === 'Enter') applyStage();
					}}
					onblur={applyStage}
					onchange={(event) => {
						heldStage = STAGES.find((option) => option === event.currentTarget.value);
						if (!viaKeyboard) applyStage();
					}}
				>
					{#each STAGES as stage (stage)}<option value={stage}>{STAGE_LABELS[stage]}</option>{/each}
				</select>
			</div>
		</div>
	</section>
	<section class="editor-card" aria-labelledby="{id}-dates">
		<h3 id="{id}-dates" class="editor-subheading">Dates</h3>
		<div class="editor-grid">
			<div>
				<label for="{id}-deadline">Deadline</label>
				<input
					id="{id}-deadline"
					type="date"
					max="9999-12-31"
					aria-invalid={errors.deadline ? 'true' : undefined}
					aria-describedby={errors.deadline ? `${id}-deadline-error` : undefined}
					value={value.deadline}
					oninput={(event) => set({ deadline: event.currentTarget.value })}
				/>
				{@render error('deadline')}
			</div>
			<div>
				<label for="{id}-follow-up">Follow up</label>
				<input
					id="{id}-follow-up"
					type="date"
					max="9999-12-31"
					aria-invalid={errors.followUp ? 'true' : undefined}
					aria-describedby={errors.followUp ? `${id}-followUp-error` : undefined}
					value={value.followUp}
					oninput={(event) => set({ followUp: event.currentTarget.value })}
				/>
				{@render error('followUp')}
			</div>
			{@render dates?.()}
		</div>
	</section>
	<section class="editor-card" aria-labelledby="{id}-notes-heading">
		<h3 id="{id}-notes-heading" class="editor-subheading">Notes</h3>
		<div class="editor-grid">
			<div class="editor-span">
				<label for="{id}-notes">Notes</label>
				<textarea
					id="{id}-notes"
					rows="4"
					value={value.notes}
					oninput={(event) => set({ notes: event.currentTarget.value })}></textarea>
			</div>
			<div class="editor-span">
				<label for="{id}-description">Job description</label>
				<textarea
					id="{id}-description"
					rows="6"
					value={value.description}
					aria-describedby="{id}-description-hint"
					oninput={(event) => set({ description: event.currentTarget.value })}></textarea>
				<p id="{id}-description-hint" class="mt-1 text-sm text-gray-600">
					Postings are often taken down. Paste the text here to keep a copy.
				</p>
			</div>
		</div>
	</section>
</div>
