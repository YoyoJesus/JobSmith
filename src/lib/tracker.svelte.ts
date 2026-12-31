import { removeOwnedStorageKeys } from 'smithui';
import { readDocumentFile, serializeBackup, type Backup } from './backup';
import {
	backupStatus,
	LAST_BACKUP_KEY,
	LAST_CHANGE_KEY,
	noteBackup,
	noteChange,
	type BackupStatus,
} from './backup-status';
import { toCsv } from './csv';
import type { JobStore } from './db';
import { createJob, isJob, isRecord, type Job, type JobDocument, type JobInput, type Tool } from './job';

/** Text a closing page had no time to save, kept until the next visit. */
const UNSAVED_PREFIX = 'jobsmith-unsaved-';

export interface TrackerDeps {
	open: (onVersionChange: () => void) => Promise<JobStore>;
	storage: Storage;
	channel: Pick<BroadcastChannel, 'postMessage' | 'close'> & { onmessage: ((event: MessageEvent) => void) | null };
	persist: () => Promise<unknown>;
	now: () => Date;
}

type ChangeKind = 'changed' | 'replaced';

const sorted = (jobs: readonly Job[]) =>
	jobs.toSorted((a, b) => a.company.localeCompare(b.company) || a.role.localeCompare(b.role));

export class Tracker {
	// Raw state, because IndexedDB cannot store Svelte's reactive proxies.
	jobs = $state.raw<Job[]>([]);
	status = $state<'loading' | 'ready' | 'unavailable' | 'outdated'>('loading');
	unreadable = $state(0);
	/** Increases after every change, here or in another tab. */
	revision = $state(0);
	backup = $state.raw<BackupStatus>({ lastBackup: null, changedSince: false });

	#deps: TrackerDeps;
	#store: JobStore | undefined;
	#exportedAt: Date | undefined;
	#unreadableDocuments = 0;

	constructor(deps: TrackerDeps) {
		this.#deps = deps;
	}

	async init(): Promise<void> {
		try {
			this.#store = await this.#deps.open(() => (this.status = 'outdated'));
			await this.#recover();
			await this.#reload(true);
			this.#deps.channel.onmessage = (event) => void this.#reload(event.data === 'replaced').catch(() => {});
			this.status = 'ready';
		} catch {
			this.status = 'unavailable';
		}
	}

	async add(input: JobInput): Promise<Job> {
		const job = createJob(input, this.#deps.now());
		const first = this.jobs.length === 0;
		await this.#open.addJob(job);
		this.#changed([...this.jobs, job]);
		if (first) this.#persist();
		return job;
	}

	async save(job: Job): Promise<Job> {
		const updatedAt = this.#deps.now().toISOString();
		const saved = { ...job, updatedAt };
		await this.#open.updateJob(saved, updatedAt);
		this.unstash(job.id);
		this.#changed(this.jobs.map((other) => (other.id === job.id ? saved : other)));
		return saved;
	}

	async remove(id: string): Promise<void> {
		await this.#open.deleteJob(id);
		this.unstash(id);
		this.#changed(this.jobs.filter((job) => job.id !== id));
	}

	/** Keeps unsaved edits synchronously, because a closing page may not finish an IndexedDB write. */
	stash(job: Job): void {
		try {
			const at = this.#deps.now().toISOString();
			this.#deps.storage.setItem(UNSAVED_PREFIX + job.id, JSON.stringify({ at, job }));
		} catch {
			// Storage is full or blocked, and the page is closing, so nothing more can be done.
		}
	}

	unstash(id: string): void {
		removeOwnedStorageKeys(this.#deps.storage, [UNSAVED_PREFIX + id]);
	}

	async documents(jobId: string): Promise<JobDocument[]> {
		return (await this.#open.loadDocuments(jobId)).documents;
	}

	async attach(jobId: string, tool: Tool, file: File): Promise<void> {
		const document = await readDocumentFile(tool, file);
		await this.#open.putWorking(jobId, tool, document, this.#deps.now().toISOString());
		this.#changed();
	}

	async markSent(jobId: string): Promise<void> {
		await this.#open.copyWorkingToSent(jobId, this.#deps.now().toISOString());
		this.#changed();
	}

	exportCsv(): string {
		return toCsv(this.jobs);
	}

	async exportBackup(): Promise<string> {
		this.#exportedAt = this.#deps.now();
		const { jobs } = await this.#open.loadJobs();
		const ids = new Set(jobs.map((job) => job.id));
		const { documents } = await this.#open.loadDocuments();
		return serializeBackup(
			jobs,
			documents.filter((document) => ids.has(document.jobId)),
		);
	}

	/** Call once the download from `exportBackup` has started. */
	confirmBackup(): void {
		if (!this.#exportedAt) return;
		noteBackup(this.#deps.storage, this.#exportedAt);
		this.#announce();
	}

	async restore(backup: Backup): Promise<void> {
		await this.#open.replaceAll(backup.jobs, backup.documents);
		this.#replaced();
		const now = this.#deps.now();
		noteBackup(this.#deps.storage, now);
		this.#changed(backup.jobs, now, 'replaced');
		this.#persist();
	}

	async clear(): Promise<void> {
		await this.#open.clear();
		this.jobs = [];
		this.#replaced();
		removeOwnedStorageKeys(this.#deps.storage, [LAST_BACKUP_KEY, LAST_CHANGE_KEY]);
		this.#announce('replaced');
	}

	destroy(): void {
		this.#deps.channel.onmessage = null;
		this.#deps.channel.close();
		this.#store?.close();
	}

	get #open(): JobStore {
		if (!this.#store) throw new Error('Storage is not available.');
		return this.#store;
	}

	#persist(): void {
		void this.#deps.persist().catch(() => {});
	}

	#replaced(): void {
		this.unreadable = 0;
		this.#unreadableDocuments = 0;
		removeOwnedStorageKeys(this.#deps.storage, this.#stashedKeys());
	}

	#stashedKeys(): string[] {
		const { storage } = this.#deps;
		return Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? '').filter((key) =>
			key.startsWith(UNSAVED_PREFIX),
		);
	}

	async #recover(): Promise<void> {
		const { storage } = this.#deps;
		const keys = this.#stashedKeys();
		if (!keys.length) return;
		const { jobs } = await this.#open.loadJobs();
		for (const key of keys) {
			try {
				const stashed: unknown = JSON.parse(storage.getItem(key) ?? '');
				if (isRecord(stashed) && typeof stashed.at === 'string' && isJob(stashed.job)) {
					const { at, job } = stashed;
					const stored = jobs.find((other) => other.id === job.id);
					if (stored && stored.updatedAt <= at) {
						await this.#open.updateJob({ ...job, updatedAt: at }, at);
						noteChange(storage, this.#deps.now());
					}
				}
			} catch (error) {
				// Keep text that could not be written, for the next visit. Drop anything damaged.
				if (!(error instanceof SyntaxError)) continue;
			}
			removeOwnedStorageKeys(storage, [key]);
		}
	}

	#changed(jobs: readonly Job[] = this.jobs, now = this.#deps.now(), kind: ChangeKind = 'changed'): void {
		this.jobs = sorted(jobs);
		noteChange(this.#deps.storage, now);
		this.#announce(kind);
	}

	#announce(kind: ChangeKind = 'changed'): void {
		this.backup = backupStatus(this.#deps.storage);
		this.revision += 1;
		this.#deps.channel.postMessage(kind);
	}

	async #reload(withDocuments: boolean): Promise<void> {
		const { jobs, unreadable } = await this.#open.loadJobs();
		// Set before waiting on resumes, so a save made in the meantime is not overwritten.
		this.jobs = sorted(jobs);
		this.unreadable = unreadable + this.#unreadableDocuments;
		this.backup = backupStatus(this.#deps.storage);
		this.revision += 1;
		if (!withDocuments) return;
		// Reads every resume, so only at the start and after everything was replaced.
		this.#unreadableDocuments = (await this.#open.loadDocuments()).unreadable;
		this.unreadable = unreadable + this.#unreadableDocuments;
	}
}
