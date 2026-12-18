import { test, expect } from '@playwright/test';

test('custom boards restore a selection and the next turn', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('2');
  await page.getByLabel('Row 1 sticks').fill('13');
  await page.getByRole('button', { name: 'Save board' }).click();
  await expect(page.getByRole('region', { name: 'Board settings' })).toBeVisible();
  await page.getByLabel('Row 1 sticks').fill('2');
  await page.getByLabel('Row 2 sticks').fill('3');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('button', { name: '2 Player' }).click();

  const row = page.getByRole('group', { name: 'Row 2', exact: true });
  const stick = row.getByRole('button', { name: 'Row 2, stick 3' });
  await stick.click();
  await page.reload();
  await expect(stick).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.getByRole('status')).toHaveText('Player 1 removed 1 stick from row 2. Player 2\'s turn.');
  await page.reload();
  await expect(page.locator('#turn')).toHaveText('Player 2');
  await expect(row.locator('button.removed')).toHaveCount(1);
});

test('preset and custom board choices are applied and displayed', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#selected-board-label')).toHaveText('Classic (1, 3, 5, 7)');
  await page.getByRole('button', { name: 'Board settings' }).click();
  await expect(page.getByRole('radio', { name: /Classic/ })).toBeChecked();
  await page.getByRole('radio', { name: /Quick/ }).check();
  await expect(page.getByLabel('Number of rows')).toBeHidden();
  await page.getByRole('button', { name: 'Save board' }).click();
  await expect(page.locator('#selected-board-label')).toHaveText('Quick (1, 2, 3)');

  await page.getByRole('button', { name: '2 Player' }).click();
  await expect(page.getByRole('group', { name: 'Row 3', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Row 4', exact: true })).toHaveCount(0);
  await expect(page.locator('#game-board-label')).toHaveText('Board: Quick (1, 2, 3)');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();

  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('2');
  await page.getByLabel('Row 1 sticks').fill('4');
  await page.getByLabel('Row 2 sticks').fill('1');
  await page.getByRole('button', { name: 'Save board' }).click();
  await expect(page.locator('#selected-board-label')).toHaveText('Custom (4, 1)');
  await page.getByRole('button', { name: 'Board settings' }).click();
  await expect(page.getByRole('radio', { name: /Custom/ })).toBeChecked();
  await expect(page.getByLabel('Row 1 sticks')).toHaveValue('4');
  await expect(page.getByLabel('Row 2 sticks')).toHaveValue('1');
});

test('medium difficulty is selectable and starts a CPU game', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Medium' }).click();
  await page.getByRole('button', { name: 'First', exact: true }).click();
  await expect(page.locator('#turn')).toHaveText('Player 1');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).difficulty))
    .toBe('medium');
});

test('learning mode provides an explained hint without applying it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Get a hint' })).toBeHidden();
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('2');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByLabel('Row 2 sticks').fill('2');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('checkbox', { name: /Learning mode/ }).check();
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Get a hint' }).click();
  await expect(page.locator('#hint-output')).toHaveText(
    /Try taking 2 sticks from row 2\..*odd number of one-stick rows/
  );
  await expect(page.getByRole('button', { name: 'Row 2, stick 2' }))
    .toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Learning mode/ })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Get a hint' })).toBeVisible();
});

test('last-stick-wins changes the result and remains clearly displayed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Last stick wins' }).check();
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('button', { name: '2 Player' }).click();
  await expect(page.locator('#game-rule-label')).toHaveText('Rule: Last stick wins');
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
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result-score')).toHaveText('Score: Player 1 0 - Player 2 1');
  await page.reload();
  await expect(page.locator('#result-score')).toHaveText('Score: Player 1 0 - Player 2 1');
  await page.getByRole('button', { name: 'Rematch' }).click();
  await expect(page.getByRole('button', { name: 'Row 1, stick 1' })).toBeVisible();
  await expect(page.locator('#turn')).toHaveText('Player 1');
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#result-score')).toHaveText('Score: Player 1 0 - Player 2 2');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(page.locator('#score-two')).toHaveText('Player 1 0 - Player 2 2');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Reset statistics' }).click();
  await page.reload();
  await expect(page.locator('#score-two')).toHaveText('Player 1 0 - Player 2 0');
});

test('a score write failure retains the finished game for retry', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nim-scores-v1') throw new Error('Score write unavailable');
      return original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.getByRole('alert')).toContainText('could not be added to the score');
  await page.getByRole('button', { name: 'Main menu' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Player 2 wins!' })).toBeVisible();
});

test('local move history survives refresh and can undo one move', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('3');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('button', { name: '2 Player' }).click();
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
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('2');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Easy' }).click();
  await page.getByRole('button', { name: 'First', exact: true }).click();
  await page.getByRole('button', { name: 'Row 1, stick 2' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await page.clock.fastForward(2000);
  await expect(page.getByRole('heading', { name: 'Player 1 wins!' })).toBeVisible();
  await expect(page.locator('#result-score')).toHaveText('Score: Player 1 1 - CPU 0');
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 1');
  await expect(page.locator('#score-one')).toHaveText('Player 1 0 - CPU 0');
  await expect(page.getByRole('status')).toContainText('Undid the last player and CPU moves.');
  await expect(page.getByRole('button', { name: 'Undo move' })).toBeDisabled();
  await expect(page.getByRole('group', { name: 'Row 1', exact: true }).locator('button.removed'))
    .toHaveCount(0);
});

test('undo cancels a pending CPU response', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Easy' }).click();
  await page.getByRole('button', { name: 'First', exact: true }).click();
  await page.getByRole('button', { name: 'Row 4, stick 7' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await page.getByRole('button', { name: 'Undo move' }).click();
  await page.clock.fastForward(3000);
  await expect(page.locator('#turn')).toHaveText('Player 1');
  await expect(page.getByRole('button', { name: 'Undo move' })).toBeDisabled();
  await expect(page.getByRole('group', { name: 'Row 4', exact: true }).locator('button.removed'))
    .toHaveCount(0);
});

test('back and quit controls preserve or discard a game as confirmed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('region', { name: 'Difficulty' }).getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeVisible();
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('region', { name: 'Choose who plays first' }).getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('region', { name: 'Difficulty' })).toBeVisible();
  await page.getByRole('button', { name: 'Easy' }).click();
  await page.getByRole('button', { name: 'First', exact: true }).click();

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
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('button', { name: 'Second' }).click();
  await expect(page.getByRole('status')).toHaveText('CPU\'s turn.');
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('CPU\'s turn.');
  await page.clock.fastForward(2000);
  await expect(page.getByRole('status')).toHaveText('CPU removed 1 stick from row 1. Player 1 wins!');
  await expect(page.getByRole('region', { name: 'Game over' })).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Player 1 wins!' })).toBeVisible();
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
  await expect(page.getByRole('status')).toHaveText('CPU removed 1 stick from row 8. Player 1\'s turn.');
});

test('quitting cancels a pending CPU move', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:00:01Z'));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: '1 Player' }).click();
  await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('button', { name: 'Second' }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.clock.fastForward(3000);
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
  await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('button', { name: 'Second' }).click();
  page.once('dialog', dialog => dialog.dismiss());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.clock.fastForward(2000);
  await expect(page.getByRole('status')).toContainText('CPU removed');
  await expect(page.locator('#turn')).toHaveText('Player 1');
});

test('keyboard play provides focus, selection cues, and result feedback', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('1');
  await page.getByRole('button', { name: 'Save board' }).click();
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: '2 Player' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Game board' })).toBeFocused();
  await expect(page.getByRole('group', { name: 'Sticks' })).toHaveAccessibleDescription(/Use Tab/);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const stick = page.getByRole('button', { name: 'Row 1, stick 1' });
  await expect(stick).toBeFocused();
  await page.keyboard.press('Space');
  await expect(stick).toHaveAttribute('aria-pressed', 'true');
  await expect(stick).toHaveCSS('text-decoration-line', 'underline');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Remove selected sticks and end turn' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Game over' })).toBeFocused();
  await expect(page.getByRole('status')).toHaveText('Player 1 removed 1 stick from row 1. Player 2 wins!');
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
  await expect(page.getByRole('alert')).toContainText('could not be saved');
  await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
  await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
  await expect(page.locator('#turn')).toHaveText('Player 2');
});

test('wide boards remain keyboard-accessible on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 640 });
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Board settings' }).click();
  await page.getByRole('radio', { name: /Custom/ }).check();
  await page.getByLabel('Number of rows').fill('1');
  await page.getByLabel('Row 1 sticks').fill('12');
  await page.getByRole('button', { name: 'Save board' }).click();
  await page.getByRole('button', { name: '2 Player' }).click();
  const board = page.getByRole('group', { name: 'Sticks' });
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
