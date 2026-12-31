export const STAGES = ['saved', 'applying', 'applied', 'interview', 'offer', 'closed'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
	saved: 'Saved',
	applying: 'Applying',
	applied: 'Applied',
	interview: 'Interview',
	offer: 'Offer',
	closed: 'Closed',
};

/** Dates are YYYY-MM-DD or an empty string. */
export interface Job {
	id: string;
	company: string;
	role: string;
	link: string;
	stage: Stage;
	deadline: string;
	followUp: string;
	appliedOn: string;
	notes: string;
	description: string;
	updatedAt: string;
}

export type JobInput = Omit<Job, 'id' | 'appliedOn' | 'updatedAt'>;

export const emptyInput: Readonly<JobInput> = {
	company: '',
	role: '',
	link: '',
	stage: 'saved',
	deadline: '',
	followUp: '',
	notes: '',
	description: '',
};

/** The Toolsmith tool that made a document. */
export type Tool = 'resume' | 'signature';

export interface JobDocument {
	jobId: string;
	tool: Tool;
	kind: 'working' | 'sent';
	name: string;
	content: string;
	savedAt: string;
}

export interface UpcomingItem {
	job: Job;
	date: string;
	kind: 'deadline' | 'followUp';
	overdue: boolean;
}

const BEFORE_APPLYING: readonly Stage[] = ['saved', 'applying'];
const AFTER_APPLYING: readonly Stage[] = ['applied', 'interview', 'offer'];

const SOURCES = [
	['linkedin.com', 'LinkedIn'],
	['joinhandshake.com', 'Handshake'],
	['indeed.com', 'Indeed'],
] as const;

export function localDate(now: Date): string {
	const pad = (value: number, length = 2) => String(value).padStart(length, '0');
	return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formatDate(date: string, today: string, locale?: string): string {
	const [year, month, day] = date.split('-').map(Number);
	return new Date(year, month - 1, day).toLocaleDateString(locale, {
		month: 'short',
		day: 'numeric',
		year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
	});
}

/** Returns a full http(s) link, an empty string for no link, or null when the link is refused. */
export function normalizeLink(raw: string): string | null {
	const link = raw.trim();
	if (!link) return '';
	const hasScheme = /^https?:\/\//i.test(link);
	if (!hasScheme && !/^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]|$)/.test(link)) return null;
	try {
		return new URL(hasScheme ? link : `https://${link}`).href;
	} catch {
		return null;
	}
}

export function sourceLabel(link: string): string {
	const normalized = normalizeLink(link);
	if (!normalized) return '';
	const { hostname } = new URL(normalized);
	const known = SOURCES.find(([domain]) => hostname === domain || hostname.endsWith(`.${domain}`));
	return known ? known[1] : hostname.replace(/^www\./, '');
}

export type JobErrors = Partial<Record<'company' | 'role' | 'link' | 'deadline' | 'followUp' | 'appliedOn', string>>;

export function inputErrors(input: JobInput & Partial<Pick<Job, 'appliedOn'>>): JobErrors {
	const badDate = 'Enter a full date with a four-digit year.';
	return {
		...(!input.company.trim() && { company: 'Enter a company.' }),
		...(!input.role.trim() && { role: 'Enter a role.' }),
		...(normalizeLink(input.link) === null && { link: 'Enter a web address, such as https://example.com/job.' }),
		...(!isDate(input.deadline) && { deadline: badDate }),
		...(!isDate(input.followUp) && { followUp: badDate }),
		...(!isDate(input.appliedOn ?? '') && { appliedOn: badDate }),
	};
}

export function withStage(job: Job, stage: Stage, today: string): Job {
	// Only on arrival, so a date cleared on purpose stays cleared.
	const arriving = AFTER_APPLYING.includes(stage) && !AFTER_APPLYING.includes(job.stage);
	return { ...job, stage, appliedOn: job.appliedOn || (arriving ? today : '') };
}

export function createJob(input: JobInput, now: Date): Job {
	const job: Job = {
		...input,
		company: input.company.trim(),
		role: input.role.trim(),
		stage: 'saved',
		id: crypto.randomUUID(),
		appliedOn: '',
		updatedAt: now.toISOString(),
	};
	return withStage(job, input.stage, localDate(now));
}

export function locksResume(from: Stage, to: Stage): boolean {
	return BEFORE_APPLYING.includes(from) && AFTER_APPLYING.includes(to);
}

export function nextUp(jobs: readonly Job[], today: string): UpcomingItem[] {
	const items: UpcomingItem[] = [];
	for (const job of jobs) {
		if (job.stage === 'closed') continue;
		if (job.deadline && BEFORE_APPLYING.includes(job.stage)) {
			items.push({ job, date: job.deadline, kind: 'deadline', overdue: job.deadline < today });
		}
		if (job.followUp) items.push({ job, date: job.followUp, kind: 'followUp', overdue: job.followUp < today });
	}
	return items.sort((a, b) => a.date.localeCompare(b.date) || a.job.company.localeCompare(b.job.company));
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDate(value: unknown): boolean {
	if (value === '') return true;
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isFilled = (value: unknown): value is string => isText(value) && value.trim() !== '';

export function isJob(value: unknown): value is Job {
	return (
		isRecord(value) &&
		isFilled(value.id) &&
		isFilled(value.company) &&
		isFilled(value.role) &&
		isText(value.link) &&
		normalizeLink(value.link) === value.link &&
		STAGES.some((stage) => stage === value.stage) &&
		[value.deadline, value.followUp, value.appliedOn].every(isDate) &&
		[value.notes, value.description, value.updatedAt].every(isText)
	);
}

export function isJobDocument(value: unknown): value is JobDocument {
	return (
		isRecord(value) &&
		isFilled(value.jobId) &&
		// Only resumes have a sent copy.
		((value.tool === 'resume' && (value.kind === 'working' || value.kind === 'sent')) ||
			(value.tool === 'signature' && value.kind === 'working')) &&
		[value.name, value.content, value.savedAt].every(isText)
	);
}
