<script lang="ts">
	const title = 'Move Your Job Search Spreadsheet to JobSmith';
	const description =
		'Move active applications from Excel or Google Sheets to JobSmith by hand. Map spreadsheet columns, check follow-up dates, and keep your original records.';
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href="https://jobs.toolsmith.online/from-spreadsheet/" />
</svelte:head>

<main class="mx-auto max-w-3xl space-y-9 px-4 py-10 text-gray-700 sm:px-6">
	<header class="space-y-4">
		<a class="font-medium text-blue-700 underline underline-offset-4" href="/">Back to JobSmith</a>
		<h1 class="text-3xl font-bold text-gray-900 sm:text-4xl">Move your job search spreadsheet to JobSmith</h1>
		<p>
			JobSmith exports CSV and has no CSV import. To switch from Excel or Google Sheets, copy your active applications
			by hand and keep the original sheet for older records, custom columns, and formulas.
		</p>
	</header>

	<section class="space-y-3">
		<h2 class="text-xl font-bold text-gray-900">Start with the rows that still need action</h2>
		<p>
			Filter your sheet to applications with an upcoming deadline, an open interview, or a follow-up you still plan to
			send. Keep separate rows for different roles at the same company. If you already have jobs in JobSmith, scan the
			list first to avoid entering the same role twice.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="text-xl font-bold text-gray-900">Map your columns to JobSmith</h2>
		<dl class="divide-y divide-gray-200 rounded-lg border border-gray-200">
			<div class="space-y-1 p-4">
				<dt class="font-semibold text-gray-900">Employer, job title, and posting URL</dt>
				<dd>Use Company, Role, and Posting link. Company and Role are enough to save a job.</dd>
			</div>
			<div class="space-y-1 p-4">
				<dt class="font-semibold text-gray-900">Status and date submitted</dt>
				<dd>
					Use Stage for the current status. For example, a submitted application waiting for a reply belongs under
					Applied. After saving the job, open its details and check the Applied date against your spreadsheet.
				</dd>
			</div>
			<div class="space-y-1 p-4">
				<dt class="font-semibold text-gray-900">Due date and next action</dt>
				<dd>
					Use Deadline for an application cutoff and Follow up for the date you want to check in. Keep the action
					itself, such as “email the recruiter,” in Notes. Next up shows deadlines for Saved and Applying jobs and
					follow-ups for jobs that aren’t Closed.
				</dd>
			</div>
			<div class="space-y-1 p-4">
				<dt class="font-semibold text-gray-900">Extra columns</dt>
				<dd>
					Put contact names, salary ranges, and next steps you still need in Notes. Paste the posting text in Job
					Description. Leave formulas and any history you want to retain in the original sheet.
				</dd>
			</div>
		</dl>
	</section>

	<section class="space-y-3">
		<h2 class="text-xl font-bold text-gray-900">Check one job before copying the rest</h2>
		<p>
			Copy one active row, confirm it appears under the right stage, and check that its pending date shows up in Next
			up. After you move the rest, download a JSON backup from <strong>More &gt; Backup / restore</strong>. Keep the
			original spreadsheet alongside it. If you need a fresh table for sorting or reporting, use
			<strong>More &gt; Export CSV</strong>.
		</p>
		<a class="inline-block font-medium text-blue-700 underline underline-offset-4" href="/">Open the job tracker</a>
	</section>
</main>
