import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

async function openPublicApp(page, mode = 'native') {
  await page.route('https://nim.example.com/**', async route => {
    const url = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `http://127.0.0.1:4173${url.pathname.replace(/^\/NIM/, '')}${url.search}` }) });
  });
  await page.addInitScript(mode => {
    window.shareCalls = [];
    window.copiedText = '';
    Object.defineProperty(navigator, 'share', { configurable: true, value: async payload => {
      window.shareCalls.push(payload);
      if (mode === 'cancel') throw new DOMException('Cancelled', 'AbortError');
      if (mode === 'failure') throw new Error('Share failed');
    } });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => mode !== 'unsupported' });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async text => {
        if (mode === 'denied') throw new Error('Clipboard denied');
        window.copiedText = text;
      }
    } });
    if (mode === 'denied') Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  }, mode);
  await page.goto('https://nim.example.com/NIM/');
}

test('menu shares through the native sheet without changing saved data', async ({ page }) => {
  await openPublicApp(page);
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await page.getByRole('button', { name: 'Share NIM' }).click();
  expect(await page.evaluate(() => window.shareCalls)).toEqual([{
    title: 'NIM', text: 'Try NIM, a game of strategy.', url: 'https://nim.example.com/NIM/'
  }]);
  await expect(page.locator('#menu-feedback')).toHaveText('Shared!');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
});

for (const mode of ['unsupported', 'failure']) {
  test(`${mode} native sharing falls back to the clipboard`, async ({ page }) => {
    await openPublicApp(page, mode);
    await page.getByRole('button', { name: 'Share NIM' }).click();
    await expect(page.locator('#menu-feedback')).toHaveText('Copied to clipboard.');
    expect(await page.evaluate(() => window.copiedText)).toBe('Try NIM, a game of strategy.\nhttps://nim.example.com/NIM/');
  });
}

test('cancellation is silent and does not copy', async ({ page }) => {
  await openPublicApp(page, 'cancel');
  await page.getByRole('button', { name: 'Share NIM' }).click();
  await expect(page.locator('#menu-feedback')).toBeEmpty();
  expect(await page.evaluate(() => window.copiedText)).toBe('');
});

test('localhost does not fabricate a public app link', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Share NIM' }).click();
  await expect(page.locator('#menu-feedback')).toHaveText('Sharing is unavailable for this app or result.');
  await expect(page.locator('#menu textarea')).toBeHidden();
});

test('sharing feedback follows the selected language and theme', async ({ page }) => {
  await openPublicApp(page, 'unsupported');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Español' }).check();
  await page.getByRole('radio', { name: 'Oscuro' }).check();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.getByRole('button', { name: 'Compartir NIM' }).click();
  await expect(page.locator('#menu-feedback')).toHaveText('Copiado al portapapeles.');
  expect(await page.evaluate(() => window.copiedText)).toContain('Prueba NIM');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('manual copy remains accessible on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPublicApp(page, 'denied');
  await page.getByRole('button', { name: 'Share NIM' }).focus();
  await page.keyboard.press('Enter');
  const field = page.locator('#menu textarea');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue('Try NIM, a game of strategy.\nhttps://nim.example.com/NIM/');
  await page.getByRole('button', { name: 'Select text' }).click();
  await expect(field).toBeFocused();
  expect(await field.evaluate(el => el.selectionEnd - el.selectionStart)).toBe((await field.inputValue()).length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('only a persisted completed daily challenge exposes a result share', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 27, 12) });
  await openPublicApp(page);
  await page.getByRole('button', { name: 'Play Daily Challenge' }).click();
  await expect(page.locator('[data-action="share-result"]')).toBeHidden();
  await page.evaluate(async () => {
    const { newGame, applyMove } = await import('./game.mjs');
    const { dailyBoard, saveDailyGame, recordDailyResult } = await import('./daily.mjs');
    const date = '2026-12-27';
    let game = newGame('one', 'hard', 'player1', dailyBoard(date), false, 'last-wins');
    game.id = `daily-${date}`;
    while (game.phase === 'playing') {
      const row = game.rows.findIndex(n => n > 0);
      game = applyMove(game, row, game.rows[row]);
    }
    saveDailyGame(localStorage, date, game);
    recordDailyResult(localStorage, date, game);
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Share result' })).toBeVisible();
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await page.getByRole('button', { name: 'Share result' }).click();
  const [payload] = await page.evaluate(() => window.shareCalls);
  expect(payload.text).toMatch(/NIM Daily Challenge 2026-12-27\n(Win|Loss) - \d+ moves?\n🔥 Streak: \d+/);
  expect(payload.url).toBe('https://nim.example.com/NIM/');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
  await page.reload();
  await page.getByRole('button', { name: 'Share result' }).click();
  expect((await page.evaluate(() => window.shareCalls))[0]).toEqual(payload);
  await page.evaluate(() => localStorage.removeItem('nim-daily-challenge-stats-v1'));
  await page.getByRole('button', { name: 'Share result' }).click();
  await expect(page.locator('#result-feedback')).toHaveText('Sharing is unavailable for this app or result.');
  expect(await page.evaluate(() => window.shareCalls)).toHaveLength(1);
});

test('ordinary game results do not expose daily result sharing', async ({ page }) => {
  await openPublicApp(page);
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('[data-action="share-result"]')).toBeHidden();
});
