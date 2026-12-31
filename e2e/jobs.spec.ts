import { addButton, addJob, confirmDialog, day, expect, isPhone, notes, openApp, row, test, toList } from './helpers';

test.beforeEach(({ page }) => openApp(page));

test('checks required fields and focuses the first one', async ({ page }) => {
	await addButton(page).click();
	await expect(page.getByRole('region', { name: 'Application', exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Dates', exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Notes', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Save job' }).click();
	await expect(page.getByText('Enter a company.')).toBeVisible();
	await expect(page.getByText('Enter a role.')).toBeVisible();
	await expect(page.getByLabel('Company')).toBeFocused();
});

test('asks before losing a filled form, including with Back', async ({ page }) => {
	await addButton(page).click();
	await page.getByLabel('Company').fill('Half');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await confirmDialog(page).getByRole('button', { name: 'Cancel' }).click();
	await expect(page.getByLabel('Company')).toHaveValue('Half');
	await page.goBack();
	await expect(confirmDialog(page)).toBeVisible();
	await expect(page.getByLabel('Company')).toHaveValue('Half');
	await confirmDialog(page).getByRole('button', { name: 'Discard' }).click();
	await expect(page.getByLabel('Company')).toBeHidden();
	await expect(confirmDialog(page)).toBeHidden();
});

test('warns before reloading a filled form', async ({ page }) => {
	await addButton(page).click();
	await page.getByLabel('Company').fill('Half');
	const warning = page.waitForEvent('dialog');
	// page.reload() would wait forever once the warning is dismissed.
	await page.evaluate(() => void setTimeout(() => location.reload()));
	const dialog = await warning;
	expect(dialog.type()).toBe('beforeunload');
	await dialog.dismiss();
	await expect(page.getByLabel('Company')).toHaveValue('Half');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await confirmDialog(page).getByRole('button', { name: 'Discard' }).click();
});

test('shows a new job from the top, with focus on its heading', async ({ page }) => {
	await addJob(page, { company: 'Acme', link: 'linkedin.com/jobs/1' });
	const heading = page.getByRole('heading', { name: 'Acme, Developer' });
	await expect(heading).toBeFocused();
	await expect(heading).toBeInViewport({ ratio: 1 });
	const scrolled = () =>
		heading.evaluate((element) => {
			let total = 0;
			for (let node: Element | null = element; node; node = node.parentElement) total += node.scrollTop;
			return total;
		});
	expect(await scrolled()).toBe(0);
	await expect(page.getByRole('link', { name: /LinkedIn/ })).toHaveAttribute('href', 'https://linkedin.com/jobs/1');
});

test('lists what is due, and keeps jobs after a reload', async ({ page }) => {
	await addJob(page, { company: 'Acme', followUp: day(-1) });
	await toList(page);
	await expect(page.getByText(/^Overdue, /)).toBeVisible();
	await addJob(page, { company: 'Zed', stage: 'applied', deadline: day(3) });
	await toList(page);
	await expect(page.getByRole('button', { name: /Zed/ })).toHaveCount(1);
	await page.reload();
	await expect(row(page, 'Acme')).toBeVisible();
	await expect(row(page, 'Zed')).toBeVisible();
});

test('nothing overflows sideways', async ({ page }) => {
	await addJob(page, { company: 'Acme', followUp: day(400) });
	await toList(page);
	const overflowing = await page.evaluate(() =>
		[document.documentElement, ...document.querySelectorAll('main > div > div')].some(
			(element) => element.scrollWidth > element.clientWidth,
		),
	);
	expect(overflowing).toBe(false);
});

test('phone navigation returns to the list, also after a reload', async ({ page }) => {
	test.skip(!isPhone(page), 'Wide screens show both panels.');
	await addJob(page, { company: 'Acme' });
	await toList(page);
	await addJob(page, { company: 'Zed' });
	await page.goBack();
	await expect(row(page, 'Zed')).toBeFocused();

	await row(page, 'Zed').click();
	await page.reload();
	await row(page, 'Acme').click();
	await page.getByRole('button', { name: 'All jobs' }).click();
	await expect(row(page, 'Acme')).toBeVisible();
	await expect(notes(page)).toBeHidden();

	await row(page, 'Acme').click();
	await page.reload();
	await row(page, 'Acme').click();
	await page.getByRole('button', { name: 'Delete' }).click();
	await confirmDialog(page).getByRole('button', { name: 'Delete job' }).click();
	await expect(row(page, 'Zed')).toBeVisible();
	await expect(row(page, 'Acme')).toHaveCount(0);
	await expect(notes(page)).toBeHidden();
});
