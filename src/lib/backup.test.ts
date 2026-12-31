import { expect, it } from 'vitest';
import { MAX_DOCUMENT_BYTES, parseBackup, readDocumentFile, serializeBackup } from './backup';
import type { Job, JobDocument } from './job';

const job: Job = {
	id: 'a',
	company: 'Acme',
	role: 'Intern',
	link: 'https://acme.test/',
	stage: 'applied',
	deadline: '',
	followUp: '2027-01-02',
	appliedOn: '2026-12-27',
	notes: 'note',
	description: 'text',
	updatedAt: '2026-12-27T00:00:00.000Z',
};
const doc: JobDocument = { jobId: 'a', tool: 'resume', kind: 'working', name: 'r.json', content: '{}', savedAt: '' };
const valid = { format: 'jobsmith-backup', version: 1, jobs: [job], documents: [doc] };

it('round trips', () => expect(parseBackup(serializeBackup([job], [doc]))).toEqual(valid));

it.each([
	['text that is not JSON', '{', /not valid JSON/],
	['another format', JSON.stringify({ format: 'resumesmith-backup' }), /not a JobSmith backup/],
	['a newer version', JSON.stringify({ ...valid, version: 2 }), /newer version/],
	['missing lists', JSON.stringify({ ...valid, jobs: undefined }), /damaged/],
	['a bad job', JSON.stringify({ ...valid, jobs: [{ ...job, stage: 'x' }] }), /damaged/],
	['duplicate jobs', JSON.stringify({ ...valid, jobs: [job, job] }), /damaged/],
	['duplicate documents', JSON.stringify({ ...valid, documents: [doc, doc] }), /damaged/],
	['a document without a job', JSON.stringify({ ...valid, documents: [{ ...doc, jobId: 'x' }] }), /damaged/],
])('refuses %s', (_, text, message) => expect(() => parseBackup(text)).toThrow(message));

it('keeps a resume file exactly as received', async () => {
	const content = '{ "format": "resumesmith-backup",  "version": 1 }';
	expect(await readDocumentFile('resume', new File([content], 'acme.json'))).toEqual({ name: 'acme.json', content });
});

it.each([
	['too large', new File(['x'.repeat(MAX_DOCUMENT_BYTES + 1)], 'big.json'), /2 MB/],
	['not JSON', new File(['{'], 'bad.json'), /not valid JSON/],
	['null', new File(['null'], 'null.json'), /not a ResumeSmith backup/],
	['another format', new File(['{"format":"other"}'], 'other.json'), /not a ResumeSmith backup/],
])('refuses a resume file that is %s', async (_, file, message) => {
	await expect(readDocumentFile('resume', file)).rejects.toThrow(message);
});

it('checks a signature against its own format', async () => {
	const signature = new File(['{"format":"emailsmith-signature"}'], 'work.json');
	expect(await readDocumentFile('signature', signature)).toMatchObject({ name: 'work.json' });
	await expect(readDocumentFile('resume', signature)).rejects.toThrow('not a ResumeSmith backup');
	const resume = new File(['{"format":"resumesmith-backup"}'], 'cv.json');
	await expect(readDocumentFile('signature', resume)).rejects.toThrow('not an EmailSmith signature');
});
