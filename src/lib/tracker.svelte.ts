import { removeOwnedStorageKeys } from 'smithui';
import { readResumeFile, serializeBackup, type Backup } from './backup';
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
import { createJob, type Job, type JobDocument, type JobInput } from './job';

export interface TrackerDeps {
	open: (onVersionChange: () => void) => Promise<JobStore>;
	storage: Storage;
	channel: Pick<BroadcastChannel, 'postMessage' | 'close'> & { onmessage: ((event: MessageEvent) => void) | null };
	persist: () => Promise<unknown>;
	now: () => Date;
}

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

	constructor(deps: TrackerDeps) {
		this.#deps = deps;
	}

	async init(): Promise<void> {
		try {
			this.#store = await this.#deps.open(() => (this.status = 'outdated'));
			await this.#reload();
			this.#deps.channel.onmessage = () => void this.#reload().catch(() => {});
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
		this.#changed(this.jobs.map((other) => (other.id === job.id ? saved : other)));
		return saved;
	}

	async remove(id: string): Promise<void> {
		await this.#open.deleteJob(id);
		this.#changed(this.jobs.filter((job) => job.id !== id));
	}

	async documents(jobId: string): Promise<JobDocument[]> {
		return (await this.#open.loadDocuments(jobId)).documents;
	}

	async attach(jobId: string, file: File): Promise<void> {
		const resume = await readResumeFile(file);
		await this.#open.putWorking(jobId, resume, this.#deps.now().toISOString());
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
		this.unreadable = 0;
		const now = this.#deps.now();
		noteBackup(this.#deps.storage, now);
		this.#changed(backup.jobs, now);
		this.#persist();
	}

	async clear(): Promise<void> {
		await this.#open.clear();
		this.jobs = [];
		this.unreadable = 0;
		removeOwnedStorageKeys(this.#deps.storage, [LAST_BACKUP_KEY, LAST_CHANGE_KEY]);
		this.#announce();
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

	#changed(jobs: readonly Job[] = this.jobs, now = this.#deps.now()): void {
		this.jobs = sorted(jobs);
		noteChange(this.#deps.storage, now);
		this.#announce();
	}

	#announce(): void {
		this.backup = backupStatus(this.#deps.storage);
		this.revision += 1;
		this.#deps.channel.postMessage('changed');
	}

	async #reload(): Promise<void> {
		const { jobs, unreadable } = await this.#open.loadJobs();
		// Set before waiting on resumes, so a save made in the meantime is not overwritten.
		this.jobs = sorted(jobs);
		this.backup = backupStatus(this.#deps.storage);
		this.revision += 1;
		this.unreadable = unreadable + (await this.#open.loadDocuments()).unreadable;
	}
}
