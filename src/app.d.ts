declare global {
	namespace App {
		interface PageState {
			view?: { kind: 'add' } | { kind: 'job'; id: string };
		}
	}
}

export {};
