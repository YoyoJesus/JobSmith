import { chooseMenu, expect, openApp, test } from './helpers';

const home = 'https://jobs.toolsmith.online/';

test.describe('prerendered pages', () => {
	test.use({ javaScriptEnabled: false });

	test('includes the tracker guide and search and share metadata', async ({ page, request }) => {
		await page.goto('/');
		await expect(page).toHaveTitle('Free Job Application Tracker, CSV Export | JobSmith');
		await expect(page.locator('header p')).toHaveText('JobSmith');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Job application tracker');
		await expect(page.getByRole('heading', { name: 'How to track your job applications' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Frequently asked questions' })).toBeVisible();
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', home);
		await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Export your jobs as CSV/);
		await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', home);
		const socialImage = `${home}jobsmith-social.png`;
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', socialImage);
		await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', socialImage);
		await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
		const structuredData = await page.locator('script[type="application/ld+json"]').textContent();
		expect(JSON.parse(structuredData ?? '')).toMatchObject({
			'@type': 'WebApplication',
			name: 'JobSmith',
			url: home,
			offers: { price: 0 },
		});
		const card = await request.get(new URL(socialImage).pathname);
		expect(card.ok()).toBe(true);
		const png = await card.body();
		expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
		const example = page.getByRole('img', { name: /Example job list/ });
		await expect(example).toHaveAttribute('src', '/tracker-example.png');
		expect((await request.get('/tracker-example.png')).ok()).toBe(true);
	});

	test('advertises indexable pages and keeps the bridge out of search', async ({ page, request }) => {
		const robots = await request.get('/robots.txt');
		expect(robots.ok()).toBe(true);
		expect(await robots.text()).toContain(`Sitemap: ${home}sitemap.xml`);
		const sitemap = await request.get('/sitemap.xml');
		expect(sitemap.ok()).toBe(true);
		const xml = await sitemap.text();
		expect(xml).toContain(`<loc>${home}</loc>`);
		expect(xml).toContain(`<loc>${home}from-spreadsheet/</loc>`);
		expect(xml).not.toContain('/bridge');
		await page.goto('/bridge/');
		await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
		await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
	});

	test('links to a standalone spreadsheet migration guide without JavaScript', async ({ page }) => {
		await page.goto('/');
		const guide = page.getByRole('link', { name: 'Move from a job search spreadsheet' });
		await expect(guide).toHaveAttribute('href', '/from-spreadsheet/');
		await page.goto('/from-spreadsheet/');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Move your job search spreadsheet to JobSmith');
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${home}from-spreadsheet/`);
		await expect(page.getByText(/has no CSV import/)).toBeVisible();
		await expect(page.getByRole('link', { name: 'Open the job tracker' })).toHaveAttribute('href', '/');
	});
});

test('keeps the Toolsmith link available when the app footer is hidden', async ({ page }) => {
	await openApp(page);
	await chooseMenu(page, /Hide footer/);
	await expect(page.getByRole('contentinfo')).toBeHidden();
	const moreTools = page.getByRole('link', { name: 'More free tools' });
	await expect(moreTools).toHaveAttribute('href', 'https://www.toolsmith.online/');
	await moreTools.scrollIntoViewIfNeeded();
	await expect(moreTools).toBeInViewport();
	expect(await page.locator('html').evaluate((root) => root.scrollWidth)).toBe(
		await page.locator('html').evaluate((root) => root.clientWidth),
	);
});
