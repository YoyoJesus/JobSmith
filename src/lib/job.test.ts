import { describe, expect, it } from 'vitest';
import {
	createJob,
	emptyInput,
	formatDate,
	inputErrors,
	isJob,
	isJobDocument,
	localDate,
	locksResume,
	nextUp,
	normalizeLink,
	sourceLabel,
	withStage,
	type Job,
	type JobInput,
} from './job';

const input: JobInput = { ...emptyInput, company: 'Acme', role: 'Intern' };
const now = new Date(2026, 11, 27, 23, 30);
const job = (over: Partial<Job> = {}): Job => ({ ...createJob(input, now), ...over });

it('uses the local calendar date', () => expect(localDate(now)).toBe('2026-12-27'));

it('shows a date without shifting it, and the year only when it differs', () => {
	expect(formatDate('2026-12-01', '2026-12-27', 'en-US')).toBe('Dec 1');
	expect(formatDate('2027-01-04', '2026-12-27', 'en-US')).toBe('Jan 4, 2027');
});

describe('links', () => {
	it.each([
		['', ''],
		['  https://acme.test/jobs/1 ', 'https://acme.test/jobs/1'],
		['linkedin.com/jobs/1', 'https://linkedin.com/jobs/1'],
		['acme.test:8080/jobs', 'https://acme.test:8080/jobs'],
		['javascript:alert(1)', null],
		['data:text/html,x', null],
		['ftp://acme.test/x', null],
		['not a link', null],
	])('normalizes %j', (raw, expected) => expect(normalizeLink(raw)).toBe(expected));

	it.each([
		['https://www.linkedin.com/jobs/1', 'LinkedIn'],
		['https://kent.joinhandshake.com/jobs/1', 'Handshake'],
		['https://indeed.com/viewjob', 'Indeed'],
		['https://linkedin.com.example.net/x', 'linkedin.com.example.net'],
		['https://notlinkedin.com/x', 'notlinkedin.com'],
		['https://www.acme.test/x', 'acme.test'],
		['', ''],
	])('labels %s', (link, label) => expect(sourceLabel(link)).toBe(label));
});

it('requires a company and role that are not blank', () => {
	expect(Object.keys(inputErrors({ ...input, company: ' ', role: '', link: 'javascript:x' }))).toEqual([
		'company',
		'role',
		'link',
	]);
	expect(inputErrors(input)).toEqual({});
});

it('trims the company and role', () => {
	expect(createJob({ ...input, company: ' Acme ', role: ' Intern ' }, now)).toMatchObject({
		company: 'Acme',
		role: 'Intern',
	});
});

it('fills the applied date once, for Applied, Interview and Offer', () => {
	expect(createJob(input, now).appliedOn).toBe('');
	expect(createJob({ ...input, stage: 'interview' }, now).appliedOn).toBe('2026-12-27');
	expect(createJob({ ...input, stage: 'closed' }, now).appliedOn).toBe('');
	expect(withStage(job(), 'applied', '2026-12-28')).toMatchObject({ stage: 'applied', appliedOn: '2026-12-28' });
	expect(withStage(job({ appliedOn: '2026-12-01' }), 'applied', '2026-12-27').appliedOn).toBe('2026-12-01');
});

it('locks a resume only when leaving Saved or Applying for Applied, Interview or Offer', () => {
	expect(locksResume('saved', 'applied')).toBe(true);
	expect(locksResume('applying', 'offer')).toBe(true);
	expect(locksResume('applying', 'closed')).toBe(false);
	expect(locksResume('applied', 'interview')).toBe(false);
});

it('orders upcoming dates and drops the ones that no longer matter', () => {
	const items = nextUp(
		[
			job({ company: 'Later', followUp: '2027-01-09' }),
			job({ company: 'Both', deadline: '2026-12-27', followUp: '2027-01-02' }),
			job({ company: 'Past', stage: 'applied', deadline: '2026-12-01', followUp: '2026-12-26' }),
			job({ company: 'Done', stage: 'closed', followUp: '2026-12-28' }),
		],
		'2026-12-27',
	);
	expect(items.map((item) => [item.job.company, item.kind, item.overdue])).toEqual([
		['Past', 'followUp', true],
		['Both', 'deadline', false],
		['Both', 'followUp', false],
		['Later', 'followUp', false],
	]);
});

it('rejects malformed records', () => {
	expect(isJob(job())).toBe(true);
	expect(isJob(null)).toBe(false);
	expect(isJob({ ...job(), stage: 'hired' })).toBe(false);
	expect(isJob({ ...job(), company: ' ' })).toBe(false);
	expect(isJob({ ...job(), deadline: '2026-02-30' })).toBe(false);
	expect(isJob({ ...job(), link: 'javascript:alert(1)' })).toBe(false);
	const doc = { jobId: 'a', tool: 'resume', kind: 'sent', name: 'a', content: '{}', savedAt: '' };
	expect(isJobDocument(doc)).toBe(true);
	expect(isJobDocument({ ...doc, kind: 'draft' })).toBe(false);
	expect(isJobDocument({ ...doc, tool: 'other' })).toBe(false);
	expect(isJobDocument({ ...doc, tool: 'signature', kind: 'working' })).toBe(true);
	expect(isJobDocument({ ...doc, tool: 'signature' })).toBe(false);
});

it('refuses dates it could not read back', () => {
	const errors = inputErrors({ ...input, deadline: '20277-01-04', followUp: '2026-02-30', appliedOn: '12026-01-01' });
	expect(Object.keys(errors)).toEqual(['deadline', 'followUp', 'appliedOn']);
});

it('leaves a cleared applied date alone when moving between applied stages', () => {
	const cleared = job({ stage: 'applied', appliedOn: '' });
	expect(withStage(cleared, 'interview', '2026-12-27').appliedOn).toBe('');
	expect(withStage(cleared, 'applied', '2026-12-27').appliedOn).toBe('');
	expect(withStage(job({ stage: 'closed' }), 'applied', '2026-12-27').appliedOn).toBe('2026-12-27');
});
