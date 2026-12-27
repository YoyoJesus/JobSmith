import {
	addJob,
	attach,
	chooseMenu,
	confirmDialog,
	day,
	download,
	expect,
	notes,
	openApp,
	resume,
	row,
	test,
	toList,
} from './helpers';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('exports, backs up, deletes and restores everything', async ({ page }) => {
	const dialog = page.getByRole('dialog', { name: 'Backup / restore' });
	const files = dialog.getByLabel('Restore a JobSmith backup');
	const json = (text: string) => ({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });

	await openApp(page);
	await addJob(page, { company: 'Caf\u00e9, Inc', notes: '=1+1' });
	await attach(page, 'A');
	await expect(page.getByText('A.json')).toBeVisible();
	await page.getByLabel('Stage').selectOption('applied');
	await expect(page.getByRole('button', { name: 'Download sent copy' })).toBeVisible();
	await attach(page, 'B');
	await expect(page.getByText('B.json')).toBeVisible();

	// Exports include an edit that autosave has not reached yet.
	await notes(page).fill('=2+2');
	const csv = await download(page, () => chooseMenu(page, /Export CSV/));
	expect(csv.name).toBe(`jobsmith-jobs-${day(0)}.csv`);
	expect(csv.text).toContain(`"Caf\u00e9, Inc",Developer,,Applied,,,${day(0)},'=2+2`);

	await toList(page);
	await expect(page.getByText('Your jobs are not backed up yet.')).toBeVisible();
	await page.getByRole('button', { name: 'Back up', exact: true }).click();
	const backup = await download(page, () => dialog.getByRole('button', { name: 'Download backup' }).click());
	expect(backup.name).toBe(`jobsmith-backup-${day(0)}.json`);
	await expect(dialog.getByText('Last backup:')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByText('not backed up yet')).toBeHidden();

	await chooseMenu(page, /Delete all data/);
	await page.keyboard.press('Escape');
	await expect(row(page, 'Caf\u00e9')).toBeVisible();
	await chooseMenu(page, /Delete all data/);
	await confirmDialog(page).getByRole('button', { name: 'Delete all data' }).click();
	await expect(page.getByText('Keep track of the jobs')).toBeVisible();
	expect(await page.evaluate(() => localStorage.length)).toBe(0);

	await addJob(page, { company: 'Other' });
	await toList(page);
	await chooseMenu(page, /Backup/);
	await files.setInputFiles(json('{"format":"jobsmith-backup","version":1,"jobs":[{}],"documents":[]}'));
	await expect(dialog.getByText('damaged')).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Replace everything' })).toBeHidden();
	await files.setInputFiles(json(backup.text));
	await expect(dialog.getByText('It contains 1 job. Your current 1 job')).toBeVisible();
	await dialog.getByRole('button', { name: 'Replace everything' }).click();
	await expect(dialog.getByText('Restored 1 job.')).toBeVisible();
	const again = await download(page, () => dialog.getByRole('button', { name: 'Download backup' }).click());
	expect(again.text).toBe(backup.text);
	await dialog.getByRole('button', { name: 'Close' }).click();
	await row(page, 'Caf\u00e9').click();
	const sent = await download(page, () => page.getByRole('button', { name: 'Download sent copy' }).click());
	expect(sent.text).toBe(resume('A'));
	expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('the menu and backup dialog work from the keyboard', async ({ page }) => {
	await openApp(page);
	const more = page.getByRole('banner').getByRole('button', { name: 'More' });
	const dialog = page.getByRole('dialog', { name: 'Backup / restore' });
	await more.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('menuitem', { name: /Hide footer/ })).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(dialog).toBeVisible();
	for (let press = 0; press < 6; press++) await page.keyboard.press('Tab');
	const escaped = await page.evaluate(() => {
		const { activeElement, body } = document;
		return activeElement !== body && !activeElement?.closest('dialog');
	});
	expect(escaped).toBe(false);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(more).toBeFocused();
});
