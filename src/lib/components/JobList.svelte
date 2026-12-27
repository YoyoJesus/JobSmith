<script lang="ts">
	import { formatDate, nextUp, STAGE_LABELS, STAGES, type Job } from '../job';

	let {
		jobs,
		today,
		selectedId,
		onSelect,
		onAdd,
	}: {
		jobs: readonly Job[];
		today: string;
		selectedId: string | null;
		onSelect: (id: string) => void;
		onAdd: () => void;
	} = $props();

	const id = $props.id();
	let upcoming = $derived(nextUp(jobs, today));
	let groups = $derived(STAGES.map((stage) => ({ stage, jobs: jobs.filter((job) => job.stage === stage) })));
	let filled = $derived(groups.filter((group) => group.jobs.length));
	let empty = $derived(groups.filter((group) => !group.jobs.length));
</script>

<div class="editor-form">
	{#if jobs.length === 0}
		<div class="editor-heading"><h2>Your jobs</h2></div>
		<div class="editor-empty">
			<p class="mb-4">
				Keep track of the jobs you are applying to, what is due next, and which resume you sent. Everything stays in
				this browser.
			</p>
			<button type="button" class="primary editor-add" onclick={onAdd}>Add job</button>
		</div>
	{:else}
		{#if upcoming.length}
			<section class="editor-section" aria-labelledby="{id}-next">
				<h2 id="{id}-next" class="text-base font-semibold text-gray-900">Next up</h2>
				<ul class="-mx-2">
					{#each upcoming as item (`${item.job.id}-${item.kind}`)}
						<li>
							<button type="button" class="row" onclick={() => onSelect(item.job.id)}>
								<span class="min-w-0 flex-1">
									<span class="block font-medium text-gray-900">{item.job.company}</span>
									<span class="block text-gray-600">{item.job.role}</span>
								</span>
								<span class="shrink-0 text-right">
									<span class="block font-medium {item.overdue ? 'text-red-700' : 'text-gray-900'}">
										{item.overdue ? 'Overdue, ' : ''}{formatDate(item.date, today)}
									</span>
									<span class="block text-gray-600">{item.kind === 'deadline' ? 'Deadline' : 'Follow up'}</span>
								</span>
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		{#each filled as group (group.stage)}
			<section aria-labelledby="{id}-{group.stage}">
				<h2 id="{id}-{group.stage}" class="mb-1 text-base font-semibold text-gray-900">
					{STAGE_LABELS[group.stage]} <span class="font-normal text-gray-500">({group.jobs.length})</span>
				</h2>
				<ul class="-mx-2">
					{#each group.jobs as job (job.id)}
						<li>
							<button
								type="button"
								class="row"
								data-job={job.id}
								aria-current={job.id === selectedId ? 'true' : undefined}
								onclick={() => onSelect(job.id)}
							>
								<span class="min-w-0 flex-1">
									<span class="block font-medium text-gray-900">{job.company}</span>
									<span class="block text-gray-600">{job.role}</span>
								</span>
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		{#if empty.length}
			<p class="text-sm text-gray-500">
				No jobs in {empty.map((group) => STAGE_LABELS[group.stage]).join(', ')}.
			</p>
		{/if}
	{/if}
</div>

<style>
	/* SmithUI's button rule is unlayered, so sizes are set here rather than with utilities. */
	.row {
		display: flex;
		width: 100%;
		gap: 1rem;
		padding: 0.5rem;
		font-size: 0.875rem;
		font-weight: 400;
		text-align: left;
		overflow-wrap: anywhere;
	}

	.row:hover {
		background-color: var(--color-gray-100);
	}

	.row[aria-current] {
		background-color: var(--color-blue-50);
		box-shadow: inset 0 0 0 1px var(--color-blue-200);
	}

	.row:focus-visible {
		outline: 2px solid var(--color-blue-500);
		outline-offset: -2px;
	}
</style>
