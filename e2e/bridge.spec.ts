import { expect, test, type Page } from '@playwright/test';
import { addButton, addJob, resume, signature } from './helpers';

const JOBSMITH = 'https://jobs.toolsmith.online';

// Uses Playwright's own `test`, because the shared one fails on requests to other sites.
// Browsers treat 127.0.0.1 differently from a real site, so the build is served under its real address.
test.beforeEach(async ({ context, baseURL }) => {
	await context.route(/^https:/, async (route) => {
		const { origin, pathname } = new URL(route.request().url());
		if (origin !== JOBSMITH) return route.fulfill({ contentType: 'text/html', body: '<p>Another tool</p>' });
		await route.fulfill({ response: await route.fetch({ url: `${baseURL}${pathname}` }) });
	});
});

/** Opens a page on `origin` with the bridge inside, and returns whether the bridge became ready. */
const frameBridge = async (page: Page, origin: string) => {
	await page.goto(origin);
	return page.evaluate(
		(src) =>
			new Promise<boolean>((resolve) => {
				addEventListener('message', ({ data }) => data.type === 'ready' && resolve(true));
				setTimeout(() => resolve(false), 5000);
				const frame = document.createElement('iframe');
				frame.hidden = true;
				frame.src = src;
				document.body.append(frame);
			}),
		`${JOBSMITH}/bridge/`,
	);
};

const ask = (page: Page, message: Record<string, unknown>) =>
	page.evaluate(
		(sent) =>
			new Promise<unknown>((resolve) => {
				addEventListener('message', ({ data }) => data.id === sent.id && resolve(data), { once: true });
				document.querySelector('iframe')?.contentWindow?.postMessage(sent, '*');
			}),
		message,
	);

test('ResumeSmith can save to a job that is open, or is told it cannot', async ({ page, context }, info) => {
	await page.goto(JOBSMITH);
	await expect(addButton(page)).toBeEnabled();
	await addJob(page, { company: 'Acme' });
	const jobId = await page.locator('[data-job]').first().getAttribute('data-job');

	const tool = await context.newPage();
	expect(await frameBridge(tool, 'https://resume.toolsmith.online')).toBe(true);
	const reply = await ask(tool, { id: 1, type: 'save', jobId, name: 'cv.json', content: resume('A') });

	// WebKit gives the embedded page separate storage, so the bridge must refuse and not lose the resume.
	if (info.project.name.startsWith('webkit')) {
		expect(reply).toMatchObject({ id: 1, ok: false, error: expect.stringContaining('could not find this job') });
		return;
	}
	expect(reply).toEqual({ id: 1, ok: true });
	await expect(page.getByText('cv.json')).toBeVisible();
	expect(await ask(tool, { id: 2, type: 'load', jobId })).toEqual({
		id: 2,
		ok: true,
		job: { company: 'Acme', role: 'Developer', resume: { name: 'cv.json', content: resume('A') } },
	});
});

test('EmailSmith can save a signature, but not read the resume', async ({ page, context, browserName }) => {
	test.skip(browserName === 'webkit', 'WebKit gives the embedded page separate storage.');
	await page.goto(JOBSMITH);
	await expect(addButton(page)).toBeEnabled();
	await addJob(page, { company: 'Acme' });
	const jobId = await page.locator('[data-job]').first().getAttribute('data-job');

	const tool = await context.newPage();
	expect(await frameBridge(tool, 'https://email.toolsmith.online')).toBe(true);
	const content = signature('S');
	expect(await ask(tool, { id: 1, type: 'save', jobId, name: 'work.json', content })).toEqual({ id: 1, ok: true });
	await expect(page.getByText('work.json')).toBeVisible();
	expect(await ask(tool, { id: 2, type: 'load', jobId })).toEqual({
		id: 2,
		ok: true,
		job: { company: 'Acme', role: 'Developer', signature: { name: 'work.json', content } },
	});
});

test('other sites cannot frame the bridge', async ({ page }) => {
	const requested: string[] = [];
	page.on('request', (request) => requested.push(request.url()));
	expect(await frameBridge(page, 'https://other.toolsmith.online')).toBe(false);
	// A refused page never asks for its scripts.
	expect(requested.filter((url) => url.startsWith(JOBSMITH))).toEqual([`${JOBSMITH}/bridge/`]);
});
