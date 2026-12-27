declare global {
	/** Footer version label, injected by vite.config.ts. */
	const __APP_VERSION__: string;

	namespace App {
		interface PageState {
			view?: { kind: 'add' } | { kind: 'job'; id: string };
		}
	}
}

export {};
