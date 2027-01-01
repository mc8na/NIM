import { test, expect } from '@playwright/test';

test('daily challenge continues, supports paired undo, and never exposes hints or rematch', async ({ page }) => {
  test.setTimeout(60000);
  await page.clock.install({ time: new Date(2024, 1, 29, 12) });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Play Daily Challenge' })).toBeVisible();
  await page.getByRole('radio', { name: 'Last stick wins' }).check();
  await page.getByRole('button', { name: 'Play Daily Challenge' }).click();
  await expect(page.locator('#daily-label')).toContainText('2024-02-29');
  await expect(page.locator('#hint')).toBeHidden();
  await page.locator('#hint').evaluate(element => element.click());
  await expect(page.locator('#hint-output')).toBeHidden();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('nim-daily-game-v1:2024-02-29')).game.history.length)).toBe(2);
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.locator('#move-history')).toContainText('No moves yet');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await expect(page.getByRole('button', { name: /Continue Daily Challenge/ })).toBeVisible();
  await page.getByRole('button', { name: /Continue Daily Challenge/ }).click();
  await expect(page.locator('#board-screen')).toBeVisible();
  await page.reload();
  await expect(page.locator('#hint')).toBeHidden();
  await expect(page.locator('#game-rule-label')).toContainText('Last stick wins');
  for (let turn = 0; turn < 10; turn++) {
    await expect.poll(async () => await page.locator('#result').isVisible() ||
      (await page.locator('#turn').textContent()) === 'Your turn', { timeout: 10000 }).toBe(true);
    if (await page.locator('#result').isVisible()) break;
    const historyLength = await page.evaluate(() => JSON.parse(localStorage.getItem('nim-daily-game-v1:2024-02-29')).game.history.length);
    const first = page.locator('#board button:not(:disabled)').first();
    await first.click();
    await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
    await expect.poll(() => page.evaluate(length => {
      const saved = JSON.parse(localStorage.getItem('nim-daily-game-v1:2024-02-29')).game;
      return saved.history.length > length && (saved.phase === 'finished' || saved.turn === 'player1');
    }, historyLength), { timeout: 10000 }).toBe(true);
  }
  await expect(page.locator('#result')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#undo')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Rematch' })).toBeHidden();
  await expect(page.locator('#result-score')).toContainText('Current streak:');
  await page.getByRole('button', { name: 'Main menu', exact: true }).click();
  await expect(page.getByRole('button', { name: "View Today's Result" })).toBeVisible();
  await page.getByRole('button', { name: "View Today's Result" }).click();
  await expect(page.locator('#result')).toBeVisible();
  await page.reload();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#hint-output')).toBeHidden();
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('nim-daily-challenge-stats-v1')));
  expect(stats.wins + stats.losses).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('nim-scores-v1'))).toBeNull();
});

test('daily streak expires on a later local date and translations remain available', async ({ page }) => {
  await page.clock.install({ time: new Date(2025, 0, 1, 12) });
  await page.goto('/');
  await page.evaluate(async () => {
    const { newGame, applyMove } = await import('/game.mjs');
    const { dailyBoard, recordDailyResult } = await import('/daily.mjs');
    const date = '2025-01-01';
    let game = newGame('one', 'hard', 'player1', dailyBoard(date), false, 'last-wins');
    game.id = `daily-${date}`;
    while (game.phase === 'playing') {
      const row = game.rows.findIndex(n => n > 0);
      game = applyMove(game, row, game.rows[row]);
    }
    if (game.winner !== 'player1') {
      game.rule = 'last-loses';
      game.winner = 'player1';
    }
    recordDailyResult(localStorage, date, game);
  });
  await page.reload();
  await expect(page.locator('#daily-score')).toContainText('Current streak: 1');
  await page.clock.setFixedTime(new Date(2025, 0, 3, 12));
  await page.reload();
  await expect(page.locator('#daily-score')).toContainText('Current streak: 0');
  await expect(page.locator('#daily-score')).toContainText('Longest streak: 1');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Español' }).check();
  await page.getByRole('radio', { name: 'Oscuro' }).check();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await expect(page.getByRole('button', { name: 'Jugar al desafío diario' })).toBeVisible();
});

test('a stale tab cannot replace another tab’s daily move', async ({ page, context }) => {
    await page.clock.install({ time: new Date(2024, 1, 29, 12) });
    await page.goto('/');
    await page.getByRole('button', { name: 'Play Daily Challenge' }).click();
    await expect(page.locator('#board-screen')).toBeVisible();
    const second = await context.newPage();
    await second.clock.install({ time: new Date(2024, 1, 29, 12) });
    await second.addInitScript(() => {
      const add = window.addEventListener;
      window.addEventListener = function (type, ...args) {
        if (type !== 'storage') return add.call(this, type, ...args);
      };
    });
    await second.goto('/');
    await expect(second.locator('#board-screen')).toBeVisible();
    await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('nim-daily-game-v1:2024-02-29')).game.selectedRow)).toBe(0);
    await second.getByRole('button', { name: 'Row 2, stick 1' }).click();
    await expect(second.getByRole('button', { name: 'Row 1, stick 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-daily-game-v1:2024-02-29')).game.selectedRow)).toBe(0);
});

test('a failed final game save cannot credit a daily result', async ({ page }) => {
    await page.clock.install({ time: new Date(2024, 1, 29, 12) });
    await page.goto('/');
    await page.evaluate(async () => {
      const { newGame, applyMove } = await import('/game.mjs');
      const { dailyBoard, saveDailyGame, DAILY_ACTIVE_KEY } = await import('/daily.mjs');
      const date = '2024-02-29';
      let game = newGame('one', 'hard', 'player1', dailyBoard(date), false, 'last-wins');
      game.id = `daily-${date}`;
      while (game.rows.reduce((sum, n) => sum + n, 0) > 1) {
        game = applyMove(game, game.rows.findIndex(n => n > 0), 1);
      }
      saveDailyGame(localStorage, date, game);
      localStorage.setItem(DAILY_ACTIVE_KEY, date);
    });
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('nim-daily-game-v1:') && JSON.parse(value).game.phase === 'finished') {
          throw new DOMException('Storage full', 'QuotaExceededError');
        }
        return set.call(this, key, value);
      };
    });
    await page.reload();
    await page.locator('#board button:not(:disabled)').first().click();
    await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
    await expect(page.locator('#storage-warning')).toBeVisible();
    await expect(page.locator('#result')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('nim-daily-challenge-stats-v1'))).toBeNull();
});
