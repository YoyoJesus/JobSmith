export interface Autosave<T> {
	queue(value: T): void;
	/** Saves anything waiting now. Rejects if saving fails, and keeps the value for the next try. */
	flush(): Promise<void>;
	cancel(): void;
	/** The latest value that is queued or still being saved. */
	waiting(): T | undefined;
}

/** `held` is an earlier unsaved value. It waits for `flush` instead of the timer. */
export function createAutosave<T>(save: (value: T) => Promise<void>, delay = 400, held?: T): Autosave<T> {
	let pending: { value: T } | undefined = held === undefined ? undefined : { value: held };
	let saving: { value: T } | undefined;
	let running: Promise<void> | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function drain() {
		while (pending) {
			const current = pending;
			pending = undefined;
			saving = current;
			try {
				await save(current.value);
			} catch (error) {
				pending ??= current;
				throw error;
			} finally {
				saving = undefined;
			}
		}
	}

	function flush() {
		clearTimeout(timer);
		running ??= drain().finally(() => (running = undefined));
		return running;
	}

	return {
		queue(value) {
			pending = { value };
			clearTimeout(timer);
			// `save` reports its own errors, and the value stays queued.
			timer = setTimeout(() => void flush().catch(() => {}), delay);
		},
		flush,
		cancel() {
			clearTimeout(timer);
			pending = undefined;
		},
		waiting: () => (pending ?? saving)?.value,
	};
}
