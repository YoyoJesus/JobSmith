import { isJob, isJobDocument, locksResume, type Job, type JobDocument, type Tool } from './job';

const VERSION = 1;

/** The job was deleted, usually in another tab. */
export class JobMissingError extends Error {
	constructor() {
		super('This job no longer exists.');
	}
}

export interface JobStore {
	loadJobs(): Promise<{ jobs: Job[]; unreadable: number }>;
	loadDocuments(jobId?: string): Promise<{ documents: JobDocument[]; unreadable: number }>;
	addJob(job: Job): Promise<void>;
	updateJob(job: Job, savedAt: string): Promise<void>;
	deleteJob(id: string): Promise<void>;
	putWorking(jobId: string, tool: Tool, file: { name: string; content: string }, savedAt: string): Promise<void>;
	copyWorkingToSent(jobId: string, savedAt: string): Promise<void>;
	replaceAll(jobs: readonly Job[], documents: readonly JobDocument[]): Promise<void>;
	clear(): Promise<void>;
	close(): void;
}

/** Anything written must pass the check used when reading, or it would vanish on the next load. */
function assertReadable(job: Job): void {
	if (!isJob(job)) throw new Error('This job is not valid.');
}

function result<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

function openDatabase(name: string): Promise<IDBDatabase> {
	const request = indexedDB.open(name, VERSION);
	request.onupgradeneeded = () => {
		request.result.createObjectStore('jobs', { keyPath: 'id' });
		request.result.createObjectStore('documents', { keyPath: ['jobId', 'tool', 'kind'] }).createIndex('jobId', 'jobId');
	};
	return result(request);
}

export async function openStore(onVersionChange?: () => void, name = 'jobsmith'): Promise<JobStore> {
	const db = await openDatabase(name);
	db.onversionchange = () => {
		db.close();
		onVersionChange?.();
	};

	/** Resolves once the transaction is committed. `work` may only await requests from this transaction. */
	async function write(work: (jobs: IDBObjectStore, documents: IDBObjectStore) => Promise<unknown> | void) {
		const transaction = db.transaction(['jobs', 'documents'], 'readwrite');
		const committed = new Promise<void>((resolve, reject) => {
			transaction.oncomplete = () => resolve();
			transaction.onabort = () => reject(transaction.error ?? new Error('The change was not saved.'));
		});
		committed.catch(() => {});
		try {
			await work(transaction.objectStore('jobs'), transaction.objectStore('documents'));
		} catch (error) {
			try {
				transaction.abort();
			} catch {
				// A failed request has already aborted it.
			}
			throw error;
		}
		await committed;
	}

	async function findJob(jobs: IDBObjectStore, id: string): Promise<Job> {
		const job = await result<Job | undefined>(jobs.get(id));
		if (!job) throw new JobMissingError();
		return job;
	}

	const findDocument = (documents: IDBObjectStore, jobId: string, kind: JobDocument['kind']) =>
		result<JobDocument | undefined>(documents.get([jobId, 'resume', kind]));

	return {
		async loadJobs() {
			const records = await result<unknown[]>(db.transaction('jobs').objectStore('jobs').getAll());
			const jobs = records.filter(isJob);
			return { jobs, unreadable: records.length - jobs.length };
		},
		async loadDocuments(jobId) {
			const store = db.transaction('documents').objectStore('documents');
			const records = await result<unknown[]>(
				jobId === undefined ? store.getAll() : store.index('jobId').getAll(jobId),
			);
			const documents = records.filter(isJobDocument);
			return { documents, unreadable: records.length - documents.length };
		},
		addJob: (job) =>
			write((jobs) => {
				assertReadable(job);
				jobs.add(job);
			}),
		updateJob: (job, savedAt) =>
			write(async (jobs, documents) => {
				assertReadable(job);
				const previous = await findJob(jobs, job.id);
				if (locksResume(previous.stage, job.stage) && !(await findDocument(documents, job.id, 'sent'))) {
					const working = await findDocument(documents, job.id, 'working');
					if (working) documents.put({ ...working, kind: 'sent', savedAt });
				}
				jobs.put(job);
			}),
		deleteJob: (id) =>
			write(async (jobs, documents) => {
				jobs.delete(id);
				for (const key of await result(documents.index('jobId').getAllKeys(id))) documents.delete(key);
			}),
		putWorking: (jobId, tool, file, savedAt) =>
			write(async (jobs, documents) => {
				await findJob(jobs, jobId);
				documents.put({ jobId, tool, kind: 'working', ...file, savedAt } satisfies JobDocument);
			}),
		copyWorkingToSent: (jobId, savedAt) =>
			write(async (jobs, documents) => {
				await findJob(jobs, jobId);
				const working = await findDocument(documents, jobId, 'working');
				if (!working) throw new Error('There is no resume to save.');
				documents.put({ ...working, kind: 'sent', savedAt });
			}),
		replaceAll: (newJobs, newDocuments) =>
			write((jobs, documents) => {
				jobs.clear();
				documents.clear();
				for (const job of newJobs) jobs.put(job);
				for (const document of newDocuments) documents.put(document);
			}),
		clear: () =>
			write((jobs, documents) => {
				jobs.clear();
				documents.clear();
			}),
		close: () => db.close(),
	};
}
