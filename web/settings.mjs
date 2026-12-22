const SETTINGS_KEY = 'nim-settings-v1';

export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  theme: 'light',
  motion: 'system'
});

function validSettings(settings) {
  return Boolean(settings && typeof settings === 'object' && !Array.isArray(settings) &&
    settings.version === 1 &&
    ['light', 'dark', 'christmas'].includes(settings.theme) &&
    ['system', 'enabled', 'disabled'].includes(settings.motion));
}

function copySettings(settings) {
  return { version: 1, theme: settings.theme, motion: settings.motion };
}

export function loadSettings(storage) {
  try {
    const saved = storage.getItem(SETTINGS_KEY);
    if (saved !== null) {
      const settings = JSON.parse(saved);
      if (validSettings(settings)) return copySettings(settings);
    }
  } catch {
    // Settings remain optional when browser storage is blocked or corrupt.
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(storage, settings) {
  try {
    if (!validSettings(settings)) return false;
    storage.setItem(SETTINGS_KEY, JSON.stringify(copySettings(settings)));
    return true;
  } catch {
    return false;
  }
}
