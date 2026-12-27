import { defineConfig, devices } from '@playwright/test';

const phone = { viewport: { width: 375, height: 800 } };

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	workers: 4,
	// WebKit on Windows takes seconds per click when two tabs are open.
	timeout: 60_000,
	expect: { timeout: 5000 },
	use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure', actionTimeout: 5000 },
	webServer: {
		command: 'npm run build && node e2e/serve.ts',
		url: 'http://127.0.0.1:4173',
		timeout: 120_000,
	},
	projects: [
		{ name: 'chromium', use: devices['Desktop Chrome'] },
		{ name: 'firefox', use: devices['Desktop Firefox'] },
		{ name: 'webkit', use: devices['Desktop Safari'] },
		{ name: 'chromium-phone', use: { ...devices['Desktop Chrome'], ...phone } },
		{ name: 'webkit-phone', use: { ...devices['Desktop Safari'], ...phone } },
	],
});
