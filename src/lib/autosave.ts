export interface Autosave<T> {
	queue(value: T): void;
	/** Saves anything waiting now. Rejects if saving fails, and keeps the value for the next try. */
	flush(): Promise<void>;
	cancel(): void;
}

export function createAutosave<T>(save: (value: T) => Promise<void>, delay = 400): Autosave<T> {
	let pending: { value: T } | undefined;
	let running: Promise<void> | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function drain() {
		while (pending) {
			const current = pending;
			pending = undefined;
			try {
				await save(current.value);
			} catch (error) {
				pending ??= current;
				throw error;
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
	};
}
