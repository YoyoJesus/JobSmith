import fs from 'node:fs/promises';
import { test as base, expect, type Page } from '@playwright/test';

/** Every test also fails on page errors, console errors, and requests to other sites. */
export const test = base.extend<{ watched: void }>({
	watched: [
		async ({ context, baseURL }, use) => {
			const problems: string[] = [];
			context.on('weberror', (error) => problems.push(error.error().message));
			context.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
			context.on('request', (request) => {
				const url = request.url();
				if (![baseURL ?? '', 'blob:', 'data:'].some((prefix) => url.startsWith(prefix))) problems.push(url);
			});
			await use();
			expect(problems).toEqual([]);
		},
		{ auto: true },
	],
});

export { expect };

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;
export const row = (page: Page, name: string) => page.locator('[data-job]').filter({ hasText: name });
export const addButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Add job' });
export const confirmDialog = (page: Page) => page.getByRole('alertdialog');
export const notes = (page: Page) => page.getByRole('textbox', { name: 'Notes' });

export function day(offset: number): string {
	const date = new Date();
	date.setDate(date.getDate() + offset);
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export async function openApp(page: Page) {
	await page.goto('/');
	await expect(addButton(page)).toBeEnabled();
}

interface NewJob {
	company: string;
	role?: string;
	link?: string;
	stage?: string;
	deadline?: string;
	followUp?: string;
	notes?: string;
}

export async function addJob(page: Page, job: NewJob) {
	await addButton(page).click();
	await page.getByLabel('Company').fill(job.company);
	await page.getByLabel('Role').fill(job.role ?? 'Developer');
	if (job.link) await page.getByLabel('Posting link').fill(job.link);
	if (job.stage) await page.getByLabel('Stage').selectOption(job.stage);
	if (job.deadline) await page.getByLabel('Deadline').fill(job.deadline);
	if (job.followUp) await page.getByLabel('Follow up').fill(job.followUp);
	if (job.notes) await notes(page).fill(job.notes);
	await page.getByRole('button', { name: 'Save job' }).click();
	await expect(page.getByRole('heading', { name: `${job.company}, ` })).toBeVisible();
}

/** On a phone the list and the open job are separate screens. */
export async function toList(page: Page) {
	if (isPhone(page)) await page.getByRole('button', { name: 'All jobs' }).click();
	await expect(page.locator('[data-job]').first()).toBeVisible();
}

export const saved = (page: Page) => expect(page.getByText('Saved', { exact: true }).last()).toBeVisible();

export const resume = (label: string) => `{"format":"resumesmith-backup", "label":"${label} \u00e9"}\n`;

export const signature = (label: string) => `{"format":"emailsmith-signature", "label":"${label}"}\n`;

export async function attach(
	page: Page,
	label: string,
	content = resume(label),
	tool: 'resume' | 'signature' = 'resume',
) {
	const file = { name: `${label}.json`, mimeType: 'application/json', buffer: Buffer.from(content) };
	await page
		.locator('section input[type=file]')
		.nth(tool === 'resume' ? 0 : 1)
		.setInputFiles(file);
}

export async function download(page: Page, action: () => Promise<unknown>) {
	const [file] = await Promise.all([page.waitForEvent('download'), action()]);
	return { name: file.suggestedFilename(), text: await fs.readFile(await file.path(), 'utf8') };
}

export async function chooseMenu(page: Page, name: RegExp) {
	await page.getByRole('banner').getByRole('button', { name: 'More' }).click();
	await page.getByRole('menuitem', { name }).click();
}

/** Makes IndexedDB writes fail until the returned function is called. */
export async function breakStorage(page: Page) {
	await page.evaluate(() => {
		const { put } = IDBObjectStore.prototype;
		IDBObjectStore.prototype.put = () => {
			throw new DOMException('full', 'QuotaExceededError');
		};
		addEventListener('repair-storage', () => (IDBObjectStore.prototype.put = put), { once: true });
	});
	return () => page.evaluate(() => dispatchEvent(new Event('repair-storage')));
}
