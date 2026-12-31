import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { JobMissingError, openStore, type JobStore } from './db';
import { createJob, type Job, type JobInput } from './job';

const input: JobInput = {
	company: 'Acme',
	role: 'Intern',
	link: '',
	stage: 'saved',
	deadline: '',
	followUp: '',
	notes: '',
	description: '',
};
const make = (over: Partial<JobInput> = {}): Job => createJob({ ...input, ...over }, new Date());
const file = (content: string) => ({ name: `${content}.json`, content });

let name: string;
let store: JobStore;

beforeEach(async () => {
	name = crypto.randomUUID();
	store = await openStore(undefined, name);
});
afterEach(() => store.close());

async function contents(jobId?: string) {
	const { documents } = await store.loadDocuments(jobId);
	return Object.fromEntries(documents.map((doc) => [doc.kind, doc.content]));
}

it('locks the sent copy when a job moves to Applied', async () => {
	const job = make();
	await store.addJob(job);
	await store.putWorking(job.id, 'resume', file('A'), 't1');
	await store.updateJob({ ...job, stage: 'applied' }, 't2');
	const { documents } = await store.loadDocuments(job.id);
	expect(documents.find((doc) => doc.kind === 'sent')).toEqual({
		jobId: job.id,
		tool: 'resume',
		kind: 'sent',
		name: 'A.json',
		content: 'A',
		savedAt: 't2',
	});
	expect((await store.loadJobs()).jobs).toEqual([{ ...job, stage: 'applied' }]);
});

it('later edits leave the sent copy alone', async () => {
	const job = make();
	await store.addJob(job);
	await store.putWorking(job.id, 'resume', file('A'), 't');
	await store.updateJob({ ...job, stage: 'applied' }, 't');
	await store.putWorking(job.id, 'resume', file('B'), 't');
	await store.updateJob(job, 't');
	await store.updateJob({ ...job, stage: 'applied' }, 't');
	expect(await contents(job.id)).toEqual({ sent: 'A', working: 'B' });
});

it('does not lock when there is no working resume', async () => {
	const job = make();
	await store.addJob(job);
	await store.updateJob({ ...job, stage: 'applied' }, 't');
	expect(await contents(job.id)).toEqual({});
});

it('replaces the sent copy only on request', async () => {
	const job = make();
	await store.addJob(job);
	await store.putWorking(job.id, 'resume', file('A'), 't');
	await store.copyWorkingToSent(job.id, 't');
	await store.putWorking(job.id, 'resume', file('B'), 't');
	expect(await contents(job.id)).toEqual({ sent: 'A', working: 'B' });
	await store.copyWorkingToSent(job.id, 't');
	expect(await contents(job.id)).toEqual({ sent: 'B', working: 'B' });
});

it('deletes a job with its resumes', async () => {
	const [gone, kept] = [make(), make({ company: 'Kept' })];
	for (const job of [gone, kept]) {
		await store.addJob(job);
		await store.putWorking(job.id, 'resume', file(job.company), 't');
		await store.copyWorkingToSent(job.id, 't');
	}
	await store.deleteJob(gone.id);
	expect((await store.loadJobs()).jobs).toEqual([kept]);
	expect((await store.loadDocuments()).documents.map((doc) => doc.jobId)).toEqual([kept.id, kept.id]);
});

it('does not bring back a deleted job', async () => {
	const job = make();
	await store.addJob(job);
	await store.deleteJob(job.id);
	await expect(store.updateJob(job, 't')).rejects.toBeInstanceOf(JobMissingError);
	await expect(store.putWorking(job.id, 'resume', file('A'), 't')).rejects.toBeInstanceOf(JobMissingError);
	expect((await store.loadJobs()).jobs).toEqual([]);
	expect(await contents()).toEqual({});
});

it('keeps current data when a restore fails', async () => {
	const job = make();
	await store.addJob(job);
	await store.putWorking(job.id, 'resume', file('A'), 't');
	const broken = { ...make(), notes: () => {} } as unknown as Job;
	await expect(store.replaceAll([make(), broken], [])).rejects.toThrow();
	expect((await store.loadJobs()).jobs).toEqual([job]);
	expect(await contents()).toEqual({ working: 'A' });
});

it('restores everything', async () => {
	const old = make();
	await store.addJob(old);
	await store.putWorking(old.id, 'resume', file('old'), 't');
	const job = make({ company: 'New' });
	const doc = { jobId: job.id, tool: 'resume', kind: 'sent', name: 'n', content: 'new', savedAt: 't' } as const;
	await store.replaceAll([job], [doc]);
	expect((await store.loadJobs()).jobs).toEqual([job]);
	expect((await store.loadDocuments()).documents).toEqual([doc]);
});

it('counts unreadable records without deleting them', async () => {
	const raw = await new Promise<IDBDatabase>((resolve) => {
		const request = indexedDB.open(name);
		request.onsuccess = () => resolve(request.result);
	});
	const put = raw.transaction('jobs', 'readwrite');
	put.objectStore('jobs').put({ id: 'bad' });
	await new Promise((resolve) => (put.oncomplete = resolve));
	expect(await store.loadJobs()).toEqual({ jobs: [], unreadable: 1 });
	expect(await store.loadJobs()).toEqual({ jobs: [], unreadable: 1 });
	raw.close();
});

it('clears both stores', async () => {
	const job = make();
	await store.addJob(job);
	await store.putWorking(job.id, 'resume', file('A'), 't');
	await store.clear();
	expect((await store.loadJobs()).jobs).toEqual([]);
	expect(await contents()).toEqual({});
});

it('steps aside when another tab upgrades the database', async () => {
	let told = false;
	const upgraded = crypto.randomUUID();
	await openStore(() => (told = true), upgraded);
	await new Promise<void>((resolve, reject) => {
		const request = indexedDB.open(upgraded, 2);
		request.onsuccess = () => {
			request.result.close();
			resolve();
		};
		request.onerror = () => reject(request.error);
	});
	expect(told).toBe(true);
});

it('refuses to write a job it could not read back', async () => {
	const job = make();
	await store.addJob(job);
	await expect(store.addJob(make({ followUp: '20277-01-04' }))).rejects.toThrow('not valid');
	await expect(store.updateJob({ ...job, deadline: '20277-01-04' }, 't')).rejects.toThrow('not valid');
	expect(await store.loadJobs()).toEqual({ jobs: [job], unreadable: 0 });
});

it('undoes the locked resume when the stage change cannot be saved', async () => {
	const job = make();
	await store.addJob(job);
	await store.putWorking(job.id, 'resume', file('A'), 't');
	const put = IDBObjectStore.prototype.put;
	const written: string[] = [];
	vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value: unknown) {
		written.push(this.name);
		if (this.name === 'jobs') throw new DOMException('full', 'QuotaExceededError');
		return put.call(this, value);
	});
	await expect(store.updateJob({ ...job, stage: 'applied' }, 't')).rejects.toThrow('full');
	vi.restoreAllMocks();
	expect(written).toEqual(['documents', 'jobs']);
	expect(await contents(job.id)).toEqual({ working: 'A' });
	expect((await store.loadJobs()).jobs).toEqual([job]);
});

it('keeps a signature apart from the resume, and never locks it', async () => {
	const job = make();
	await store.addJob(job);
	await store.putWorking(job.id, 'signature', file('S'), 't');
	await store.updateJob({ ...job, stage: 'applied' }, 't');
	await expect(store.copyWorkingToSent(job.id, 't')).rejects.toThrow('no resume');
	await store.putWorking(job.id, 'resume', file('A'), 't');
	const { documents } = await store.loadDocuments(job.id);
	expect(documents.map(({ tool, kind, content }) => [tool, kind, content])).toEqual([
		['resume', 'working', file('A').content],
		['signature', 'working', file('S').content],
	]);
});
