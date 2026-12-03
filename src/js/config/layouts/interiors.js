/**
 * Building interior layouts (kind: 'interior'): single-floor plans in metres,
 * with the building centred on the origin.
 *
 *   width, depth   outer footprint (x and z extent). Outer walls are added automatically.
 *   walls          interior partitions as [x1, z1, x2, z2] axis-aligned segments
 *   doors          openings cut into interior walls: { x, z, w } (w = clear width)
 *   exits          doors in the outer wall that lead outside, in priority order.
 *                  The "Exits" slider uses the first N of these.
 *   rooms          named areas [x1, z1, x2, z2]; people start inside rooms, weighted
 *                  by area × `people` (default 1). Names appear as floor labels.
 *   furniture      obstacles people walk around: { x, z, w, d, h, type }
 */

/** A cols × rows block of identical items centred on (cx, cz). */
function grid(cx, cz, cols, rows, pitchX, pitchZ, item) {
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        ...item,
        x: cx + (c - (cols - 1) / 2) * pitchX,
        z: cz + (r - (rows - 1) / 2) * pitchZ,
      });
    }
  }
  return out;
}

const desk = (w = 1.4, d = 0.7) => ({ w, d, h: 0.75, type: 'desk' });
const table = (w, d) => ({ w, d, h: 0.75, type: 'table' });
const bed = { w: 1.0, d: 2.1, h: 0.6, type: 'bed' };
const shelf = (w, d) => ({ w, d, h: 1.8, type: 'shelf' });
const counter = (w, d) => ({ w, d, h: 1.0, type: 'counter' });

export const INTERIOR_LAYOUTS = [
  // ── Office floor ─────────────────────────────────────────────
  {
    kind: 'interior',
    id: 'office-floor',
    name: 'Office Floor',
    desc: 'Open-plan workspace, meeting rooms and a lobby along a central corridor.',
    tags: ['corridor', 'open plan', 'meeting rooms'],
    width: 36, depth: 24,
    walls: [
      [-18, -1.5, 18, -1.5], [-18, 1.5, 18, 1.5],          // corridor
      [6, -12, 6, -1.5], [10, -12, 10, -1.5], [14, -12, 14, -1.5], // meeting rooms
      [-10, 1.5, -10, 12], [0, 1.5, 0, 12], [8, 1.5, 8, 12], [13, 1.5, 13, 12],
    ],
    doors: [
      { x: -12, z: -1.5, w: 1.8 }, { x: 0, z: -1.5, w: 1.8 },
      { x: 8, z: -1.5, w: 1.0 }, { x: 12, z: -1.5, w: 1.0 }, { x: 16, z: -1.5, w: 1.0 },
      { x: -14, z: 1.5, w: 1.2 }, { x: -5, z: 1.5, w: 1.4 }, { x: 4, z: 1.5, w: 4.0 },
      { x: 10.5, z: 1.5, w: 1.0 }, { x: 15.5, z: 1.5, w: 1.0 },
    ],
    exits: [
      { x: 4, z: 12, w: 2.4, label: 'Main entrance' },
      { x: -18, z: 0, w: 1.6, label: 'West stair' },
      { x: 18, z: 0, w: 1.6, label: 'East stair' },
      { x: -6, z: -12, w: 1.4, label: 'North fire exit' },
    ],
    rooms: [
      { name: 'Open-plan office', rect: [-18, -12, 6, -1.5], people: 2 },
      { name: 'Meeting 1', rect: [6, -12, 10, -1.5] },
      { name: 'Meeting 2', rect: [10, -12, 14, -1.5] },
      { name: 'Meeting 3', rect: [14, -12, 18, -1.5] },
      { name: 'Corridor', rect: [-18, -1.5, 18, 1.5], people: 0.3 },
      { name: 'Kitchen', rect: [-18, 1.5, -10, 12] },
      { name: 'Conference', rect: [-10, 1.5, 0, 12] },
      { name: 'Lobby', rect: [0, 1.5, 8, 12], people: 0.5 },
      { name: 'Office A', rect: [8, 1.5, 13, 12] },
      { name: 'Office B', rect: [13, 1.5, 18, 12] },
    ],
    furniture: [
      ...grid(-6, -8.9, 5, 1, 4.2, 0, desk(2.8, 1.4)),
      ...grid(-6, -4.8, 5, 1, 4.2, 0, desk(2.8, 1.4)),
      { x: 8, z: -7, ...table(1.8, 1.0) }, { x: 12, z: -7, ...table(1.8, 1.0) }, { x: 16, z: -7, ...table(1.8, 1.0) },
      { x: -5, z: 7, ...table(6, 1.6) },
      { x: -14, z: 11.4, ...counter(6.5, 0.6) }, { x: -14, z: 6.5, ...table(2.2, 1.0) },
      { x: 6.4, z: 8.5, ...counter(2.0, 0.8) },
      { x: 10.5, z: 8.5, ...desk(1.6, 0.8) }, { x: 15.5, z: 8.5, ...desk(1.6, 0.8) },
    ],
  },

  // ── School wing ──────────────────────────────────────────────
  {
    kind: 'interior',
    id: 'school-wing',
    name: 'School Wing',
    desc: 'Classrooms on both sides of a long corridor, with a lobby and library.',
    tags: ['classrooms', 'long corridor', 'high occupancy'],
    width: 48, depth: 20,
    walls: [
      [-24, -1.5, 24, -1.5], [-24, 1.5, 24, 1.5],
      [-12, -10, -12, -1.5], [0, -10, 0, -1.5], [12, -10, 12, -1.5],
      [-12, 1.5, -12, 10], [0, 1.5, 0, 10], [6, 1.5, 6, 10], [12, 1.5, 12, 10],
    ],
    doors: [
      { x: -21, z: -1.5, w: 1.0 }, { x: -9, z: -1.5, w: 1.0 }, { x: 3, z: -1.5, w: 1.0 }, { x: 15, z: -1.5, w: 1.0 },
      { x: -21, z: 1.5, w: 1.0 }, { x: -9, z: 1.5, w: 1.0 },
      { x: 3, z: 1.5, w: 4.0 }, { x: 9, z: 1.5, w: 1.0 }, { x: 14, z: 1.5, w: 1.6 },
    ],
    exits: [
      { x: -24, z: 0, w: 2.0, label: 'West doors' },
      { x: 24, z: 0, w: 2.0, label: 'East doors' },
      { x: 3, z: 10, w: 2.4, label: 'Main entrance' },
      { x: 20, z: 10, w: 1.4, label: 'Library fire exit' },
    ],
    rooms: [
      { name: 'Class 101', rect: [-24, -10, -12, -1.5], people: 1.5 },
      { name: 'Class 102', rect: [-12, -10, 0, -1.5], people: 1.5 },
      { name: 'Class 103', rect: [0, -10, 12, -1.5], people: 1.5 },
      { name: 'Class 104', rect: [12, -10, 24, -1.5], people: 1.5 },
      { name: 'Corridor', rect: [-24, -1.5, 24, 1.5], people: 0.3 },
      { name: 'Class 105', rect: [-24, 1.5, -12, 10], people: 1.5 },
      { name: 'Class 106', rect: [-12, 1.5, 0, 10], people: 1.5 },
      { name: 'Lobby', rect: [0, 1.5, 6, 10], people: 0.3 },
      { name: 'Office', rect: [6, 1.5, 12, 10], people: 0.5 },
      { name: 'Library', rect: [12, 1.5, 24, 10] },
    ],
    furniture: [
      // Desks: 4 × 3 per classroom, plus a teacher's desk at the front.
      ...[-18, -6, 6, 18].flatMap(cx => [
        ...grid(cx, -5.4, 4, 3, 2.4, 1.6, desk(1.2, 0.6)),
        { x: cx, z: -8.8, ...desk(1.6, 0.8) },
      ]),
      ...[-18, -6].flatMap(cx => [
        ...grid(cx, 6.0, 4, 3, 2.4, 1.6, desk(1.2, 0.6)),
        { x: cx, z: 8.9, ...desk(1.6, 0.8) },
      ]),
      { x: 9, z: 7, ...desk(1.6, 0.8) },
      ...grid(19.5, 5.6, 1, 3, 0, 1.9, shelf(7, 0.5)),
    ],
  },

  // ── Hospital ward ────────────────────────────────────────────
  {
    kind: 'interior',
    id: 'hospital-ward',
    name: 'Hospital Ward',
    desc: 'Two-bed patient rooms along a ward corridor with a nurses\' station.',
    tags: ['patient rooms', 'corridor', 'beds'],
    width: 40, depth: 22,
    walls: [
      [-20, -1.6, 20, -1.6], [-20, 1.6, 20, 1.6],
      ...[-15, -10, -5, 0, 5, 10, 15].map(x => [x, -11, x, -1.6]),
      ...[-15, -10, -5, 0, 8, 13].map(x => [x, 1.6, x, 11]),
    ],
    doors: [
      ...[-17.5, -12.5, -7.5, -2.5, 2.5, 7.5, 12.5, 17.5].map(x => ({ x, z: -1.6, w: 1.2 })),
      ...[-17.5, -12.5, -7.5, -2.5].map(x => ({ x, z: 1.6, w: 1.2 })),
      { x: 4, z: 1.6, w: 6 }, { x: 10.5, z: 1.6, w: 1.0 }, { x: 16.5, z: 1.6, w: 1.2 },
    ],
    exits: [
      { x: -20, z: 0, w: 2.0, label: 'West exit' },
      { x: 20, z: 0, w: 2.0, label: 'East exit' },
      { x: 4, z: 11, w: 1.8, label: 'South exit' },
    ],
    rooms: [
      ...[-17.5, -12.5, -7.5, -2.5, 2.5, 7.5, 12.5, 17.5].map((x, i) => ({ name: `Room ${201 + i}`, rect: [x - 2.5, -11, x + 2.5, -1.6] })),
      { name: 'Corridor', rect: [-20, -1.6, 20, 1.6], people: 0.6 },
      ...[-17.5, -12.5, -7.5, -2.5].map((x, i) => ({ name: `Room ${209 + i}`, rect: [x - 2.5, 1.6, x + 2.5, 11] })),
      { name: 'Nurses\' station', rect: [0, 1.6, 8, 11], people: 0.6 },
      { name: 'Supplies', rect: [8, 1.6, 13, 11], people: 0.2 },
      { name: 'Staff room', rect: [13, 1.6, 20, 11], people: 0.6 },
    ],
    furniture: [
      ...[-17.5, -12.5, -7.5, -2.5, 2.5, 7.5, 12.5, 17.5].flatMap(x => [
        { x: x - 1.1, z: -9.6, ...bed }, { x: x + 1.1, z: -9.6, ...bed },
      ]),
      ...[-17.5, -12.5, -7.5, -2.5].flatMap(x => [
        { x: x - 1.1, z: 9.6, ...bed }, { x: x + 1.1, z: 9.6, ...bed },
      ]),
      { x: 4, z: 4.2, ...counter(5, 0.7) },
      { x: 10.5, z: 6, ...shelf(0.6, 6) },
      { x: 16.5, z: 7, ...table(2.4, 1.2) },
    ],
  },

  // ── Retail store ─────────────────────────────────────────────
  {
    kind: 'interior',
    id: 'retail-store',
    name: 'Retail Store',
    desc: 'Shelving aisles, checkouts at the front and a stockroom at the back.',
    tags: ['aisles', 'checkouts', 'stockroom'],
    width: 40, depth: 30,
    walls: [
      [-20, -9, 20, -9],
    ],
    doors: [
      { x: -12, z: -9, w: 1.8 }, { x: 12, z: -9, w: 1.8 },
    ],
    exits: [
      { x: -8, z: 15, w: 3.0, label: 'Front doors (left)' },
      { x: 8, z: 15, w: 3.0, label: 'Front doors (right)' },
      { x: 0, z: -15, w: 1.6, label: 'Rear fire exit' },
      { x: -20, z: 2, w: 1.6, label: 'Side fire exit' },
    ],
    rooms: [
      { name: 'Sales floor', rect: [-20, -9, 20, 15], people: 1 },
      { name: 'Stockroom', rect: [-20, -15, 20, -9], people: 0.3 },
    ],
    furniture: [
      ...grid(0, -0.5, 8, 1, 4.1, 0, shelf(0.9, 12)),
      ...grid(0, 9.5, 4, 1, 5.2, 0, counter(0.8, 2.6)),
      ...grid(0, -12.3, 4, 1, 9, 0, shelf(5, 1.0)),
    ],
  },

  // ── Event hall ───────────────────────────────────────────────
  {
    kind: 'interior',
    id: 'event-hall',
    name: 'Event Hall',
    desc: 'Banquet hall with tables and a stage, plus kitchen and washrooms.',
    tags: ['tables', 'stage', 'crowded'],
    width: 34, depth: 26,
    walls: [
      [9, -13, 9, 13], [9, 1, 17, 1],
    ],
    doors: [
      { x: 9, z: -6, w: 1.4 }, { x: 9, z: 8, w: 1.2 },
    ],
    exits: [
      { x: -4, z: 13, w: 3.0, label: 'Main doors' },
      { x: -4, z: -13, w: 1.8, label: 'North fire exit' },
      { x: -17, z: 9, w: 1.6, label: 'West fire exit' },
      { x: 17, z: -6, w: 1.2, label: 'Kitchen back door' },
    ],
    rooms: [
      { name: 'Banquet hall', rect: [-13, -13, 9, 13], people: 1 },
      { name: 'Kitchen', rect: [9, -13, 17, 1], people: 0.4 },
      { name: 'Washrooms', rect: [9, 1, 17, 13], people: 0.3 },
    ],
    furniture: [
      { x: -15, z: 0, w: 4, d: 10, h: 0.6, type: 'stage' },
      ...grid(-2.6, -2.0, 5, 5, 3.6, 3.6, table(1.6, 1.6)),
      { x: 13, z: -12.2, ...counter(7, 0.7) }, { x: 13, z: -5, ...counter(3.5, 1.2) },
      ...grid(13, 11.2, 3, 1, 2.2, 0, { w: 1.4, d: 1.2, h: 2.1, type: 'stall' }),
    ],
  },
];
