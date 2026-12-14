/**
 * Importing and exporting floor-plan files ("evac-sim-layout/1" JSON).
 *
 * Imported layouts are validated, checked for playability, kept in
 * IMPORTED_LAYOUTS and saved in the browser (localStorage) so they survive a
 * reload. Nothing is uploaded anywhere.
 */
import { LAYOUTS, IMPORTED_LAYOUTS } from '../config/layouts/index.js';
import { validateLayout, exportLayout } from '../sim/layoutSchema.js';
import { checkLayoutPlayable } from '../sim/layoutCheck.js';
import { downloadJSON } from '../utils/download.js';
import { loadSetting, saveSetting } from '../utils/storage.js';

const KEY = 'evacsim-imported-layouts';
const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** Restore previously imported layouts from the browser. */
export function restoreImportedLayouts() {
  IMPORTED_LAYOUTS.length = 0;
  let saved = [];
  try { saved = JSON.parse(loadSetting(KEY, '[]')); } catch { saved = []; }
  for (const l of Array.isArray(saved) ? saved : []) {
    if (validateLayout(l).valid) IMPORTED_LAYOUTS.push({ ...l, source: 'imported' });
  }
}

function persist() {
  saveSetting(KEY, JSON.stringify(IMPORTED_LAYOUTS.map(exportLayout)));
}

/**
 * Read, validate and add a floor-plan file.
 * @returns {Promise<{ ok: boolean, layout?: object, errors: string[], warnings: string[] }>}
 */
export async function importLayoutFile(file) {
  if (file.size > MAX_FILE_BYTES) return { ok: false, errors: ['The file is larger than 2 MB.'], warnings: [] };
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (e) {
    return { ok: false, errors: [`This isn't valid JSON: ${e.message}`], warnings: [] };
  }
  const check = validateLayout(data);
  if (!check.valid) return { ok: false, errors: check.errors, warnings: check.warnings };

  // Keep ids unique across built-in and imported layouts.
  const taken = new Set([...LAYOUTS, ...IMPORTED_LAYOUTS].map(l => l.id));
  let id = data.id, n = 2;
  const replacing = IMPORTED_LAYOUTS.findIndex(l => l.id === id);
  if (replacing < 0) while (taken.has(id)) id = `${data.id}-${n++}`;
  const layout = { ...data, id, source: 'imported' };

  let warnings = [...check.warnings];
  try {
    warnings = warnings.concat(checkLayoutPlayable(layout).warnings);
  } catch (e) {
    return { ok: false, errors: [`The plan could not be built: ${e.message}`], warnings };
  }

  if (replacing >= 0) IMPORTED_LAYOUTS[replacing] = layout;
  else IMPORTED_LAYOUTS.push(layout);
  persist();
  return { ok: true, layout, errors: [], warnings, replaced: replacing >= 0 };
}

export function removeImportedLayout(id) {
  const i = IMPORTED_LAYOUTS.findIndex(l => l.id === id);
  if (i >= 0) { IMPORTED_LAYOUTS.splice(i, 1); persist(); }
}

/** Download a layout as an .json file (works as a template for new plans). */
export function downloadLayout(layout) {
  downloadJSON(`${layout.id}.evac-layout.json`, exportLayout(layout));
}
