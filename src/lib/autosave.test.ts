import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createAutosave } from './autosave';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('saves only the latest value', async () => {
	const save = vi.fn(async () => {});
	const autosave = createAutosave<string>(save);
	autosave.queue('A');
	await vi.advanceTimersByTimeAsync(399);
	autosave.queue('B');
	await vi.advanceTimersByTimeAsync(399);
	expect(save).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(1);
	expect(save.mock.calls).toEqual([['B']]);
});

it('flush saves right away', async () => {
	const save = vi.fn(async () => {});
	const autosave = createAutosave<string>(save);
	autosave.queue('A');
	const flushed = autosave.flush();
	expect(save.mock.calls).toEqual([['A']]);
	await flushed;
	await vi.advanceTimersByTimeAsync(1000);
	expect(save).toHaveBeenCalledTimes(1);
});

it('runs saves in order', async () => {
	const events: string[] = [];
	const autosave = createAutosave<string>(async (value) => {
		events.push(`start ${value}`);
		await new Promise((resolve) => setTimeout(resolve, 1000));
		events.push(`end ${value}`);
	});
	autosave.queue('A');
	void autosave.flush();
	autosave.queue('B');
	void autosave.flush();
	await vi.advanceTimersByTimeAsync(3000);
	expect(events).toEqual(['start A', 'end A', 'start B', 'end B']);
});

it('keeps a failed value for retry', async () => {
	const save = vi.fn(async (_: string) => {}).mockRejectedValueOnce(new Error('full'));
	const autosave = createAutosave<string>(save);
	autosave.queue('A');
	await vi.advanceTimersByTimeAsync(400);
	await autosave.flush();
	expect(save.mock.calls).toEqual([['A'], ['A']]);
});

it('replaces a failed value with a newer one', async () => {
	const save = vi.fn(async (_: string) => {}).mockRejectedValueOnce(new Error('full'));
	const autosave = createAutosave<string>(save);
	autosave.queue('A');
	await expect(autosave.flush()).rejects.toThrow('full');
	autosave.queue('B');
	await autosave.flush();
	expect(save.mock.calls).toEqual([['A'], ['B']]);
});

it('cancel drops an edit that has not been saved', async () => {
	const save = vi.fn(async () => {});
	const autosave = createAutosave<string>(save);
	autosave.queue('A');
	autosave.cancel();
	await vi.advanceTimersByTimeAsync(1000);
	await autosave.flush();
	expect(save).not.toHaveBeenCalled();
});

it('holds a starting value until asked to save', async () => {
	const save = vi.fn(async (_: string) => {});
	const autosave = createAutosave<string>(save, 400, 'A');
	await vi.advanceTimersByTimeAsync(1000);
	expect(save).not.toHaveBeenCalled();
	await autosave.flush();
	expect(save.mock.calls).toEqual([['A']]);
});

it('reports a value until it is saved', async () => {
	let finish = () => {};
	const autosave = createAutosave<string>(() => new Promise<void>((resolve) => (finish = resolve)));
	expect(autosave.waiting()).toBeUndefined();
	autosave.queue('A');
	expect(autosave.waiting()).toBe('A');
	const flushed = autosave.flush();
	expect(autosave.waiting()).toBe('A');
	autosave.queue('B');
	expect(autosave.waiting()).toBe('B');
	autosave.cancel();
	finish();
	await flushed;
	expect(autosave.waiting()).toBeUndefined();
});
