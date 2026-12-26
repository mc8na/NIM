import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCALES, normalizeLocale, t, TRANSLATIONS } from '../web/i18n.mjs';

test('locale registry includes English, Spanish, and French', () => {
  assert.deepEqual(LOCALES, {
    en: { name: 'English' },
    es: { name: 'Español' },
    fr: { name: 'Français' }
  });
});

test('unsupported locales fall back to English', () => {
  assert.equal(normalizeLocale('de'), 'en');
  assert.equal(normalizeLocale(undefined), 'en');
  assert.equal(t('de', 'ready'), 'Ready to play?');
});

test('Spanish and French translations cover the English key set', () => {
  for (const locale of ['es', 'fr']) {
    for (const key of Object.keys(TRANSLATIONS.en)) {
      assert.equal(Object.hasOwn(TRANSLATIONS[locale], key), true, `${locale} missing ${key}`);
    }
  }
});

test('plural and interpolation helpers produce natural localized values', () => {
  assert.equal(t('en', 'selection', { count: 1, row: 2 }), '1 stick selected in row 2');
  assert.equal(t('es', 'selection', { count: 2, row: 3 }), '2 palitos seleccionados en la fila 3');
  assert.equal(t('fr', 'removedMove', { player: 'Vous', count: 1, row: 4 }),
    'Coup de Vous : 1 bâtonnet retiré de la rangée 4.');
  assert.equal(t('fr', 'removedMove', { player: 'Vous', count: 2, row: 4 }),
    'Coup de Vous : 2 bâtonnets retirés de la rangée 4.');
});
