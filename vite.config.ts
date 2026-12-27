import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { resolveAppVersion } from './src/lib/app-version';

// Vercel exposes these system variables at build time; locally they are unset, so the label is `Dev`.
const appVersion = resolveAppVersion({
	vercelEnv: process.env.VERCEL_ENV,
	commitMessage: process.env.VERCEL_GIT_COMMIT_MESSAGE,
	commitSha: process.env.VERCEL_GIT_COMMIT_SHA,
	buildDate: new Date(),
});

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) => (filename.split(/[\\/]/).includes('node_modules') ? undefined : true),
			},
			adapter: adapter(),
		}),
	],
	define: { __APP_VERSION__: JSON.stringify(appVersion) },
	test: { include: ['src/**/*.test.ts'], expect: { requireAssertions: true } },
});
