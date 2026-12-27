import { STAGE_LABELS, type Job } from './job';

const HEADER = ['Company', 'Role', 'Link', 'Stage', 'Deadline', 'Follow up', 'Applied', 'Notes'];

function cell(value: string): string {
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
	return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(jobs: readonly Job[]): string {
	const rows = jobs.map((job) => [
		job.company,
		job.role,
		job.link,
		STAGE_LABELS[job.stage],
		job.deadline,
		job.followUp,
		job.appliedOn,
		job.notes,
	]);
	// The byte order mark tells Excel the file is UTF-8.
	return '\uFEFF' + [HEADER, ...rows].map((row) => `${row.map(cell).join(',')}\r\n`).join('');
}
