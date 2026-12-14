/**
 * Built-in layouts, loaded from JSON files in src/data/layouts/.
 *
 * The JSON files are the single source of truth: the browser fetches them,
 * the tests read them from disk, and any outside tool can produce more files
 * in the same format (see docs/LAYOUT_FORMAT.md).
 *
 * The exported arrays are filled in place by loadLayouts(), so modules that
 * import them keep working after loading.
 */
import { validateLayout } from '../../sim/layoutSchema.js';

export const LAYOUTS = [];
export const INTERIOR_LAYOUTS = [];
export const SITE_LAYOUTS = [];
/** Floor plans the user imported (kept in the browser; see ui/importedLayouts.js). */
export const IMPORTED_LAYOUTS = [];

export const LAYOUT_KINDS = {
  interior: { label: 'Building interiors', layouts: INTERIOR_LAYOUTS },
  site: { label: 'Outdoor sites', layouts: SITE_LAYOUTS },
  imported: { label: 'Imported', layouts: IMPORTED_LAYOUTS },
};

const DATA_URL = new URL('../../../data/layouts/', import.meta.url);

/** Default reader for the browser: fetch a JSON file next to this app. */
async function fetchJSON(name) {
  const res = await fetch(new URL(name, DATA_URL));
  if (!res.ok) throw new Error(`Could not load ${name} (HTTP ${res.status})`);
  return res.json();
}

/**
 * Load every built-in layout listed in src/data/layouts/index.json.
 * @param readJSON  (fileName) => Promise<object>; defaults to fetch (browser)
 */
export async function loadLayouts(readJSON = fetchJSON) {
  const index = await readJSON('index.json');
  const files = await Promise.all(index.layouts.map(name => readJSON(name)));
  LAYOUTS.length = INTERIOR_LAYOUTS.length = SITE_LAYOUTS.length = 0;
  files.forEach((layout, i) => {
    const check = validateLayout(layout);
    if (!check.valid) throw new Error(`${index.layouts[i]} is invalid:\n  ${check.errors.join('\n  ')}`);
    const l = { ...layout, source: 'built-in' };
    LAYOUTS.push(l);
    (l.kind === 'interior' ? INTERIOR_LAYOUTS : SITE_LAYOUTS).push(l);
  });
  return LAYOUTS;
}

/** Every layout available right now: built-ins plus imported ones. */
export function allLayouts() {
  return [...LAYOUTS, ...IMPORTED_LAYOUTS];
}

export function findLayout(id) {
  return allLayouts().find(l => l.id === id) ?? LAYOUTS[0];
}
