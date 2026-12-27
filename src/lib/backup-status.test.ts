import { expect, it } from 'vitest';
import { backupStatus, noteBackup, noteChange } from './backup-status';
import { memoryStorage } from './test-storage';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 27, 0, minute));

it('counts jobs without a backup as changed', () => {
	const storage = memoryStorage();
	expect(backupStatus(storage)).toEqual({ lastBackup: null, changedSince: false });
	noteChange(storage, at(1));
	expect(backupStatus(storage)).toEqual({ lastBackup: null, changedSince: true });
});

it('clears the notice until the next change', () => {
	const storage = memoryStorage();
	noteChange(storage, at(1));
	noteBackup(storage, at(2));
	expect(backupStatus(storage)).toEqual({ lastBackup: at(2).toISOString(), changedSince: false });
	noteChange(storage, at(3));
	expect(backupStatus(storage).changedSince).toBe(true);
});

it('does not throw when storage is blocked', () => {
	const blocked = () => {
		throw new Error('blocked');
	};
	expect(() => noteChange({ setItem: blocked }, at(1))).not.toThrow();
	expect(() => noteBackup({ setItem: blocked }, at(1))).not.toThrow();
	expect(backupStatus({ getItem: blocked })).toEqual({ lastBackup: null, changedSince: false });
});
