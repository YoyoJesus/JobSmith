import { isJob, isJobDocument, isRecord, type Job, type JobDocument, type Tool } from './job';

const FORMAT = 'jobsmith-backup';
const VERSION = 1;
export const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024;

const FILE_TYPES: Record<Tool, { format: string; label: string }> = {
	resume: { format: 'resumesmith-backup', label: 'a ResumeSmith backup' },
	signature: { format: 'emailsmith-signature', label: 'an EmailSmith signature' },
};

export interface Backup {
	format: typeof FORMAT;
	version: typeof VERSION;
	jobs: Job[];
	documents: JobDocument[];
}

export function serializeBackup(jobs: readonly Job[], documents: readonly JobDocument[]): string {
	return JSON.stringify({ format: FORMAT, version: VERSION, jobs, documents }, null, 2);
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		throw new Error('This file is not valid JSON.');
	}
}

export function parseBackup(text: string): Backup {
	const data = parseJson(text);
	if (!isRecord(data) || data.format !== FORMAT) throw new Error('This file is not a JobSmith backup.');
	if (typeof data.version === 'number' && data.version > VERSION) {
		throw new Error('This backup was made by a newer version of JobSmith.');
	}
	const { version, jobs, documents } = data;
	const damaged = new Error('This backup is damaged and cannot be restored.');
	if (version !== VERSION || !Array.isArray(jobs) || !Array.isArray(documents)) throw damaged;
	if (!jobs.every(isJob) || !documents.every(isJobDocument)) throw damaged;
	const ids = new Set(jobs.map((job) => job.id));
	const documentKeys = new Set(documents.map((doc) => JSON.stringify([doc.jobId, doc.tool, doc.kind])));
	if (ids.size !== jobs.length || documentKeys.size !== documents.length) throw damaged;
	if (documents.some((doc) => !ids.has(doc.jobId))) throw damaged;
	return { format: FORMAT, version: VERSION, jobs, documents };
}

export async function readDocumentFile(tool: Tool, file: File): Promise<{ name: string; content: string }> {
	if (file.size > MAX_DOCUMENT_BYTES) throw new Error('This file is over the 2 MB limit.');
	const content = await file.text();
	const data = parseJson(content);
	const { format, label } = FILE_TYPES[tool];
	if (!isRecord(data) || data.format !== format) throw new Error(`This file is not ${label}.`);
	return { name: file.name, content };
}
