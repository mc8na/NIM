import { test, expect } from '@playwright/test';

test('language selection translates the UI and persists across reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'NIM', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Español', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { name: 'Configuración', exact: true })).toBeVisible();
  await expect(page.getByText('Idioma', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { name: 'NIM', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Configuración', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Configuración', exact: true }).click();
  await page.getByRole('radio', { name: 'Français', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('heading', { name: 'Paramètres', exact: true })).toBeVisible();
  await expect(page.getByText('Langue', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Retour', exact: true }).click();
  await expect(page.getByRole('button', { name: '1 joueur', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '2 joueurs', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '1 joueur', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Configuration de la partie', exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: /Classique/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Facile', exact: true })).toBeChecked();
});

test('settings navigate by keyboard, persist themes and keep game storage untouched', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('nim-game-v1', 'unchanged'));
  const settings = page.getByRole('button', { name: 'Settings', exact: true });
  await settings.focus();
  await expect(settings).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Settings' })).toBeFocused();
  for (const theme of ['Dark', 'Christmas', 'Light']) {
    await page.getByRole('radio', { name: theme, exact: true }).check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('radio', { name: theme, exact: true })).toBeChecked();
  }
  expect(await page.evaluate(() => localStorage.getItem('nim-game-v1'))).toBe('unchanged');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  await back.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(back).toBeFocused();
  await expect(back).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Main menu' })).toBeFocused();
});

test('theme determines stick style and motion follows system preferences', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'System', exact: true })).toHaveCount(0);
  for (const theme of ['Light', 'Dark', 'Christmas']) {
    await page.getByRole('radio', { name: theme, exact: true }).check();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: '2 Player' }).click();
    await page.getByRole('button', { name: 'Start game' }).click();
    const stick = page.getByRole('button', { name: 'Row 1, stick 1' });
    await expect(stick).toHaveCSS('transition-duration', '0s');
    expect(await stick.evaluate(element => getComputedStyle(element, '::before').content !== 'none'))
      .toBe(theme === 'Christmas');
    expect(await stick.evaluate(element => getComputedStyle(element, '::after').content))
      .toBe('none');
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Quit game' }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: '2 Player' }).click();
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('button', { name: 'Row 1, stick 1' })).toHaveCSS('transition-duration', '0.24s');
});

test('Christmas scene switches with the theme and leaves gameplay accessible', async ({ page }) => {
  await page.goto('/');
  const scene = page.locator('.winter-scene');
  await expect(scene).toBeHidden();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Christmas', exact: true }).check();
  await expect(scene).toBeVisible();
  await expect(scene).toHaveAttribute('aria-hidden', 'true');
  await expect(scene).toHaveCSS('pointer-events', 'none');
  const hat = await page.locator('h1').evaluate(element => {
    const style = getComputedStyle(element, '::after');
    const heading = element.getBoundingClientRect();
    const text = element.firstChild;
    const letter = new Range();
    letter.setStart(text, 2);
    letter.setEnd(text, 3);
    const m = letter.getBoundingClientRect();
    const width = parseFloat(style.width);
    const x = heading.right - parseFloat(style.right) - width;
    return {
      content: style.content,
      width: style.width,
      right: style.right,
      transform: style.transform,
      brimCoversM: Math.abs(x + width * (10 / 70) - m.left) < 4
        && Math.abs(x + width * (52 / 70) - m.right) < 4
    };
  });
  expect(hat).toMatchObject({ width: '100px', right: '-26px' });
  expect(hat.content).not.toBe('none');
  expect(hat.transform).toContain('matrix(');
  expect(hat.brimCoversM).toBe(true);
  const wildlife = await page.evaluate(async () => {
    const svg = new DOMParser().parseFromString(await (await fetch('./winter-scene.svg')).text(), 'image/svg+xml');
    return {
      birdPairs: svg.querySelectorAll('use[href="#bird-pair"]').length,
      feetPerBirdPair: svg.querySelectorAll('#bird-pair use[href="#bird-foot"]').length,
      rabbitBounds: svg.querySelectorAll('use[href="#rabbit-bound"]').length,
      hindPrints: svg.querySelectorAll('#rabbit-bound .hind-print').length,
      frontPrints: svg.querySelectorAll('#rabbit-bound .front-print').length,
      hasDeerTracks: Boolean(svg.querySelector('#deer-track, use[href="#deer-track"]')),
      hasRabbit: Boolean(svg.querySelector('#rabbit')),
      hasSquirrel: Boolean(svg.querySelector('#squirrel'))
    };
  });
  expect(wildlife).toEqual({
    birdPairs: 5, feetPerBirdPair: 2, rabbitBounds: 6, hindPrints: 2, frontPrints: 2,
    hasDeerTracks: false, hasRabbit: true, hasSquirrel: true
  });
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const primary = page.getByRole('button', { name: '2 Player' });
  await expect(primary).toHaveCSS('background-image', /rgb\(36, 91, 156\)/);
  await primary.hover();
  await expect(primary).toHaveCSS('background-image', /rgb\(25, 72, 121\)/);
  await primary.click();
  await page.getByRole('button', { name: 'Start game' }).focus();
  await page.keyboard.press('Enter');
  const stick = page.getByRole('button', { name: 'Row 1, stick 1' });
  await page.keyboard.press('Tab');
  await expect(stick).toBeFocused();
  await expect(stick).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(stick).toHaveClass(/selected/);
  await expect(page.getByRole('button', { name: 'Remove selected sticks and end turn' })).toBeEnabled();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Quit game' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(scene).toBeHidden();
  expect(await page.locator('h1').evaluate(element => getComputedStyle(element, '::after').content)).toBe('none');
});

test('Christmas scene remains visible on small screens and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Christmas', exact: true }).check();
  const scene = page.locator('.winter-scene');
  await expect(scene).toBeVisible();
  await expect(page.locator('.app-header')).toHaveCSS('background-image', /winter-scene\.svg/);
  expect(await scene.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return [rect.width, rect.height, getComputedStyle(element, '::after').animationName];
  })).toEqual([360, 740, 'snowfall']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await scene.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('none');
  await expect(page.getByRole('radio', { name: 'Christmas', exact: true })).toBeChecked();
});

test('invalid or blocked settings storage uses safe defaults and reports save failure', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('nim-settings-v1', '{'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(page.getByRole('status').filter({ hasText: 'could not be saved' })).toBeVisible();
});

test('system reduced motion skips CPU preview but keeps its move timing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  const sticks = page.getByRole('group', { name: 'Row 1', exact: true });
  await expect(sticks.locator('.stick').first()).toHaveCSS('transition-duration', '0s');
  await page.clock.runFor(1899);
  await expect(sticks.locator('.selected')).toHaveCount(0);
  await expect(page.locator('#game-feedback')).toHaveText('');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nim-game-v1')).history)).toEqual([]);
  await page.clock.runFor(1);
  await expect(page.getByRole('heading', { name: 'You win!' })).toBeVisible();
});

test('theme text and stick colors remain legible in light and dark system contexts', async ({ page }) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    for (const theme of ['Light', 'Dark', 'Christmas']) {
      await page.getByRole('radio', { name: theme, exact: true }).check();
      const ratios = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        const luminance = name => {
          let value = style.getPropertyValue(name).trim().slice(1);
          if (value.length === 3) value = [...value].map(character => character + character).join('');
          const components = value.match(/.{2}/g).map(part => parseInt(part, 16) / 255)
            .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
          return 0.2126 * components[0] + 0.7152 * components[1] + 0.0722 * components[2];
        };
        const ratio = (foreground, background) => {
          const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
          return (values[0] + 0.05) / (values[1] + 0.05);
        };
        return ['--text', '--heading', '--muted', '--subtle', '--button-text', '--stick', '--selected']
          .map(color => ratio(color, '--surface'))
          .concat(ratio('--muted', '--surface-alt'));
      });
      for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  }
});
