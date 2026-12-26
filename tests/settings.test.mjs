import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../web/settings.mjs';

const SETTINGS_KEY = 'nim-settings-v1';

function storage(entries = []) {
  const values = new Map(entries);
  return {
    values,
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value)
  };
}

test('missing settings return independent light/system/English defaults', () => {
  assert.deepEqual(DEFAULT_SETTINGS, { version: 1, theme: 'light', motion: 'system', locale: 'en' });
  const saved = storage();
  const settings = loadSettings(saved);
  settings.theme = 'dark';
  assert.deepEqual(loadSettings(saved), DEFAULT_SETTINGS);
  assert.equal(DEFAULT_SETTINGS.theme, 'light');
  assert.equal(saved.values.size, 0);
});

test('every supported theme round trips with a version and legacy motion normalizes to system', () => {
  const saved = storage();
  for (const theme of ['light', 'dark', 'christmas']) {
    for (const motion of ['system', 'enabled', 'disabled']) {
      const settings = { version: 1, theme, motion };
      assert.equal(saveSettings(saved, settings), true);
      assert.deepEqual(JSON.parse(saved.values.get(SETTINGS_KEY)), { version: 1, theme, motion: 'system', locale: 'en' });
      assert.deepEqual(loadSettings(saved), { version: 1, theme, motion: 'system', locale: 'en' });
    }
  }
});

test('corrupt, incomplete, and unknown-version settings fall back without overwriting storage', () => {
  for (const value of [
    '{',
    'null',
    '[]',
    '"dark"',
    'true',
    '0',
    '{}',
    JSON.stringify({ ...DEFAULT_SETTINGS, version: 2 }),
    JSON.stringify({ ...DEFAULT_SETTINGS, version: '1' }),
    JSON.stringify({ ...DEFAULT_SETTINGS, theme: 'unknown' }),
    JSON.stringify({ ...DEFAULT_SETTINGS, theme: null })
  ]) {
    const saved = storage([[SETTINGS_KEY, value]]);
    assert.deepEqual(loadSettings(saved), DEFAULT_SETTINGS, value);
    assert.equal(saved.values.get(SETTINGS_KEY), value);
  }
});

test('invalid settings fail to save and preserve the previous value', () => {
  const saved = storage();
  assert.equal(saveSettings(saved, DEFAULT_SETTINGS), true);
  const previous = saved.values.get(SETTINGS_KEY);
  for (const settings of [
    undefined, null, [], {}, 'dark',
    { theme: 'dark', motion: 'enabled' },
    { ...DEFAULT_SETTINGS, version: 0 },
    { ...DEFAULT_SETTINGS, theme: 'unknown' }
  ]) {
    assert.equal(saveSettings(saved, settings), false);
    assert.equal(saved.values.get(SETTINGS_KEY), previous);
  }
});

test('unavailable storage and storage exceptions are safe', () => {
  const unavailable = [
    undefined,
    null,
    {},
    {
      getItem() { throw new Error('Storage blocked'); },
      setItem() { throw new Error('Quota exceeded'); }
    },
    {
      get getItem() { throw new Error('Storage blocked'); },
      get setItem() { throw new Error('Storage blocked'); }
    }
  ];
  for (const saved of unavailable) {
    assert.deepEqual(loadSettings(saved), DEFAULT_SETTINGS);
    assert.equal(saveSettings(saved, DEFAULT_SETTINGS), false);
  }
});

test('only the settings key and supported fields are written', () => {
  const entries = [
    ['nim-game-v1', '{"game":"preserved"}'],
    ['nim-scores-v1', '{"scores":"preserved"}'],
    ['another-app', 'untouched']
  ];
  const saved = storage(entries);
  const settings = { ...DEFAULT_SETTINGS, theme: 'christmas', extra: 'ignored' };
  assert.equal(saveSettings(saved, settings), true);
  assert.deepEqual(loadSettings(saved), { ...DEFAULT_SETTINGS, theme: 'christmas' });
  assert.deepEqual(JSON.parse(saved.values.get(SETTINGS_KEY)), {
    version: 1, theme: 'christmas', motion: 'system', locale: 'en'
  });
  for (const [key, value] of entries) assert.equal(saved.values.get(key), value);
  assert.equal(saved.values.size, entries.length + 1);
});

test('locales round trip and legacy or invalid locales normalize to English', () => {
  const saved = storage();
  for (const locale of ['en', 'es', 'fr']) {
    assert.equal(saveSettings(saved, { ...DEFAULT_SETTINGS, locale }), true);
    assert.equal(loadSettings(saved).locale, locale);
  }
  for (const locale of [undefined, 'unknown', '', null, 42, {}]) {
    saved.values.set(SETTINGS_KEY, JSON.stringify({ version: 1, theme: 'dark', locale }));
    assert.deepEqual(loadSettings(saved), { version: 1, theme: 'dark', motion: 'system', locale: 'en' });
    assert.equal(saveSettings(saved, { ...DEFAULT_SETTINGS, locale }), true);
    assert.equal(JSON.parse(saved.values.get(SETTINGS_KEY)).locale, 'en');
  }
});
