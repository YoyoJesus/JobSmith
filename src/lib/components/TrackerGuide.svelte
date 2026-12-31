<script lang="ts">
	import { GuideSection } from 'smithui';
</script>

<GuideSection
	id="tracker-guide"
	title="How to track your job applications"
	image={{
		src: '/tracker-example.png',
		alt: 'Example job list with an upcoming follow-up and two applications grouped under Applied and Interview.',
		width: 596,
		height: 398,
	}}
	caption="JobSmith’s job list with fictional applications."
>
	{#snippet steps()}
		<li>
			Choose <strong>Add job</strong> and enter the company and role. Add the posting link, job description, or notes you
			want to refer back to.
		</li>
		<li>
			Set a deadline or follow-up date. The <strong>Next up</strong> list puts dated tasks in one place and marks overdue
			items.
		</li>
		<li>
			Update the stage as the application progresses. The list groups jobs under Saved, Applying, Applied, Interview,
			Offer, and Closed.
		</li>
	{/snippet}

	<h2>Keep the resume you sent with the job</h2>
	<p>
		Attach a ResumeSmith backup to a job. When you move the job to Applied, JobSmith can keep a copy of the attached
		resume so you can refer to what you sent, even if you edit the current version later. You can also attach an
		EmailSmith signature to the job.
	</p>

	{#snippet faq()}
		<div>
			<dt class="font-semibold text-gray-900">Do I need an account?</dt>
			<dd>JobSmith is free to use and requires no account.</dd>
		</div>
		<div>
			<dt class="font-semibold text-gray-900">Where are my jobs saved?</dt>
			<dd>
				JobSmith saves jobs and attachments in this browser using IndexedDB. It does not upload them or sync between
				devices. Clearing site data can remove them, so download a backup if you want to keep a copy.
			</dd>
		</div>
		<div>
			<dt class="font-semibold text-gray-900">Which file should I download?</dt>
			<dd>
				Choose <strong>More &gt; Export CSV</strong> for a spreadsheet with company, role, link, stage, dates, and
				notes. Choose <strong>More &gt; Backup / restore</strong> to download a JSON file with jobs and attachments that you
				can restore in JobSmith.
			</dd>
		</div>
	{/snippet}

	{#snippet links()}
		<a href="/from-spreadsheet/">Move from a job search spreadsheet</a>
		<a href="https://www.toolsmith.online/" target="_blank" rel="noopener noreferrer">More free tools</a>
	{/snippet}
</GuideSection>
