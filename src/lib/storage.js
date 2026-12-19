const RECORDS_KEY = 'dpt.records.v1';
const SETTINGS_KEY = 'dpt.settings.v1';
const LEGACY_IMPORT_KEY = 'dpt.legacy.imported.v1';

export function readLegacyData() {
  try {
    const records = JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}');
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return {
      records: records && typeof records === 'object' && !Array.isArray(records) ? records : {},
      settings: settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {},
    };
  } catch {
    return { records: {}, settings: {} };
  }
}

export const hasLegacyImport = () => {
  try { return localStorage.getItem(LEGACY_IMPORT_KEY) === '1'; }
  catch { return false; }
};

export function finishLegacyImport() {
  try {
    localStorage.setItem(LEGACY_IMPORT_KEY, '1');
    localStorage.removeItem(RECORDS_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem('dpt.steps.cache.v1');
  } catch { /* The server copy is authoritative even when browser storage is unavailable. */ }
}
