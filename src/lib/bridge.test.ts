import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { MAX_RESUME_BYTES } from './backup';
import { LAST_CHANGE_KEY } from './backup-status';
import { answer, BRIDGE_ORIGINS } from './bridge';
import { openStore } from './db';
import { createJob, emptyInput } from './job';
import { memoryStorage } from './test-storage';

const now = new Date('2026-12-30T12:00:00.000Z');
const content = '{"format":"resumesmith-backup","label":"é"}';

async function setup() {
	const name = crypto.randomUUID();
	const store = await openStore(undefined, name);
	const job = createJob({ ...emptyInput, company: 'Acme', role: 'Intern', notes: 'private' }, now);
	await store.addJob(job);
	const deps = {
		open: () => openStore(undefined, name),
		storage: memoryStorage(),
		channel: { postMessage: vi.fn() },
		now: () => now,
	};
	return { store, job, deps, save: { id: 1, type: 'save', jobId: job.id, name: 'cv.json', content } };
}

it('saves a resume that can be loaded again, sharing nothing else about the job', async () => {
	const { job, deps, save } = await setup();
	const load = { id: 2, type: 'load', jobId: job.id };
	expect(await answer(load, deps)).toEqual({ id: 2, ok: true, job: { company: 'Acme', role: 'Intern', resume: null } });
	expect(deps.channel.postMessage).not.toHaveBeenCalled();
	expect(await answer(save, deps)).toEqual({ id: 1, ok: true });
	expect(await answer(load, deps)).toEqual({
		id: 2,
		ok: true,
		job: { company: 'Acme', role: 'Intern', resume: { name: 'cv.json', content } },
	});
	expect(deps.channel.postMessage).toHaveBeenCalledExactlyOnceWith('changed');
	expect(deps.storage.getItem(LAST_CHANGE_KEY)).toBe(now.toISOString());
});

it('never changes the sent copy', async () => {
	const { store, job, deps, save } = await setup();
	await answer(save, deps);
	await store.copyWorkingToSent(job.id, now.toISOString());
	await answer({ ...save, content: '{"format":"resumesmith-backup","label":"new"}' }, deps);
	const { documents } = await store.loadDocuments(job.id);
	expect(documents.find((document) => document.kind === 'sent')?.content).toBe(content);
	expect(documents.find((document) => document.kind === 'working')?.content).toContain('new');
});

it.each([
	['a missing job', { jobId: 'gone' }, 'could not find this job'],
	['a large resume', { content: ' '.repeat(MAX_RESUME_BYTES + 1) }, '2 MB limit'],
	['invalid JSON', { content: '{' }, 'not valid JSON'],
	['another format', { content: '{"format":"other"}' }, 'not a ResumeSmith backup'],
	['content that is not text', { content: { format: 'resumesmith-backup' } }, 'request is not valid'],
	['a missing name', { name: undefined }, 'request is not valid'],
	['an unknown action', { type: 'delete' }, 'request is not valid'],
])('refuses %s without saving', async (_, change, error) => {
	const { store, deps, save } = await setup();
	expect(await answer({ ...save, ...change }, deps)).toEqual({
		id: 1,
		ok: false,
		error: expect.stringContaining(error),
	});
	expect((await store.loadDocuments()).documents).toEqual([]);
	expect(deps.channel.postMessage).not.toHaveBeenCalled();
	expect(deps.storage.length).toBe(0);
});

it('answers messages of the wrong shape and storage that will not open', async () => {
	const { deps, save } = await setup();
	expect(await answer(null, deps)).toMatchObject({ ok: false, error: 'This request is not valid.' });
	const open = () => Promise.reject(new DOMException('blocked', 'SecurityError'));
	expect(await answer(save, { ...deps, open })).toMatchObject({
		ok: false,
		error: "Could not use JobSmith's storage in this browser.",
	});
});

it('lets only the listed tools frame the bridge', () => {
	const { headers }: { headers: { source: string; headers: { key: string; value: string }[] }[] } = JSON.parse(
		readFileSync('vercel.json', 'utf8'),
	);
	const values = headers.flatMap((rule) => rule.headers).filter(({ key }) => key === 'Content-Security-Policy');
	expect(values.map(({ value }) => value)).toEqual([
		"frame-ancestors 'none'",
		`frame-ancestors ${BRIDGE_ORIGINS.join(' ')}`,
	]);
});
