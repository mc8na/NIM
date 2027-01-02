import { test, expect } from '@playwright/test';

test('manifest describes an installable standalone app', async ({ page, request }) => {
  await page.goto('/');
  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(new URL(manifestUrl, page.url()).href)).json();
  expect(manifest).toMatchObject({
    name: 'NIM', short_name: 'NIM', display: 'standalone', start_url: './', scope: './'
  });
  expect(manifest.icons.map(icon => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
});

test('main menu provides install action and handles browser install prompt', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = () => { window.__nimInstallPromptCalled = true; };
    event.userChoice = Promise.resolve({ outcome: 'dismissed' });
    window.dispatchEvent(event);
  });
  await page.getByRole('button', { name: 'Download app' }).click();
  await expect.poll(() => page.evaluate(() => window.__nimInstallPromptCalled)).toBe(true);
});

test('offline reload uses the app shell and removes obsolete caches', async ({ page, context }) => {
  await page.route('**/', route => route.fulfill({ contentType: 'text/html', body: '<title>Setup</title>' }));
  await page.goto('/');
  await page.evaluate(async () => {
    await caches.open(`nim-shell:${new URL('.', location.href).href}:obsolete`);
  });

  await page.unroute('**/');
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const cacheNames = await page.evaluate(() => caches.keys());
  expect(cacheNames.some(name => name.endsWith(':obsolete'))).toBe(false);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: '2 Player' })).toBeVisible();
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('region', { name: 'Game board' })).toBeVisible();
});

test('daily challenge restores after an offline reload', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.getByRole('button', { name: 'Play Daily Challenge' }).click();
  await expect(page.locator('#board-screen')).toBeVisible();
  const date = await page.locator('#daily-label').textContent();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#board-screen')).toBeVisible();
  await expect(page.locator('#daily-label')).toHaveText(date);
  await expect(page.locator('#hint')).toBeHidden();
});

test('puzzle game restores after an offline reload', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.locator('[data-action="puzzles"]').click();
  await page.locator('[data-level="1"]').click();
  await expect(page.locator('#board-screen')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#board-screen')).toBeVisible();
  await expect(page.locator('#puzzle-label')).toContainText('1');
  await expect(page.locator('#hint')).toBeVisible();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result')).toBeVisible();
  await page.reload();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#undo')).toBeHidden();
});
