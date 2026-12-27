export const LAST_BACKUP_KEY = 'jobsmith-last-backup';
export const LAST_CHANGE_KEY = 'jobsmith-last-change';

export interface BackupStatus {
	lastBackup: string | null;
	changedSince: boolean;
}

function note(storage: Pick<Storage, 'setItem'>, key: string, now: Date): void {
	try {
		storage.setItem(key, now.toISOString());
	} catch {
		// Only the reminder depends on this, so the app keeps working.
	}
}

export const noteChange = (storage: Pick<Storage, 'setItem'>, now: Date) => note(storage, LAST_CHANGE_KEY, now);
export const noteBackup = (storage: Pick<Storage, 'setItem'>, now: Date) => note(storage, LAST_BACKUP_KEY, now);

export function backupStatus(storage: Pick<Storage, 'getItem'>): BackupStatus {
	try {
		const lastBackup = storage.getItem(LAST_BACKUP_KEY);
		const lastChange = storage.getItem(LAST_CHANGE_KEY);
		return { lastBackup, changedSince: lastChange !== null && (lastBackup === null || lastChange > lastBackup) };
	} catch {
		return { lastBackup: null, changedSince: false };
	}
}
