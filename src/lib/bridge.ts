import { readDocumentFile } from './backup';
import { noteChange } from './backup-status';
import { JobMissingError, type JobStore } from './db';
import { isRecord, type Tool } from './job';

/** Sites that may use the bridge, and the one kind of document each may read and save. Keep in sync with vercel.json. */
export const BRIDGE_TOOLS: Partial<Record<string, Tool>> = {
	'https://resume.toolsmith.online': 'resume',
	'https://email.toolsmith.online': 'signature',
};

export interface BridgeDeps {
	open: () => Promise<JobStore>;
	storage: Pick<Storage, 'setItem'>;
	channel: Pick<BroadcastChannel, 'postMessage'>;
	now: () => Date;
}

/** The current document is under its tool's name, such as `resume`. */
type LoadedJob = { company: string; role: string } & Partial<Record<Tool, { name: string; content: string } | null>>;

export type BridgeReply = { id: unknown; ok: true; job?: LoadedJob } | { id: unknown; ok: false; error: string };

// Safari gives an embedded page its own empty storage, so a missing job is also how it looks there.
const MISSING =
	'JobSmith could not find this job. It may have been deleted, or this browser may not let the two tools share data. Download a file and attach it in JobSmith instead.';

async function load(store: JobStore, tool: Tool, jobId: string): Promise<LoadedJob> {
	const job = (await store.loadJobs()).jobs.find((other) => other.id === jobId);
	if (!job) throw new JobMissingError();
	const { documents } = await store.loadDocuments(jobId);
	const working = documents.find((document) => document.tool === tool && document.kind === 'working');
	return {
		company: job.company,
		role: job.role,
		[tool]: working ? { name: working.name, content: working.content } : null,
	};
}

/** Answers one message from an approved tool. The caller must take `tool` from the sender's origin. */
export async function answer(message: unknown, tool: Tool, deps: BridgeDeps): Promise<BridgeReply> {
	const { id, type, jobId, name, content } = isRecord(message) ? message : {};
	let store: JobStore | undefined;
	try {
		if (typeof jobId !== 'string') throw new Error('This request is not valid.');
		if (type === 'load') {
			store = await deps.open();
			return { id, ok: true, job: await load(store, tool, jobId) };
		}
		if (type !== 'save' || typeof name !== 'string' || typeof content !== 'string') {
			throw new Error('This request is not valid.');
		}
		const document = await readDocumentFile(tool, new File([content], name));
		store = await deps.open();
		const now = deps.now();
		await store.putWorking(jobId, tool, document, now.toISOString());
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
