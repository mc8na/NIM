import { test, expect } from '@playwright/test';

test('puzzle completion unlocks the next level without changing normal or daily saves', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { newGame } = await import('/game.mjs');
    const { saveGame } = await import('/storage.mjs');
    saveGame(localStorage, newGame('two'));
  });
  const normal = await page.evaluate(() => localStorage.getItem('nim-game-v1'));
  await page.locator('[data-action="puzzles"]').click();
  await expect(page.locator('[data-level="2"]')).toBeDisabled();
  await page.locator('[data-level="1"]').click();
  await expect(page.locator('#puzzle-label')).toBeVisible();
  await page.getByRole('button', { name: 'Get a hint' }).click();
  await expect(page.locator('#hint-output')).toContainText('binary');
  await page.locator('#board button:not(:disabled)').first().click();
  await page.locator('#confirm').click();
  await expect(page.locator('#winner')).toHaveText('Puzzle solved!');
  await expect(page.locator('[data-action="puzzle-next"]')).toBeVisible();
  await expect(page.locator('#undo')).toBeHidden();
  await page.locator('[data-action="puzzle-next"]').click();
  await expect(page.locator('#puzzle-label')).toContainText('Level 2');
  expect(await page.evaluate(() => localStorage.getItem('nim-game-v1'))).toBe(normal);
  expect(await page.evaluate(() => localStorage.getItem('nim-scores-v1'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('nim-daily-challenge-stats-v1'))).toBeNull();
});

test('quit preserves the puzzle and reload restores an active attempt', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action="puzzles"]').click();
  await page.locator('[data-level="1"]').click();
  await expect(page.locator('#board-screen')).toBeVisible();
  await page.reload();
  await expect(page.locator('#puzzle-label')).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await expect(page.locator('#puzzle-browser')).toBeVisible();
  await expect(page.locator('[data-level="1"]')).toContainText('Continue');
  await page.locator('[data-level="1"]').click();
  await expect(page.locator('#board-screen')).toBeVisible();
});

test('puzzle lessons are localized and resetting progress removes only puzzle data', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Español' }).check();
  await page.getByRole('button', { name: 'Atrás' }).click();
  await page.locator('[data-action="puzzles"]').click();
  await expect(page.locator('#puzzle-browser-summary')).toContainText('Completados: 0/100');
  await page.locator('[data-level="1"]').click();
  await expect(page.locator('#puzzle-label')).toContainText('Nivel 1');
  await page.getByRole('button', { name: /pista/i }).click();
  await expect(page.locator('#hint-output')).toContainText('binario');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-action="quit"]').click();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-action="reset-puzzles"]').click();
  await expect(page.locator('#puzzle-browser-feedback')).toContainText('reinició');
  expect(await page.evaluate(() => localStorage.getItem('nim-puzzle-game-v1'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('nim-scores-v1'))).toBeNull();
});

test('corrupt puzzle progress does not prevent restoring a normal game', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const { newGame } = await import('/game.mjs');
    const { saveGame } = await import('/storage.mjs');
    saveGame(localStorage, newGame('two'));
    localStorage.setItem('nim-puzzle-progress-v1', '{');
  });
  await page.reload();
  await expect(page.locator('#storage-warning')).toBeVisible();
  await expect(page.locator('#board-screen')).toBeVisible();
  await expect(page.locator('#puzzle-label')).toBeEmpty();
});

test('a stale puzzle tab cannot overwrite another tab’s selection', async ({ page, context }) => {
  await page.goto('/');
  await page.locator('[data-action="puzzles"]').click();
  await page.locator('[data-level="1"]').click();
  const second = await context.newPage();
  await second.addInitScript(() => {
    const add = window.addEventListener;
    window.addEventListener = function (type, ...args) {
      if (type !== 'storage') return add.call(this, type, ...args);
    };
  });
  await second.goto('/');
  await page.locator('#board button:not(:disabled)').first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('nim-puzzle-game-v1')).game.selectedCount)).toBe(1);
  await second.locator('#board button:not(:disabled)').first().click();
  await expect(second.locator('#board button').first()).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-puzzle-game-v1')).game.selectedCount)).toBe(1);
});

test('nonoptimal play, paired undo and retry preserve progression on a narrow screen', async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page.evaluate(async () => {
      const { puzzleByLevel } = await import('/puzzles.mjs');
      const { newGame, applyMove } = await import('/game.mjs');
      const { hardMove } = await import('/cpu.mjs');
      const { recordPuzzleResult, savePuzzleGame } = await import('/puzzle-storage.mjs');
      for (let level = 1; level <= 7; level++) {
        const puzzle = puzzleByLevel(level);
        let game = newGame('one', puzzle.difficulty, puzzle.initialTurn, puzzle.rows, true, puzzle.rule);
        while (game.phase === 'playing') {
          const move = hardMove(game.rows, () => 0, game.rule);
          game = applyMove(game, move.row, move.count);
        }
        recordPuzzleResult(localStorage, game, puzzle);
      }
      const puzzle = puzzleByLevel(8);
      const game = newGame('one', puzzle.difficulty, puzzle.initialTurn, puzzle.rows, true, puzzle.rule);
      savePuzzleGame(localStorage, puzzle, game);
      localStorage.setItem('nim-puzzle-active-v1', game.id);
    });
    await page.reload();
    await page.getByRole('button', { name: 'Get a hint' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#hint-output')).toBeVisible();
    await page.getByRole('button', { name: 'Row 3, stick 2' }).click();
    await page.locator('#confirm').click();
    await expect(page.locator('#puzzle-move-feedback')).toContainText('missed');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('nim-puzzle-game-v1')).game.history.length), { timeout: 10000 }).toBe(2);
    await page.getByRole('button', { name: 'Undo move' }).click();
    await expect(page.locator('#move-history')).toContainText('No moves yet');
    await expect(page.locator('#puzzle-move-feedback')).toBeHidden();
    await page.getByRole('button', { name: 'Row 3, stick 2' }).click();
    await page.locator('#confirm').click();
    for (let i = 0; i < 10; i++) {
      await expect.poll(() => page.evaluate(() => {
        const game = JSON.parse(localStorage.getItem('nim-puzzle-game-v1')).game;
        return (game.phase === 'finished' && !document.querySelector('#result').hidden) ||
          (game.phase === 'playing' && game.history.length > 0 && game.turn === 'player1' &&
            document.querySelector('#turn').textContent === 'Your turn');
      }), { timeout: 10000 }).toBe(true);
      if (await page.locator('#result').isVisible()) break;
      const length = await page.evaluate(() => JSON.parse(localStorage.getItem('nim-puzzle-game-v1')).game.history.length);
      await page.locator('#board button:not(:disabled)').first().click();
      await page.locator('#confirm').click();
      await expect.poll(() => page.evaluate(previous =>
        JSON.parse(localStorage.getItem('nim-puzzle-game-v1')).game.history.length > previous, length),
      { timeout: 10000 }).toBe(true);
    }
    await expect(page.locator('#result')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#puzzle-result')).toContainText('Mistakes:');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-puzzle-progress-v1')).unlockedLevel)).toBe(8);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('#hint-output')).toBeHidden();
    await expect(page.locator('#move-history')).toContainText('No moves yet');
});
