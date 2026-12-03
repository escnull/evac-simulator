/** All layouts: building interiors first (the main mode), then outdoor sites. */
import { INTERIOR_LAYOUTS } from './interiors.js';
import { SITE_LAYOUTS } from './sites.js';

export { INTERIOR_LAYOUTS, SITE_LAYOUTS };

export const LAYOUTS = [...INTERIOR_LAYOUTS, ...SITE_LAYOUTS];

export const LAYOUT_KINDS = {
  interior: { label: 'Building interiors', layouts: INTERIOR_LAYOUTS },
  site: { label: 'Outdoor sites', layouts: SITE_LAYOUTS },
};

export function findLayout(id) {
  return LAYOUTS.find(l => l.id === id) ?? LAYOUTS[0];
}
