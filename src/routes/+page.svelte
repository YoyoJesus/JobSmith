<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { afterNavigate, pushState, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { AppFooter, AppHeader, ConfirmDialog, createFooterStore, TwoPanelShell, type MenuGroup } from 'smithui';
	import { downloadBlob } from '#lib/browser-download.ts';
	import BackupDialog from '#lib/components/BackupDialog.svelte';
	import TrackerGuide from '#lib/components/TrackerGuide.svelte';
	import JobDetails from '#lib/components/JobDetails.svelte';
	import JobForm from '#lib/components/JobForm.svelte';
	import JobList from '#lib/components/JobList.svelte';
	import { openStore } from '#lib/db.ts';
	import { emptyInput, localDate, type Job, type JobInput } from '#lib/job.ts';
	import { Tracker } from '#lib/tracker.svelte.ts';

	type View = App.PageState['view'];

	const canonical = 'https://jobs.toolsmith.online/';
	const title = 'Free Job Application Tracker, CSV Export | JobSmith';
	const description =
		'Track job applications, deadlines, and follow-ups in your browser. Export your jobs as CSV or back them up with attached files. Free, with no account required.';
	const socialImage = `${canonical}jobsmith-social.png`;
	const socialAlt = 'JobSmith job tracker showing a follow-up and jobs grouped by stage.';
	const application = {
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: 'JobSmith',
		url: canonical,
		description,
		applicationCategory: 'BusinessApplication',
		image: socialImage,
		isAccessibleForFree: true,
		offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
	};

	const footerStore = createFooterStore('jobsmith-footer-hidden');

	let tracker = $state.raw<Tracker>();
	let blocked = $state(false);
	let today = $state(localDate(new Date()));
	let menuButton = $state<HTMLButtonElement>();
	let draft = $state.raw<JobInput>({ ...emptyInput });
	let discardOpen = $state(false);
	let backupOpen = $state(false);
	let clearOpen = $state(false);
	let problem = $state('');
	let afterDiscard: () => void = () => {};
	// Kept after another tab deletes the job, so unsaved text stays on screen.
	let openJob = $state.raw<Job>();
	let unsaved: Job | undefined;
	let addedId = $state<string>();
	let details = $state<ReturnType<typeof JobDetails>>();

	let ready = $derived(tracker?.status === 'ready');
	let status = $derived(blocked ? 'unavailable' : (tracker?.status ?? 'loading'));
	let view = $derived(page.state.view);
	let selectedId = $derived(view?.kind === 'job' ? view.id : null);
	let draftChanged = $derived(
		draft.company + draft.role + draft.link + draft.deadline + draft.followUp + draft.notes + draft.description !==
			'' || draft.stage !== emptyInput.stage,
	);
	let menu = $derived<MenuGroup[]>([
		{
			label: 'View',
			items: [
				{
					label: $footerStore ? 'Show footer' : 'Hide footer',
					hint: 'Credits and storage note',
					onSelect: toggleFooter,
				},
			],
		},
		{
			label: 'Your data',
			items: ready
				? [
						{ label: 'Export CSV', hint: 'A list of your jobs for a spreadsheet', onSelect: exportCsv },
						{
							label: 'Backup / restore',
							hint: 'Download or restore jobs and attached files',
							onSelect: () => (backupOpen = true),
						},
						{
							label: 'Delete all data',
							hint: 'Remove every job from this browser',
							danger: true,
							onSelect: () => (clearOpen = true),
						},
					]
				: [],
		},
	]);

	// After a reload the list shows, but the history entry still names the old view.
	afterNavigate(({ type }) => {
		if (type === 'enter') void replaceState('', {});
	});

	onMount(() => {
		footerStore.loadFromStorage();
		const refreshToday = () => (today = localDate(new Date()));
		document.addEventListener('visibilitychange', refreshToday);
		try {
			tracker = new Tracker({
				open: openStore,
				storage: window.localStorage,
				channel: new BroadcastChannel('jobsmith'),
				persist: async () => navigator.storage?.persist?.(),
				now: () => new Date(),
			});
			void tracker.init();
		} catch {
			// Reading localStorage throws when the browser blocks site data.
			blocked = true;
		}
		return () => {
			document.removeEventListener('visibilitychange', refreshToday);
			tracker?.destroy();
		};
	});

	$effect(() => {
		if (!ready || !tracker) return;
		if (view?.kind !== 'job') {
			openJob = undefined;
			return;
		}
		const found = tracker.jobs.find((job) => job.id === view.id);
		if (found) openJob = found;
		else if (openJob?.id !== view.id) void replaceState('', {});
	});

	// The browser's Back button leaves the form before we can ask, so reopen it and ask then.
	$effect(() => {
		if (!ready || view?.kind === 'add' || !draftChanged) return;
		void pushState('', { view: { kind: 'add' } });
		confirmDiscard(() => history.back());
	});

	// On a phone the list was hidden, so put focus back on the job that was open.
	let lastSelected: string | null = null;
	$effect(() => {
		if (selectedId) lastSelected = selectedId;
		else if (!view && lastSelected) {
			const id = lastSelected;
			lastSelected = null;
			void tick().then(() => {
				const row = document.querySelector<HTMLElement>(`[data-job="${CSS.escape(id)}"]`);
				(row ?? menuButton)?.focus();
			});
		}
	});

	function onbeforeunload(event: BeforeUnloadEvent) {
		if (draftChanged || details?.hasFailed()) event.preventDefault();
	}

	function show(next: NonNullable<View>) {
		addedId = undefined;
		void (view ? replaceState('', { view: next }) : pushState('', { view: next }));
	}

	function confirmDiscard(action: () => void) {
		afterDiscard = action;
		discardOpen = true;
	}

	/** Runs `action`, first asking about text that would be lost. */
	async function leave(action: () => void) {
		if (view?.kind === 'add' ? draftChanged : details && !(await details.settle())) confirmDiscard(action);
		else action();
	}

	function discard() {
		if (view?.kind === 'add') draft = { ...emptyInput };
		details?.discard();
		afterDiscard();
		return null;
	}

	function takeUnsaved(id: string) {
		const text = unsaved?.id === id ? unsaved : undefined;
		if (text) unsaved = undefined;
		return text;
	}

	/** Back closed a job whose text could not be saved, so reopen it and ask. */
	function reopenUnsaved(text: Job) {
		unsaved = text;
		show({ kind: 'job', id: text.id });
		confirmDiscard(() => history.back());
	}

	function addJob() {
		leave(() => show({ kind: 'add' }));
	}

	async function saveNew(input: JobInput) {
		if (!tracker) return;
		const job = await tracker.add(input);
		openJob = job;
		addedId = job.id;
		draft = { ...emptyInput };
		await replaceState('', { view: { kind: 'job', id: job.id } });
	}

	const settle = async () => !details || (await details.settle());

	async function exportCsv() {
		if (!tracker) return;
		problem = (await settle()) ? '' : 'Your latest edits could not be saved, so they are not in the CSV.';
		downloadBlob(
			new Blob([tracker.exportCsv()], { type: 'text/csv;charset=utf-8' }),
			`jobsmith-jobs-${localDate(new Date())}.csv`,
		);
	}

	/** Closes an open job after its data was replaced or deleted. */
	function closeJob() {
		if (view?.kind !== 'job') return;
		openJob = undefined;
		history.back();
	}

	async function clearAll(): Promise<string | null> {
		try {
			await tracker?.clear();
		} catch {
			return 'Could not delete your data. Try again.';
		}
		footerStore.reset();
		footerStore.saveToStorage();
		closeJob();
		return null;
	}

	function toggleFooter() {
		footerStore.toggle();
		footerStore.saveToStorage();
		menuButton?.focus();
	}
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={canonical} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="JobSmith" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={canonical} />
	<meta property="og:image" content={socialImage} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={socialAlt} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={socialImage} />
	<meta name="twitter:image:alt" content={socialAlt} />
	{@html `<script type="application/ld+json">${JSON.stringify(application).replaceAll('<', '\\u003c')}</script>`}
</svelte:head>

<svelte:window {onbeforeunload} />

{#snippet notice(text: string)}
	<p role="alert" class="rounded border border-yellow-400 bg-yellow-100 px-3 py-2 text-sm text-yellow-800">{text}</p>
{/snippet}

<TwoPanelShell mobilePanel={view ? 'right' : 'left'}>
	{#snippet header()}
		<AppHeader
			title="JobSmith: Job application tracker"
			{menu}
			bind:menuButton
			primary={{ label: 'Add job', onSelect: addJob, disabled: !ready }}
		/>
	{/snippet}

	{#snippet left()}
		{#if status === 'unavailable'}
			{@render notice("JobSmith cannot use this browser's storage. Check that site data is allowed, then reload.")}
		{:else if status === 'loading'}
			<p class="text-sm text-gray-600">Loading your jobs...</p>
		{:else if tracker}
			<div class="space-y-4">
				{#if status === 'outdated'}
					{@render notice('JobSmith was updated in another tab. Reload to continue.')}
				{/if}
				{#if tracker.unreadable}
					{@render notice(
						'Some saved records could not be read. They have not been changed or deleted, but backups will not include them.',
					)}
				{/if}
				{#if problem}{@render notice(problem)}{/if}
				{#if tracker.jobs.length && tracker.backup.changedSince}
					<div class="editor-form">
						<div
							class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700"
						>
							<p>
								{tracker.backup.lastBackup
									? 'Jobs have changed since your last backup.'
									: 'Your jobs are not backed up yet.'}
							</p>
							<button type="button" class="editor-action" onclick={() => (backupOpen = true)}>Back up</button>
						</div>
					</div>
				{/if}
				<JobList
					jobs={tracker.jobs}
					{today}
					{selectedId}
					onSelect={(id) => leave(() => show({ kind: 'job', id }))}
					onAdd={addJob}
				/>
			</div>
		{/if}
	{/snippet}

	{#snippet right()}
		<div class="editor-form">
			{#if view}
				<button type="button" class="editor-action self-start lg:hidden" onclick={() => leave(() => history.back())}>
					All jobs
				</button>
			{/if}
			{#if view?.kind === 'add'}
				<JobForm bind:draft onSave={saveNew} onCancel={() => leave(() => history.back())} />
			{:else if tracker && view?.kind === 'job' && openJob?.id === view.id}
				{#key openJob.id}
					<JobDetails
						bind:this={details}
						job={openJob}
						deleted={!tracker.jobs.some((job) => job.id === openJob?.id)}
						isNew={openJob.id === addedId}
						{today}
						{tracker}
						takeUnsaved={() => takeUnsaved(openJob?.id ?? '')}
						onUnsaved={reopenUnsaved}
						onDeleted={closeJob}
						onClose={() => history.back()}
					/>
				{/key}
			{:else}
				<p class="editor-empty">Select a job to see its details.</p>
			{/if}
		</div>
	{/snippet}

	{#snippet footer()}
		<AppFooter hidden={$footerStore} onHide={toggleFooter}>
			<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
				<span class="font-medium text-gray-700">&copy; {new Date().getFullYear()} JobSmith</span>
				<span
					class="rounded-full border border-gray-200 bg-gray-50 px-2 py-px font-mono text-[10px] leading-normal text-gray-600"
				>
					<span class="sr-only">Version:</span>
					{__APP_VERSION__}
				</span>
				<!-- Each middot shows only at widths where the item after it stays on the same line. -->
				<span aria-hidden="true" class="hidden text-gray-300 sm:inline">&middot;</span>
				<p class="w-full sm:w-auto">
					Part of <a href="https://www.toolsmith.online/" target="_blank" rel="noopener noreferrer">Toolsmith</a>, by
					<a href="https://asternberg.xyz" target="_blank" rel="noopener noreferrer">Austin Sternberg</a>
				</p>
				<span aria-hidden="true" class="hidden text-gray-300 min-[1120px]:inline">&middot;</span>
				<p class="w-full min-[1120px]:w-auto">
					Your jobs and attached files are saved in this browser. Nothing you write is uploaded.
				</p>
			</div>
		</AppFooter>
	{/snippet}
</TwoPanelShell>

<TrackerGuide />

<ConfirmDialog
	bind:open={discardOpen}
	title={view?.kind === 'add' ? 'Discard this job?' : 'Discard your changes?'}
	confirmLabel="Discard"
	onConfirm={discard}
>
	<p>What you entered has not been saved.</p>
</ConfirmDialog>

<ConfirmDialog bind:open={clearOpen} title="Delete all data?" confirmLabel="Delete all data" onConfirm={clearAll}>
	<p>
		This permanently deletes every job and attached file saved in this browser. Download a backup first to keep a copy.
	</p>
	{#if tracker?.unreadable}<p>Saved records that could not be read will also be deleted.</p>{/if}
</ConfirmDialog>

{#if tracker}
	<BackupDialog bind:open={backupOpen} {tracker} {today} {settle} onRestored={closeJob} />
{/if}
