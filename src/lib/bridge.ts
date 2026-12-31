import { readResumeFile } from './backup';
import { noteChange } from './backup-status';
import { JobMissingError, type JobStore } from './db';
import { isRecord } from './job';

/** Tools that may use the bridge. Keep in sync with `frame-ancestors` in vercel.json. */
export const BRIDGE_ORIGINS: readonly string[] = ['https://resume.toolsmith.online'];

export interface BridgeDeps {
	open: () => Promise<JobStore>;
	storage: Pick<Storage, 'setItem'>;
	channel: Pick<BroadcastChannel, 'postMessage'>;
	now: () => Date;
}

interface LoadedJob {
	company: string;
	role: string;
	resume: { name: string; content: string } | null;
}

export type BridgeReply = { id: unknown; ok: true; job?: LoadedJob } | { id: unknown; ok: false; error: string };

// Safari gives an embedded page its own empty storage, so a missing job is also how it looks there.
const MISSING =
	'JobSmith could not find this job. It may have been deleted, or this browser may not let the two tools share data. Download a backup and attach it in JobSmith instead.';

async function load(store: JobStore, jobId: string): Promise<LoadedJob> {
	const job = (await store.loadJobs()).jobs.find((other) => other.id === jobId);
	if (!job) throw new JobMissingError();
	const working = (await store.loadDocuments(jobId)).documents.find((document) => document.kind === 'working');
	return {
		company: job.company,
		role: job.role,
		resume: working ? { name: working.name, content: working.content } : null,
	};
}

/** Answers one message from an approved tool. The caller must check the sender's origin first. */
export async function answer(message: unknown, deps: BridgeDeps): Promise<BridgeReply> {
	const { id, type, jobId, name, content } = isRecord(message) ? message : {};
	let store: JobStore | undefined;
	try {
		if (typeof jobId !== 'string') throw new Error('This request is not valid.');
		if (type === 'load') {
			store = await deps.open();
			return { id, ok: true, job: await load(store, jobId) };
		}
		if (type !== 'save' || typeof name !== 'string' || typeof content !== 'string') {
			throw new Error('This request is not valid.');
		}
		const resume = await readResumeFile(new File([content], name));
		store = await deps.open();
		const now = deps.now();
		await store.putWorking(jobId, resume, now.toISOString());
		noteChange(deps.storage, now);
		deps.channel.postMessage('changed');
		return { id, ok: true };
	} catch (cause) {
		if (cause instanceof JobMissingError) return { id, ok: false, error: MISSING };
		const known = cause instanceof Error && !(cause instanceof DOMException);
		return { id, ok: false, error: known ? cause.message : "Could not use JobSmith's storage in this browser." };
	} finally {
		store?.close();
	}
}
