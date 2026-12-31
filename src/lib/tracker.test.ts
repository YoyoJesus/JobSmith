import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { parseBackup } from './backup';
import { LAST_BACKUP_KEY, LAST_CHANGE_KEY } from './backup-status';
import { openStore, type JobStore } from './db';
import type { JobInput } from './job';
import { memoryStorage } from './test-storage';
import { Tracker, type TrackerDeps } from './tracker.svelte';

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
const resume = (label: string) => new File([JSON.stringify({ format: 'resumesmith-backup', label })], `${label}.json`);

function setup(over: Partial<TrackerDeps> = {}, name: string = crypto.randomUUID()) {
	let minute = 0;
	const channel = { postMessage: vi.fn(), close: vi.fn(), onmessage: null } as TrackerDeps['channel'];
	const deps: TrackerDeps = {
		open: (onVersionChange) => openStore(onVersionChange, name),
		storage: memoryStorage(),
		channel,
		persist: vi.fn(async () => true),
		now: () => new Date(Date.UTC(2026, 11, 27, 12, minute++)),
		...over,
	};
	return { tracker: new Tracker(deps), deps, channel, name };
}

it('asks for persistent storage after the first job only', async () => {
	const { tracker, deps } = setup({ persist: vi.fn(() => Promise.reject(new Error('no'))) });
	await tracker.init();
	expect(tracker.status).toBe('ready');
	await tracker.add(input);
	await tracker.add({ ...input, company: 'Aardvark' });
	expect(deps.persist).toHaveBeenCalledTimes(1);
	expect(tracker.jobs.map((job) => job.company)).toEqual(['Aardvark', 'Acme']);
	expect(tracker.backup.changedSince).toBe(true);
});

it('does not report a change when saving fails', async () => {
	const { tracker, channel } = setup({
		open: async (onVersionChange) => {
			const store: JobStore = await openStore(onVersionChange, crypto.randomUUID());
			return { ...store, updateJob: () => Promise.reject(new Error('full')) };
		},
	});
	await tracker.init();
	const job = await tracker.add(input);
	const before = { jobs: tracker.jobs, revision: tracker.revision };
	vi.mocked(channel.postMessage).mockClear();
	await expect(tracker.save({ ...job, notes: 'new' })).rejects.toThrow('full');
	expect({ jobs: tracker.jobs, revision: tracker.revision }).toEqual(before);
	expect(channel.postMessage).not.toHaveBeenCalled();
});

it('returns the saved job', async () => {
	const { tracker } = setup();
	await tracker.init();
	const job = await tracker.add(input);
	const saved = await tracker.save({ ...job, notes: 'new' });
	expect(saved).toEqual(tracker.jobs[0]);
	expect(saved.updatedAt > job.updatedAt).toBe(true);
});

it('reloads when another tab changes data', async () => {
	const first = setup();
	const second = setup({}, first.name);
	await first.tracker.init();
	await second.tracker.init();
	await second.tracker.add(input);
	expect(second.channel.postMessage).toHaveBeenCalled();
	const revision = first.tracker.revision;
	first.channel.onmessage?.(new MessageEvent('message'));
	await vi.waitFor(() => expect(first.tracker.jobs).toHaveLength(1));
	expect(first.tracker.revision).toBeGreaterThan(revision);
});

it('reports unavailable storage', async () => {
	const { tracker } = setup({ open: () => Promise.reject(new Error('blocked')) });
	await tracker.init();
	expect(tracker.status).toBe('unavailable');
});

it('asks for a reload after an upgrade elsewhere', async () => {
	let upgrade = () => {};
	const { tracker } = setup({
		open: (onVersionChange) => {
			upgrade = onVersionChange;
			return openStore(onVersionChange, crypto.randomUUID());
		},
	});
	await tracker.init();
	upgrade();
	expect(tracker.status).toBe('outdated');
});

it('backs up, clears and restores everything', async () => {
	const { tracker, deps } = setup();
	await tracker.init();
	const job = await tracker.add(input);
	await tracker.attach(job.id, 'resume', resume('A'));
	await tracker.save({ ...job, stage: 'applied', appliedOn: '2026-12-27' });
	await tracker.attach(job.id, 'resume', resume('B'));
	const jobs = tracker.jobs;
	const documents = await tracker.documents(job.id);
	expect(documents.map((doc) => [doc.kind, doc.name])).toEqual([
		['sent', 'A.json'],
		['working', 'B.json'],
	]);

	const text = await tracker.exportBackup();
	expect(tracker.backup.changedSince).toBe(true);
	tracker.confirmBackup();
	expect(tracker.backup.changedSince).toBe(false);

	await tracker.clear();
	expect(tracker.jobs).toEqual([]);
	expect(await tracker.documents(job.id)).toEqual([]);
	expect(deps.storage.getItem(LAST_BACKUP_KEY)).toBeNull();
	expect(deps.storage.getItem(LAST_CHANGE_KEY)).toBeNull();

	await tracker.restore(parseBackup(text));
	expect(tracker.jobs).toEqual(jobs);
	expect(await tracker.documents(job.id)).toEqual(documents);
	expect(tracker.backup.changedSince).toBe(false);
});

it('does not count edits made during a backup as backed up', async () => {
	const { tracker } = setup();
	await tracker.init();
	const job = await tracker.add(input);
	await tracker.exportBackup();
	await tracker.save({ ...job, notes: 'later' });
	tracker.confirmBackup();
	expect(tracker.backup.changedSince).toBe(true);
});

it('saves the current resume as the sent copy and removes a job', async () => {
	const { tracker } = setup();
	await tracker.init();
	const job = await tracker.add({ ...input, stage: 'applied' });
	await tracker.attach(job.id, 'resume', resume('A'));
	await tracker.markSent(job.id);
	expect((await tracker.documents(job.id)).map((doc) => doc.kind)).toEqual(['sent', 'working']);
	expect(tracker.exportCsv()).toContain('Acme,Intern');
	await tracker.remove(job.id);
	expect(tracker.jobs).toEqual([]);
});

it('keeps a save that finishes while an update from another tab is loading', async () => {
	let release = () => {};
	let slow = false;
	const { tracker, channel } = setup({
		open: async (onVersionChange) => {
			const store = await openStore(onVersionChange, crypto.randomUUID());
			return {
				...store,
				loadDocuments: async (jobId) => {
					if (slow) await new Promise<void>((resolve) => (release = resolve));
					return store.loadDocuments(jobId);
				},
			};
		},
	});
	await tracker.init();
	const job = await tracker.add(input);
	slow = true;
	channel.onmessage?.(new MessageEvent('message', { data: 'replaced' }));
	await new Promise((resolve) => setTimeout(resolve, 20));
	await tracker.save({ ...job, notes: 'newest' });
	release();
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(tracker.jobs[0].notes).toBe('newest');
});

it('asks for persistent storage after a restore', async () => {
	const { tracker, deps } = setup();
	await tracker.init();
	await tracker.restore({ format: 'jobsmith-backup', version: 1, jobs: [], documents: [] });
	expect(deps.persist).toHaveBeenCalledTimes(1);
});

describe('text that was not saved before the page closed', () => {
	const reopen = async (first: ReturnType<typeof setup>) => {
		const next = setup({ storage: first.deps.storage, now: first.deps.now }, first.name);
		await next.tracker.init();
		return next.tracker;
	};

	it('is recovered on the next visit, once', async () => {
		const first = setup();
		await first.tracker.init();
		const job = await first.tracker.add(input);
		await first.tracker.attach(job.id, 'resume', resume('A'));
		first.tracker.stash({ ...job, notes: 'typed late', stage: 'applied' });
		const tracker = await reopen(first);
		expect(tracker.jobs[0]).toMatchObject({ notes: 'typed late', stage: 'applied' });
		expect((await tracker.documents(job.id)).map((doc) => doc.kind)).toEqual(['sent', 'working']);
		expect(first.deps.storage.length).toBe(1);
		expect(tracker.backup.changedSince).toBe(true);
	});

	it('does not replace a newer change', async () => {
		const first = setup();
		await first.tracker.init();
		const job = await first.tracker.add(input);
		const other = setup({ storage: memoryStorage(), now: () => new Date(Date.UTC(2027, 0, 1)) }, first.name);
		await other.tracker.init();
		first.tracker.stash({ ...job, notes: 'old' });
		await other.tracker.save({ ...job, notes: 'newer' });
		expect((await reopen(first)).jobs[0].notes).toBe('newer');
	});

	it('is dropped after a save, a discard, a delete, a restore and a clear', async () => {
		const { tracker, deps } = setup();
		await tracker.init();
		const stashed = () =>
			Array.from({ length: deps.storage.length }, (_, index) => deps.storage.key(index)).filter((key) =>
				key?.startsWith('jobsmith-unsaved-'),
			).length;
		const job = await tracker.add(input);
		tracker.stash(job);
		expect(stashed()).toBe(1);
		await tracker.save(job);
		expect(stashed()).toBe(0);
		tracker.stash(job);
		tracker.unstash(job.id);
		expect(stashed()).toBe(0);
		tracker.stash(job);
		await tracker.restore({ format: 'jobsmith-backup', version: 1, jobs: [job], documents: [] });
		expect(stashed()).toBe(0);
		tracker.stash(job);
		await tracker.remove(job.id);
		expect(stashed()).toBe(0);
		tracker.stash(job);
		await tracker.clear();
		expect(stashed()).toBe(0);
	});

	it('is ignored when damaged or when its job is gone', async () => {
		const first = setup();
		await first.tracker.init();
		const job = await first.tracker.add(input);
		first.tracker.stash({ ...job, id: 'gone' });
		first.deps.storage.setItem('jobsmith-unsaved-x', '{');
		const tracker = await reopen(first);
		expect(tracker.status).toBe('ready');
		expect(tracker.jobs).toEqual([job]);
	});
});

it('reads every resume at the start and after a replacement, not on each change', async () => {
	const loadDocuments = vi.fn();
	const { tracker, channel } = setup({
		open: async (onVersionChange) => {
			const store = await openStore(onVersionChange, crypto.randomUUID());
			loadDocuments.mockImplementation(store.loadDocuments);
			return { ...store, loadDocuments };
		},
	});
	await tracker.init();
	expect(loadDocuments).toHaveBeenCalledTimes(1);
	channel.onmessage?.(new MessageEvent('message', { data: 'changed' }));
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(loadDocuments).toHaveBeenCalledTimes(1);
	channel.onmessage?.(new MessageEvent('message', { data: 'replaced' }));
	await vi.waitFor(() => expect(loadDocuments).toHaveBeenCalledTimes(2));
	await tracker.add(input);
	expect(channel.postMessage).toHaveBeenLastCalledWith('changed');
	await tracker.clear();
	expect(channel.postMessage).toHaveBeenLastCalledWith('replaced');
});
