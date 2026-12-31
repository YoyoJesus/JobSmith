import {
	addButton,
	addJob,
	attach,
	breakStorage,
	confirmDialog,
	download,
	expect,
	isPhone,
	notes,
	openApp,
	resume,
	row,
	saved,
	signature,
	test,
	toList,
} from './helpers';

test.beforeEach(async ({ page }) => {
	await openApp(page);
	await addJob(page, { company: 'Acme' });
});

test('keeps an edit when switching jobs right away', async ({ page }) => {
	await toList(page);
	await addJob(page, { company: 'Zed' });
	await notes(page).fill('quick note');
	await toList(page);
	await row(page, 'Acme').click();
	await expect(notes(page)).toHaveValue('');
	await toList(page);
	await row(page, 'Zed').click();
	await expect(notes(page)).toHaveValue('quick note');
});

test('keeps an edit when the tab closes right away', async ({ page, context }) => {
	await notes(page).fill('typed, then closed');
	await page.close({ runBeforeUnload: true });
	const next = await context.newPage();
	await openApp(next);
	await row(next, 'Acme').click();
	await expect(notes(next)).toHaveValue('typed, then closed');
});

test('does not rewrite text while it is being typed', async ({ page }) => {
	const [company, link] = [page.getByLabel('Company'), page.getByLabel('Posting link')];
	await link.pressSequentially('linkedin.com');
	await saved(page);
	await page.waitForTimeout(500);
	await link.pressSequentially('/jobs/7');
	await expect(link).toHaveValue('linkedin.com/jobs/7');
	await company.fill('Acme ');
	await page.waitForTimeout(600);
	await company.pressSequentially('Corp');
	await expect(company).toHaveValue('Acme Corp');
	await expect(page.getByRole('heading', { name: 'Acme Corp, ' })).toBeVisible();
});

test('saves everything except an invalid field', async ({ page }) => {
	await page.getByLabel('Company').fill('');
	await notes(page).fill('kept');
	await expect(page.getByText('Saved, except the fields marked above.')).toBeVisible();
	await page.reload();
	await row(page, 'Acme').click();
	await expect(notes(page)).toHaveValue('kept');
});

test('a mistyped year does not make the job disappear', async ({ page }) => {
	await page.getByLabel('Deadline').focus();
	await page.keyboard.type('010420277');
	await page.waitForTimeout(600);
	await page.reload();
	await expect(row(page, 'Acme')).toBeVisible();
	await expect(page.getByText('could not be read')).toBeHidden();
});

test('keeps the resume that was sent', async ({ page }) => {
	await attach(page, 'wrong', '{"format":"other"}');
	await expect(page.getByText('not a ResumeSmith backup')).toBeVisible();
	await attach(page, 'A');
	await expect(page.getByText('A.json')).toBeVisible();
	await page.getByLabel('Stage').selectOption('applied');
	const sentCopy = page.getByRole('button', { name: 'Download sent copy' });
	await expect(sentCopy).toBeVisible();
	await expect(page.getByLabel('Applied', { exact: true })).not.toHaveValue('');
	await attach(page, 'B');
	await expect(page.getByText('B.json')).toBeVisible();
	expect(await download(page, () => sentCopy.click())).toEqual({ name: 'A.json', text: resume('A') });
	const current = page.getByRole('button', { name: 'Download current resume' });
	expect(await download(page, () => current.click())).toEqual({ name: 'B.json', text: resume('B') });

	const replace = page.getByRole('button', { name: 'Save current resume as sent copy' });
	await replace.click();
	await confirmDialog(page).getByRole('button', { name: 'Replace' }).click();
	await expect(replace).toBeHidden();
	expect((await download(page, () => sentCopy.click())).text).toBe(resume('B'));
});

test('a cleared applied date stays cleared at the next stage', async ({ page }) => {
	const applied = page.getByLabel('Applied', { exact: true });
	await page.getByLabel('Stage').selectOption('applied');
	await expect(applied).not.toHaveValue('');
	await applied.fill('');
	await page.getByLabel('Stage').selectOption('interview');
	await saved(page);
	await expect(applied).toHaveValue('');
});

test('arrow keys can pass Applied without locking a resume', async ({ page, browserName }) => {
	test.skip(browserName === 'webkit', 'Arrow keys open the list in WebKit instead of changing it.');
	await attach(page, 'A');
	await expect(page.getByText('A.json')).toBeVisible();
	const stage = page.getByLabel('Stage');
	await stage.focus();
	for (let press = 0; press < 5; press++) await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Tab');
	await saved(page);
	await expect(stage).toHaveValue('closed');
	await expect(page.getByText('None yet.')).toBeVisible();
	await expect(page.getByLabel('Applied', { exact: true })).toHaveValue('');
});

test('asks before losing text that could not be saved', async ({ page }) => {
	const repair = await breakStorage(page);
	await notes(page).fill('precious');
	await expect(page.getByText('Could not save. Your text is still here.')).toBeVisible();

	await addButton(page).click();
	await expect(confirmDialog(page)).toContainText('Discard your changes?');
	await confirmDialog(page).getByRole('button', { name: 'Cancel' }).click();
	for (let attempt = 0; attempt < 2; attempt++) {
		await page.goBack();
		await expect(confirmDialog(page)).toBeVisible();
		await expect(notes(page)).toHaveValue('precious');
		await confirmDialog(page).getByRole('button', { name: 'Cancel' }).click();
	}
	await repair();
	await page.getByRole('button', { name: 'Try again' }).click();
	await saved(page);

	const repairAgain = await breakStorage(page);
	await notes(page).fill('unwanted');
	await expect(page.getByText('Could not save. Your text is still here.')).toBeVisible();
	await page.goBack();
	await expect(confirmDialog(page)).toBeVisible();
	await repairAgain();
	await confirmDialog(page).getByRole('button', { name: 'Discard' }).click();
	await expect(notes(page)).toBeHidden();
	await row(page, 'Acme').click();
	await expect(notes(page)).toHaveValue('precious');
});

test('warns before a reload after a failed save, and recovers the text', async ({ page }) => {
	await breakStorage(page);
	await notes(page).fill('precious');
	await expect(page.getByText('Could not save. Your text is still here.')).toBeVisible();
	const types: string[] = [];
	page.on('dialog', async (dialog) => {
		types.push(dialog.type());
		await dialog.accept();
	});
	await page.reload();
	expect(types).toEqual(['beforeunload']);
	await row(page, 'Acme').click();
	await expect(notes(page)).toHaveValue('precious');
});

test('two tabs stay in step, and a deleted job stays deleted', async ({ page, context }) => {
	const other = await context.newPage();
	await openApp(other);
	await row(other, 'Acme').click();
	await notes(other).fill('from the other tab');
	await expect(notes(page)).toHaveValue('from the other tab');

	await other.getByRole('button', { name: 'Delete' }).click();
	await confirmDialog(other).getByRole('button', { name: 'Delete job' }).click();
	await expect(page.getByText('deleted in another tab')).toBeVisible();
	await notes(page).fill('typed too late');
	await page.waitForTimeout(600);
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(notes(page)).toBeHidden();
	await page.reload();
	await expect(page.getByText('Keep track of the jobs')).toBeVisible();
});

test('text typed while a job was deleted is saved if the job comes back', async ({ page, context }) => {
	const other = await context.newPage();
	await openApp(other);
	await other.getByRole('banner').getByRole('button', { name: 'More' }).click();
	await other.getByRole('menuitem', { name: /Backup/ }).click();
	const backup = await download(other, () => other.getByRole('button', { name: 'Download backup' }).click());
	await other.keyboard.press('Escape');
	await row(other, 'Acme').click();
	await other.getByRole('button', { name: 'Delete' }).click();
	await confirmDialog(other).getByRole('button', { name: 'Delete job' }).click();
	await expect(page.getByText('deleted in another tab')).toBeVisible();
	await notes(page).fill('typed in between');

	await other.getByRole('banner').getByRole('button', { name: 'More' }).click();
	await other.getByRole('menuitem', { name: /Backup/ }).click();
	const file = { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup.text) };
	await other.getByLabel('Restore a JobSmith backup').setInputFiles(file);
	await other.getByRole('button', { name: 'Replace everything' }).click();
	await expect(page.getByText('deleted in another tab')).toBeHidden();
	await saved(page);
	await page.reload();
	await row(page, 'Acme').click();
	await expect(notes(page)).toHaveValue('typed in between');
});

test('deleting a job returns to the list', async ({ page }) => {
	await page.getByRole('button', { name: 'Delete' }).click();
	await page.keyboard.press('Escape');
	await expect(notes(page)).toBeVisible();
	await page.getByRole('button', { name: 'Delete' }).click();
	await confirmDialog(page).getByRole('button', { name: 'Delete job' }).click();
	await expect(page.getByText('Keep track of the jobs')).toBeVisible();
	if (!isPhone(page)) await expect(page.getByText('Select a job to see its details.')).toBeVisible();
});

test('links to each tool with the job in the fragment', async ({ page }) => {
	const jobId = await page.locator('[data-job]').first().getAttribute('data-job');
	for (const [name, origin] of [
		['ResumeSmith', 'https://resume.toolsmith.online'],
		['EmailSmith', 'https://email.toolsmith.online'],
	]) {
		const link = page.getByRole('link', { name: `Edit in ${name}` });
		await expect(link).toHaveAttribute('href', `${origin}/#job=${jobId}`);
		await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
	}
});

test('keeps an email signature beside the resume', async ({ page }) => {
	await attach(page, 'wrong', resume('A'), 'signature');
	await expect(page.getByText('not an EmailSmith signature')).toBeVisible();
	await attach(page, 'S', signature('S'), 'signature');
	await expect(page.getByText('S.json')).toBeVisible();
	await page.getByLabel('Stage').selectOption('applied');
	await saved(page);
	// A signature alone must not become the sent resume.
	await expect(page.getByRole('button', { name: 'Download sent copy' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'Attach ResumeSmith backup' })).toBeVisible();
	const current = page.getByRole('button', { name: 'Download email signature' });
	expect(await download(page, () => current.click())).toEqual({ name: 'S.json', text: signature('S') });
	await expect(page.getByRole('button', { name: 'Replace email signature' })).toBeVisible();
});
