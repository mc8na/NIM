import { test, expect } from '@playwright/test';

test('one-player setup combines board, difficulty and turn order with defaults', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await expect(page.getByRole('radio', { name: /Classic/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Easy' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Play first' })).toBeChecked();
  await page.getByRole('radio', { name: /Short/ }).check();
  await page.getByRole('radio', { name: 'Hard' }).check();
  await page.getByRole('radio', { name: 'Play second' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')));
  expect(saved.initialRows).toEqual([1, 3, 5]);
  expect(saved.difficulty).toBe('hard');
  expect(saved.initialTurn).toBe('cpu');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: '1 Player' }).click();
  await expect(page.getByRole('radio', { name: /Classic/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Easy' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Play first' })).toBeChecked();
});

test('one-player labels use You and Your turn while two-player labels stay unchanged', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('#turn')).toHaveText('Your turn');
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.getByRole('heading', { name: 'CPU wins!' })).toBeVisible();
  await expect(page.locator('#result-mode')).toHaveText('1 Player');
  await expect(page.locator('#result-score')).toHaveText(
    'Total wins: You - 0 · CPU - 1\nCurrent win streak: CPU - 1\nLongest win streak: You - 0 · CPU - 1'
  );
  await expect(page.locator('.turn-status')).toBeHidden();
  await expect(page.getByRole('complementary', { name: 'Move history' })).toContainText('You removed');
});

test('legacy rematches require choosing an unknown starting player', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('nim-game-v1', JSON.stringify({
      version: 2, mode: 'one', difficulty: 'hard', initialRows: [1], rows: [0],
      turn: 'cpu', selectedRow: null, selectedCount: 0, phase: 'finished', winner: 'player1'
    }));
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'You win!' })).toBeVisible();
  await page.getByRole('button', { name: 'Rematch' }).click();
  await expect(page.getByRole('radio', { name: 'Hard' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Play first' })).not.toBeChecked();
  await expect(page.getByRole('radio', { name: 'Play second' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('region', { name: 'Board settings' })).toBeVisible();
  await page.getByRole('radio', { name: 'Play second' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')));
  expect(saved.initialTurn).toBe('cpu');
  expect(saved.initialRows).toEqual([1]);
  expect(saved.difficulty).toBe('hard');
});

test('selection jumps to any stick, then restricts interaction to the boundary with hover cues', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  const row = page.getByRole('group', { name: 'Row 4', exact: true });
  await expect(row.getByText('Row 4', { exact: true })).toBeVisible();
  const rightmost = row.getByRole('button', { name: 'Row 4, stick 7' });
  const next = row.getByRole('button', { name: 'Row 4, stick 6' });
  const otherRow = page.getByRole('button', { name: 'Row 3, stick 5' });
  const leftmost = row.getByRole('button', { name: 'Row 4, stick 1' });
  const clear = page.getByRole('button', { name: 'Clear selection' });
  await expect(clear).toBeDisabled();
  await page.mouse.move(0, 0);
  await expect(rightmost).toBeEnabled();
  await expect(next).toBeEnabled();
  await expect(rightmost).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await next.hover();
  await expect(next).toHaveCSS('background-color', 'rgb(220, 234, 249)');
  await expect(rightmost).toHaveCSS('background-color', 'rgb(220, 234, 249)');
  await expect(leftmost).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(otherRow).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await otherRow.hover();
  await expect(next).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(rightmost).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await next.click();
  await expect(row.locator('.selected')).toHaveCount(2);
  await expect(next).toBeEnabled();
  await expect(rightmost).toBeDisabled();
  await expect(otherRow).toBeDisabled();
  await expect(leftmost).toBeDisabled();
  await leftmost.hover();
  await expect(leftmost).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const extension = row.getByRole('button', { name: 'Row 4, stick 5' });
  await expect(extension).toBeEnabled();
  await extension.hover();
  await expect(extension).toHaveCSS('background-color', 'rgb(220, 234, 249)');
  await expect(next).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(rightmost).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(leftmost).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await extension.click();
  await expect(row.locator('.selected')).toHaveCount(3);
  await extension.click();
  await expect(row.locator('.selected')).toHaveCount(2);
  await expect(next).toHaveCSS('border-top-width', '2px');
  await expect(rightmost).toHaveCSS('border-top-width', '2px');
  await clear.focus();
  await page.keyboard.press('Enter');
  await expect(row.locator('.selected')).toHaveCount(0);
  await expect(clear).toBeDisabled();
  await expect(page.getByRole('region', { name: 'Game board' })).toBeFocused();
  await expect(otherRow).toBeEnabled();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).selectedCount)).toBe(0);
  await page.reload();
  await expect(row.locator('.selected')).toHaveCount(0);
});

test('turn details follow selection state without stale clear or move messages', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  const detail = page.locator('#game-feedback');
  await expect(detail).toHaveText('');
  await expect(page.locator('#board-help')).toHaveCount(0);
  await expect(page.locator('.board-actions').getByRole('button')).toHaveText([
    '\u{1F4A1} Get a hint', 'Clear selection', 'End turn \u2192'
  ]);
  await expect(page.locator('.tool-actions').getByRole('button')).toHaveText(['Undo move', 'Quit game']);
  const actionBoxes = await page.locator('.board-actions button, .tool-actions button')
    .evaluateAll(buttons => buttons.map(button => {
      const { x, y } = button.getBoundingClientRect();
      return { x, y };
    }));
  expect(actionBoxes[0].y).toBe(actionBoxes[1].y);
  expect(actionBoxes[1].y).toBe(actionBoxes[2].y);
  expect(actionBoxes[0].x).toBeLessThan(actionBoxes[1].x);
  expect(actionBoxes[1].x).toBeLessThan(actionBoxes[2].x);
  expect(actionBoxes[3].y).toBe(actionBoxes[4].y);
  expect(actionBoxes[3].y).toBeGreaterThan(actionBoxes[0].y);
  expect(actionBoxes[3].x).toBeLessThan(actionBoxes[4].x);
  await page.getByRole('button', { name: 'Row 4, stick 5' }).click();
  await expect(detail).toHaveText('3 sticks selected in row 4');
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(detail).toHaveText('');
  await page.getByRole('button', { name: 'Row 3, stick 5' }).click();
  await expect(detail).toHaveText('1 stick selected in row 3');
  await page.reload();
  await expect(detail).toHaveText('1 stick selected in row 3');
  await page.getByRole('button', { name: 'Row 3, stick 5' }).click();
  await expect(detail).toHaveText('');
  await page.getByRole('button', { name: 'Row 3, stick 4' }).click();
  await expect(detail).toHaveText('2 sticks selected in row 3');
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 2');
  await expect(detail).toHaveText('');
  await expect(page.locator('#move-history')).toContainText('Player 1 removed 2 sticks from row 3.');
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 1');
  await expect(detail).toHaveText('');
});

test('Classic edge sticks retain selection borders and unclipped keyboard focus', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  const left = page.getByRole('button', { name: 'Row 4, stick 1' });
  const right = page.getByRole('button', { name: 'Row 4, stick 7' });
  await left.focus();
  await page.keyboard.press('Space');
  await expect(left).toHaveCSS('border-left-width', '2px');
  await expect(right).toHaveCSS('border-right-width', '2px');
  const focusIsInside = button => {
    const bounds = button.getBoundingClientRect();
    const track = button.parentElement.getBoundingClientRect();
    const style = getComputedStyle(button);
    const outside = Math.max(0, parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth));
    return bounds.left - outside >= track.left && bounds.right + outside <= track.right;
  };
  await expect(left).toHaveCSS('outline-style', 'solid');
  expect(await left.evaluate(focusIsInside)).toBe(true);
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await right.focus();
  await page.keyboard.press('Space');
  await expect(right).toHaveCSS('outline-style', 'solid');
  expect(await right.evaluate(focusIsInside)).toBe(true);
});

test('CPU visibly selects sticks before ending its turn', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.addInitScript(() => { Math.random = () => 0.99; });
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('3');
  await page.getByRole('radio', { name: 'Play second' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  const endTurn = page.getByRole('button', { name: 'Remove selected sticks and end turn' });
  await expect(endTurn).toBeDisabled();
  await endTurn.evaluate(button => button.click());
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).history)).toEqual([]);
  const row = page.getByRole('group', { name: 'Row 1', exact: true });
  await expect(row.locator('.selected')).toHaveCount(0);
  await page.clock.runFor(400);
  await expect(row.getByRole('button', { name: 'Row 1, stick 3' })).toHaveClass(/selected/);
  await expect(page.locator('#game-feedback')).toHaveText('Selecting 1 stick from row 1...');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).selectedCount)).toBe(0);
  await page.clock.runFor(400);
  await expect(row.locator('.selected')).toHaveCount(3);
  await expect(page.locator('#game-feedback')).toHaveText('Selecting 3 sticks from row 1...');
  await expect(row.locator('.removed')).toHaveCount(0);
  await page.clock.runFor(700);
  await expect(endTurn).toBeDisabled();
  await expect(endTurn).not.toHaveClass(/cpu-confirm/);
  await expect(page.locator('#game-feedback')).toHaveText('Removing 3 sticks from row 1...');
  await page.clock.runFor(400);
  await expect(page.getByRole('heading', { name: 'You win!' })).toBeVisible();
  await expect(page.locator('.turn-status')).toBeHidden();
  await page.getByRole('button', { name: 'Rematch' }).click();
  const rematch = await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')));
  expect(rematch.initialTurn).toBe('cpu');
  expect(rematch.initialRows).toEqual([3]);
});

test('CPU selections scroll into view on wide boards', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 640 });
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.addInitScript(() => { Math.random = () => 0.99; });
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('12');
  await page.getByRole('radio', { name: 'Play second' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.clock.runFor(400);
  const board = page.getByRole('group', { name: 'Sticks' });
  const stick = page.getByRole('button', { name: 'Row 1, stick 12' });
  await expect(stick).toHaveClass(/selected/);
  expect(await board.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  const boardBox = await board.boundingBox();
  const stickBox = await stick.boundingBox();
  expect(stickBox.x + stickBox.width).toBeLessThanOrEqual(boardBox.x + boardBox.width);
});

test('setup starts with board selection and Statistics clearly label both modes', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '1 Player' })).toBeVisible();
  await expect(page.locator('#score-one')).toHaveText(
    'Total wins: You - 0 · CPU - 0\nCurrent win streak: N/A\nLongest win streak: You - 0 · CPU - 0'
  );
  await expect(page.getByRole('heading', { name: '2 Player' })).toBeVisible();
  await expect(page.locator('#score-two')).toHaveText(
    'Total wins: Player 1 - 0 · Player 2 - 0\nCurrent win streak: N/A\nLongest win streak: Player 1 - 0 · Player 2 - 0'
  );
  await expect(page.getByRole('button', { name: 'Reset statistics' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Download app' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Learning mode/ })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Main menu' }).getByText('Board settings')).toHaveCount(0);
  await page.getByRole('button', { name: '1 Player' }).click();
  await expect(page.getByRole('region', { name: 'Board settings' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Difficulty' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Turn order' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeVisible();
});

test('hints are available for legacy games with learning mode disabled', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('nim-game-v1', JSON.stringify({
      version: 1, mode: 'two', difficulty: null, rows: [1, 3, 5, 7],
      turn: 'player1', selectedRow: null, selectedCount: 0, phase: 'playing', winner: null
    }));
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Get a hint' })).toBeEnabled();
  await page.getByRole('button', { name: 'Get a hint' }).click();
  await expect(page.locator('#hint-output')).toContainText('Try taking');
});

test('custom boards restore a selection and the next turn', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('2');
  await page.getByLabel('Row 1 sticks').fill('13');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('region', { name: 'Board settings' })).toBeVisible();
  await page.getByLabel('Row 1 sticks').fill('2');
  await page.getByLabel('Row 2 sticks').fill('3');
  await page.getByRole('button', { name: 'Start game' }).click();

  const row = page.getByRole('group', { name: 'Row 2', exact: true });
  const stick = row.getByRole('button', { name: 'Row 2, stick 3' });
  await stick.click();
  await page.reload();
  await expect(stick).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#game-feedback')).toHaveText('');
  await expect(page.locator('#move-history')).toContainText('Player 1 removed 1 stick from row 2.');
  await page.reload();
  await expect(page.locator('#turn')).toHaveText('Player 2');
  await expect(row.locator('button.removed')).toHaveCount(1);
});

test('preset and custom board choices are applied and displayed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await expect(page.getByRole('radio', { name: /Classic/ })).toBeChecked();
  await page.getByRole('radio', { name: /Short/ }).check();
  await expect(page.getByLabel('Number of rows')).toBeHidden();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('group', { name: 'Row 3', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Row 4', exact: true })).toHaveCount(0);
  await expect(page.locator('#game-board-label')).toHaveText('Board: Short (1, 3, 5)');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();

  await page.getByRole('button', { name: '2 Player' }).click();
  await expect(page.getByRole('radio', { name: /Short/ })).toBeChecked();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('2');
  await page.getByLabel('Row 1 sticks').fill('4');
  await page.getByLabel('Row 2 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: '2 Player' }).click();
  await expect(page.getByRole('radio', { name: /Custom/ })).toBeChecked();
  await expect(page.getByLabel('Row 1 sticks')).toHaveValue('4');
  await expect(page.getByLabel('Row 2 sticks')).toHaveValue('1');
});

test('mixed-parity rows stay centered and animate only after confirmation, including undo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('2');
  await page.getByLabel('Row 1 sticks').fill('4');
  await page.getByLabel('Row 2 sticks').fill('5');
  await page.getByRole('button', { name: 'Start game' }).click();
  const first = page.getByRole('button', { name: 'Row 2, stick 1' });
  const centered = () => page.locator('.row-sticks').evaluateAll(tracks => tracks.every(track => {
    const sticks = [...track.querySelectorAll('button:not(.removed)')];
    if (!sticks.length) return true;
    const left = sticks[0].getBoundingClientRect().left;
    const right = sticks.at(-1).getBoundingClientRect().right;
    const bounds = track.getBoundingClientRect();
    return Math.abs((left + right) / 2 - (bounds.left + bounds.right) / 2) < 0.5;
  }));
  expect(await centered()).toBe(true);
  const initialX = (await first.boundingBox()).x;
  await page.getByRole('button', { name: 'Row 2, stick 4' }).click();
  expect((await first.boundingBox()).x).toBe(initialX);
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).evaluate(button => {
    button.click();
    for (const animation of document.querySelector('#board').getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = 0;
    }
  });
  expect((await first.boundingBox()).x).toBeCloseTo(initialX, 1);
  await first.evaluate(button => {
    const [animation] = button.getAnimations();
    if (!animation) throw new Error('Expected a recentering animation');
    animation.currentTime = 120;
  });
  const halfwayX = (await first.boundingBox()).x;
  expect(halfwayX).toBeGreaterThan(initialX);
  expect(halfwayX).toBeLessThan(initialX + 44);
  await page.locator('#board').evaluate(board => {
    for (const animation of board.getAnimations({ subtree: true })) animation.finish();
  });
  expect((await first.boundingBox()).x).toBeCloseTo(initialX + 44, 1);
  expect(await centered()).toBe(true);
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect.poll(centered).toBe(true);
  expect((await first.boundingBox()).x).toBeCloseTo(initialX, 1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(first).toHaveCSS('transition-duration', '0s');
  await page.getByRole('button', { name: 'Row 2, stick 2' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  expect(await centered()).toBe(true);
  await page.reload();
  expect(await centered()).toBe(true);
});

test('former Quick saves restore as Custom without losing the board or selection', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('3');
  for (let row = 1; row <= 3; row++) {
    await page.getByLabel(`Row ${row} sticks`).fill(String(row));
  }
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 3, stick 2' }).click();
  await page.reload();
  await expect(page.locator('#game-board-label')).toHaveText('Board: Custom (1, 2, 3)');
  await expect(page.locator('#board .selected')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 2');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).rows)).toEqual([1, 2, 1]);
});

test('medium difficulty is selectable and starts a CPU game', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: 'Medium' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('#turn')).toHaveText('Your turn');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).difficulty))
    .toBe('medium');
});

test('hints explain a move without applying it and remain available after refresh', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Get a hint' })).toBeHidden();
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('2');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByLabel('Row 2 sticks').fill('2');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Get a hint' }).click();
  await expect(page.locator('#hint-output')).toHaveText(
    /Try taking 2 sticks from row 2\..*odd number of one-stick rows/
  );
  await expect(page.getByRole('button', { name: 'Row 2, stick 2' }))
    .toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Get a hint' })).toBeVisible();
});

test('last-stick-wins changes the result and remains clearly displayed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Last stick wins' }).check();
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('#game-rule-label')).toHaveText('Rule: Last stick wins');
  await page.getByRole('button', { name: 'Get a hint' }).click();
  await expect(page.locator('#hint-output')).toContainText('nim-sum zero');
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.getByRole('heading', { name: 'Player 1 wins!' })).toBeVisible();
  await expect(page.locator('#result-rule-label')).toHaveText('Rule: Last stick wins');
  await page.reload();
  await expect(page.locator('#result-rule-label')).toHaveText('Rule: Last stick wins');
  await expect(page.locator('input[name="game-rule"][value="last-wins"]')).toBeChecked();
});

test('scores persist, avoid duplicate credits, support rematches, and reset', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result-mode')).toHaveText('2 Player');
  await expect(page.locator('#result-score')).toHaveText(
    'Total wins: Player 1 - 0 · Player 2 - 1\nCurrent win streak: Player 2 - 1\nLongest win streak: Player 1 - 0 · Player 2 - 1'
  );
  await page.reload();
  await expect(page.locator('#result-score')).toHaveText(
    'Total wins: Player 1 - 0 · Player 2 - 1\nCurrent win streak: Player 2 - 1\nLongest win streak: Player 1 - 0 · Player 2 - 1'
  );
  await page.getByRole('button', { name: 'Rematch' }).click();
  await expect(page.getByRole('button', { name: 'Row 1, stick 1' })).toBeVisible();
  await expect(page.locator('#turn')).toHaveText('Player 1');
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result-score')).toContainText('Current win streak: Player 2 - 2');
  await page.reload();
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.locator('#score-two')).toContainText('Longest win streak: Player 1 - 0 · Player 2 - 1');
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(page.locator('#score-two')).toContainText('Total wins: Player 1 - 0 · Player 2 - 2');
  await expect(page.getByRole('button', { name: 'Reset statistics' })).toBeEnabled();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset statistics' }).click();
  await expect(page.locator('#menu-feedback')).toHaveText('All scores were reset.');
  await page.reload();
  await expect(page.locator('#score-two')).toHaveText(
    'Total wins: Player 1 - 0 · Player 2 - 0\nCurrent win streak: N/A\nLongest win streak: Player 1 - 0 · Player 2 - 0'
  );
});

for (const fallback of [false, true]) test(`simultaneous tabs retain both results${fallback ? ' without Web Locks' : ''}`, async ({ page, context }) => {
  if (fallback) await context.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', { value: undefined });
  });
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: '2 Player' }).click();
    await tab.getByRole('radio', { name: /Custom/ }).check();
    await tab.getByLabel('Number of rows').fill('1');
    await tab.getByLabel('Row 1 sticks').fill('1');
    await tab.getByRole('button', { name: 'Start game' }).click();
    await tab.getByRole('button', { name: 'Row 1, stick 1' }).click();
  }
  await Promise.all([page, other].map(tab =>
    tab.getByRole('button', { name: 'Remove selected sticks and end turn' }).click()
  ));
  for (const tab of [page, other]) {
    await expect(tab.locator('#result-score')).toContainText('Total wins: Player 1 - 0 · Player 2 - 2');
    await expect(tab.locator('#result-score')).toContainText('Longest win streak: Player 1 - 0 · Player 2 - 2');
  }
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nim-scores-v1')));
  expect(saved.results).toHaveLength(2);
  expect(new Set(saved.recordedGameIds).size).toBe(2);
});

test('a stale result tab does not restore a win after another tab undoes it', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result-score')).toContainText('Total wins: Player 1 - 0 · Player 2 - 1');
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('#result-score')).toContainText('Total wins: Player 1 - 0 · Player 2 - 1');
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(other.locator('#result-score')).toContainText('Total wins: Player 1 - 0 · Player 2 - 0');
  await other.getByRole('button', { name: 'Main menu' }).click();
  await expect(other.locator('#score-two')).toContainText('Total wins: Player 1 - 0 · Player 2 - 0');
});

test('a failed game save does not remove a finished result', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result-score')).toContainText('Total wins: Player 1 - 0 · Player 2 - 1');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nim-game-v1') throw new Error('Game write unavailable');
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.getByRole('alert')).toContainText('not undone');
  await expect(page.locator('#result-score')).toContainText('Total wins: Player 1 - 0 · Player 2 - 1');
  await page.reload();
  await expect(page.locator('#result-score')).toContainText('Longest win streak: Player 1 - 0 · Player 2 - 1');
});

test('a score write failure retains the finished game for retry', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nim-scores-v1') throw new Error('Score write unavailable');
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.getByRole('alert')).toContainText('could not be added to the score');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Player 2 wins!' })).toBeVisible();
});

test('local move history survives refresh and can undo one move', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('3');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 3' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 2' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.getByRole('complementary', { name: 'Move history' }).getByRole('listitem'))
    .toHaveCount(2);
  await page.reload();
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 2');
  await expect(page.getByRole('complementary', { name: 'Move history' }).getByRole('listitem'))
    .toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Row 1', exact: true }).locator('button.removed'))
    .toHaveCount(1);
});

test('undo restores a human move and the following CPU response as a pair', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('2');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 2' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await page.clock.fastForward(2000);
  await expect(page.getByRole('heading', { name: 'You win!' })).toBeVisible();
  await expect(page.locator('#result-score')).toHaveText(
    'Total wins: You - 1 · CPU - 0\nCurrent win streak: You - 1\nLongest win streak: You - 1 · CPU - 0'
  );
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.locator('#turn')).toHaveText('Your turn');
  await expect(page.locator('#score-one')).toHaveText(
    'Total wins: You - 0 · CPU - 0\nCurrent win streak: N/A\nLongest win streak: You - 0 · CPU - 0'
  );
  await expect(page.locator('#game-feedback')).toHaveText('');
  await expect(page.getByRole('button', { name: 'Undo move' })).toBeDisabled();
  await expect(page.getByRole('group', { name: 'Row 1', exact: true }).locator('button.removed'))
    .toHaveCount(0);
});

test('undo cancels a pending CPU response', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Row 4, stick 7' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await page.clock.runFor(400);
  await expect(page.locator('#board .selected')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo move' }).click();
  await page.clock.fastForward(5000);
  await expect(page.locator('#turn')).toHaveText('Your turn');
  await expect(page.getByRole('button', { name: 'Undo move' })).toBeDisabled();
  await expect(page.getByRole('group', { name: 'Row 4', exact: true }).locator('button.removed'))
    .toHaveCount(0);
});

test('back and quit controls preserve or discard a game as confirmed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('region', { name: 'Board settings' }).getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeVisible();
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();

  const stick = page.getByRole('button', { name: 'Row 4, stick 7' });
  await stick.click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await expect(stick).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(stick).toHaveAttribute('aria-pressed', 'true');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeVisible();
});

test('a pending CPU move survives refresh and announces the result', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('radio', { name: 'Hard' }).check();
  await page.getByRole('radio', { name: 'Play second' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.locator('#turn')).toHaveText('CPU\'s turn');
  await expect(page.locator('#game-feedback')).toHaveText('');
  await expect(page.getByRole('button', { name: 'Get a hint' })).toBeDisabled();
  await page.clock.runFor(400);
  await expect(page.locator('#board .selected')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#turn')).toHaveText('CPU\'s turn');
  await expect(page.locator('#game-feedback')).toHaveText('');
  await page.clock.fastForward(2000);
  await expect(page.getByRole('heading', { name: 'You win!' })).toBeVisible();
  await expect(page.locator('#move-history')).toContainText('CPU removed 1 stick from row 1.');
  await expect(page.getByRole('region', { name: 'Game over' })).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'You win!' })).toBeVisible();
});

test('easy CPU can move when only the last row remains', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.addInitScript(() => {
    let draws = 0;
    Math.random = () => {
      if (++draws > 2) throw new Error('Unexpected random retry');
      return 0;
    };
  });
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('nim-game-v1', JSON.stringify({
      version: 2, mode: 'one', difficulty: 'easy',
      initialRows: [1, 1, 1, 1, 1, 1, 1, 2], rows: [0, 0, 0, 0, 0, 0, 0, 2],
      turn: 'cpu', selectedRow: null, selectedCount: 0, phase: 'playing', winner: null
    }));
  });
  await page.reload();
  await page.clock.fastForward(2000);
  await expect(page.locator('#turn')).toHaveText('Your turn');
  await expect(page.locator('#game-feedback')).toHaveText('');
  await expect(page.locator('#move-history')).toContainText('CPU removed 1 stick from row 8.');
});

test('quitting cancels a pending CPU move', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: 'Hard' }).check();
  await page.getByRole('radio', { name: 'Play second' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.clock.runFor(400);
  await expect(page.locator('#board .selected')).toHaveCount(1);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.clock.fastForward(5000);
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeVisible();
  expect(errors).toEqual([]);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeVisible();
});

test('canceling quit allows the pending CPU move to continue', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('radio', { name: 'Hard' }).check();
  await page.getByRole('radio', { name: 'Play second' }).check();
  await page.getByRole('button', { name: 'Start game' }).click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.clock.fastForward(5000);
  await expect(page.locator('#move-history')).toContainText('CPU removed');
  await expect(page.locator('#turn')).toHaveText('Your turn');
});

test('keyboard play provides focus, selection cues, and result feedback', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Start game' }).focus();
  await expect(page.getByRole('button', { name: 'Start game' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Game board' })).toBeFocused();
  await expect(page.getByRole('group', { name: 'Sticks' })).not.toHaveAttribute('aria-describedby');
  await page.keyboard.press('Tab');
  const stick = page.getByRole('button', { name: 'Row 1, stick 1' });
  await expect(stick).toBeFocused();
  await page.keyboard.press('Space');
  await expect(stick).toHaveAttribute('aria-pressed', 'true');
  await expect(stick).toHaveCSS('text-decoration-line', 'underline');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Get a hint' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Clear selection' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Remove selected sticks and end turn' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Game over' })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Game over' })).toHaveAccessibleDescription('Player 2 wins!');
  await expect(page.getByRole('heading', { name: 'Player 2 wins!' })).toBeVisible();
});

test('legacy saved games restore and upgrade after a move', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('nim-game-v1', JSON.stringify({
      version: 1, mode: 'two', difficulty: null, rows: [1, 3, 5, 6],
      turn: 'player2', selectedRow: 3, selectedCount: 1, phase: 'playing', winner: null
    }));
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Row 4, stick 6' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 1');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).version)).toBe(6);
});

test('storage failures are reported without preventing play', async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      Storage.prototype[method] = () => { throw new Error('Storage unavailable'); };
    }
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('could not be restored');
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('alert')).toContainText('could not be saved');
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 2');
});

test('wide boards remain keyboard-accessible on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 640 });
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('12');
  await page.getByRole('button', { name: 'Start game' }).click();
  const board = page.getByRole('group', { name: 'Sticks' });
  const undoBox = await page.getByRole('button', { name: 'Undo move' }).boundingBox();
  const quitBox = await page.getByRole('button', { name: 'Quit game' }).boundingBox();
  const hintBox = await page.getByRole('button', { name: 'Get a hint' }).boundingBox();
  const clearBox = await page.getByRole('button', { name: 'Clear selection' }).boundingBox();
  const endBox = await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).boundingBox();
  expect(hintBox.y).toBe(clearBox.y);
  expect(clearBox.y).toBe(endBox.y);
  expect(hintBox.x + hintBox.width).toBeLessThanOrEqual(clearBox.x);
  expect(clearBox.x + clearBox.width).toBeLessThanOrEqual(endBox.x);
  expect(undoBox.y).toBe(quitBox.y);
  expect(undoBox.y).toBeGreaterThan(hintBox.y);
  expect(undoBox.x + undoBox.width).toBeLessThanOrEqual(quitBox.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await board.evaluate(node => node.scrollWidth > node.clientWidth)).toBe(true);
  const stick = page.getByRole('button', { name: 'Row 1, stick 12' });
  expect((await stick.boundingBox()).width).toBeGreaterThanOrEqual(44);
  await stick.focus();
  await page.keyboard.press('Space');
  await expect(stick).toHaveAttribute('aria-pressed', 'true');
  await expect(stick).toHaveCSS('text-decoration-line', 'underline');
  expect(await board.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
});
