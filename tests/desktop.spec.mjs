import { test, expect, _electron as electron } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('desktop daily challenge persists across restarts without hints', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'nim-daily-desktop-'));
  const executablePath = process.env.NIM_ELECTRON_EXECUTABLE;
  const launch = () => electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, ...(executablePath ? [] : ['desktop/main.cjs'])]
  });

  let app;
  try {
    app = await launch();
    let page = await app.firstWindow();
    await page.getByRole('button', { name: 'Share NIM' }).click();
    await expect(page.locator('#menu-feedback')).toHaveText('Sharing is unavailable for this app or result.');
    await page.getByRole('button', { name: 'Play Daily Challenge' }).click();
    await expect(page.locator('#board-screen')).toBeVisible();
    const date = await page.locator('#daily-label').textContent();
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await expect(page.locator('#daily-label')).toHaveText(date);
    await expect(page.locator('#hint')).toBeHidden();
  } finally {
    if (app) await app.close().catch(() => {});
    await rm(profile, { recursive: true, force: true });
  }
});

test('desktop puzzle game persists across restarts', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'nim-puzzle-desktop-'));
  const executablePath = process.env.NIM_ELECTRON_EXECUTABLE;
  const launch = () => electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, ...(executablePath ? [] : ['desktop/main.cjs'])]
  });
  let app;
  try {
    app = await launch();
    let page = await app.firstWindow();
    await page.locator('[data-action="puzzles"]').click();
    await page.locator('[data-level="1"]').click();
    await expect(page.locator('#board-screen')).toBeVisible();
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await expect(page.locator('#board-screen')).toBeVisible();
    await expect(page.locator('#puzzle-label')).toContainText('1');
    await expect(page.locator('#hint')).toBeVisible();
    await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
    await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
    await expect(page.locator('#result')).toBeVisible();
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await expect(page.locator('#result')).toBeVisible();
    await expect(page.locator('#undo')).toBeHidden();
  } finally {
    if (app) await app.close().catch(() => {});
    await rm(profile, { recursive: true, force: true });
  }
});

test('desktop app plays offline and restores a game after restart', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'nim-desktop-'));
  const executablePath = process.env.NIM_ELECTRON_EXECUTABLE;
  const launch = () => electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, ...(executablePath ? [] : ['desktop/main.cjs'])]
  });
  let app;
  try {
    app = await launch();
    let page = await app.firstWindow();
    await expect(page.getByRole('button', { name: '2 Player' })).toBeVisible();
    expect(page.url()).toBe('app://nim/');
    const preferences = await app.evaluate(({ BrowserWindow }) => {
      const { contextIsolation, nodeIntegration, sandbox } = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return { contextIsolation, nodeIntegration, sandbox };
    });
    expect(preferences).toEqual({ contextIsolation: true, nodeIntegration: false, sandbox: true });
    expect(await page.evaluate(() => typeof process)).toBe('undefined');
    expect(await page.evaluate(() => fetch('https://example.com/').then(() => false, () => true))).toBe(true);

    await page.getByRole('button', { name: '2 Player' }).click();
    await page.getByRole('button', { name: 'Start game' }).click();
    await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
    await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
    await expect(page.locator('#move-history')).toContainText('Player 1 removed 1 stick from row 1.');
    await page.getByRole('button', { name: 'Undo move' }).click();
    await expect(page.locator('#move-history')).toHaveText('No moves yet.');
    await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
    await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
    await page.reload();
    await expect(page.locator('#move-history')).toContainText('Player 1 removed 1 stick from row 1.');
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await expect(page.locator('#move-history')).toContainText('Player 1 removed 1 stick from row 1.');
    await page.getByRole('button', { name: 'Undo move' }).click();
    await expect(page.getByRole('button', { name: 'Row 1, stick 1' })).toBeVisible();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Quit game' }).click();
    await page.getByRole('button', { name: '2 Player' }).click();
    await page.getByRole('radio', { name: /Custom/ }).check();
    await page.getByLabel('Number of rows').fill('1');
    await page.getByLabel('Row 1 sticks').fill('1');
    await page.getByRole('button', { name: 'Start game' }).click();
    await page.getByRole('button', { name: 'Row 1, stick 1' }).click();
    await page.getByRole('button', { name: 'Remove selected sticks and end turn' }).click();
    await expect(page.getByRole('heading', { name: 'Player 2 wins!' })).toBeVisible();
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await expect(page.getByRole('heading', { name: 'Player 2 wins!' })).toBeVisible();
    await page.getByRole('button', { name: 'Undo move' }).click();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Quit game' }).click();
    await expect(page.locator('#score-two')).toContainText('Total wins: Player 1 - 0 · Player 2 - 0');
  } finally {
    if (app) await app.close().catch(() => {});
    await rm(profile, { recursive: true, force: true });
  }
});

test('desktop settings persist across restarts without weakening offline isolation', async () => {
  const profile = await mkdtemp(join(process.cwd(), 'nim-desktop-settings-'));
  const executablePath = process.env.NIM_ELECTRON_EXECUTABLE;
  const launch = () => electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, ...(executablePath ? [] : ['desktop/main.cjs'])]
  });
  const choices = [
    { theme: 'Christmas' },
    { theme: 'Light' },
    { theme: 'Dark' }
  ];
  let app;
  try {
    app = await launch();
    let page = await app.firstWindow();
    for (const { theme } of choices) {
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await page.getByRole('group', { name: 'Theme', exact: true })
        .getByRole('radio', { name: theme, exact: true }).check();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
      await expect(page.locator('html')).toHaveAttribute('data-motion', 'system');
      await page.getByRole('button', { name: 'Back', exact: true }).click();

      await app.close();
      app = undefined;
      app = await launch();
      page = await app.firstWindow();
      expect(page.url()).toBe('app://nim/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
      await expect(page.locator('html')).toHaveAttribute('data-motion', 'system');
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await expect(page.getByRole('group', { name: 'Theme', exact: true })
        .getByRole('radio', { name: theme, exact: true })).toBeChecked();
      const preferences = await app.evaluate(({ BrowserWindow }) => {
        const { contextIsolation, nodeIntegration, sandbox } = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
        return { contextIsolation, nodeIntegration, sandbox };
      });
      expect(preferences).toEqual({ contextIsolation: true, nodeIntegration: false, sandbox: true });
      expect(await page.evaluate(() => typeof process)).toBe('undefined');
      expect(await page.evaluate(() => fetch('https://example.com/').then(() => false, () => true))).toBe(true);
      await page.getByRole('button', { name: 'Back', exact: true }).click();
    }
  } finally {
    if (app) await app.close().catch(() => {});
    await rm(profile, { recursive: true, force: true });
  }
});
