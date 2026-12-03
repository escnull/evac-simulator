/**
 * Structure layout presets.
 *
 * Each preset describes a 2D site plan on a 60×60 world (centred on the origin):
 *   - buildings:    axis-aligned boxes (centre x/z, width w, depth d, height h)
 *                   that act as obstacles for agents.
 *   - defaultExits: candidate exit zones, in priority order. The "Exit Count"
 *                   slider uses the first N of these.
 */
export const PRESETS = [
  {
    id: 'office',
    name: 'Office Complex',
    desc: 'Multi-wing corporate layout with corridors and a central atrium.',
    tags: ['corridors', 'multi-floor', 'corporate'],
    buildings: [
      {x:-10, z:-8,  w:10, d:4, h:8,  color:0x2f3a6e, label:'Wing A'},
      {x: 10, z:-8,  w:10, d:4, h:8,  color:0x2f3a6e, label:'Wing B'},
      {x:  0, z:-2,  w:6,  d:6, h:12, color:0x3d2f6e, label:'Atrium'},
      {x:-10, z: 8,  w:8,  d:4, h:6,  color:0x2f3a6e, label:'Annex'},
      {x: 10, z: 8,  w:8,  d:4, h:6,  color:0x2f3a6e, label:'Annex B'},
      {x:  0, z:-14, w:14, d:3, h:5,  color:0x1e2a4e, label:'Lobby'},
    ],
    defaultExits: [{x:-22,z:0},{x:22,z:0},{x:0,z:-24},{x:0,z:22}],
  },
  {
    id: 'school',
    name: 'School Campus',
    desc: 'Open-plan school with classrooms, gym block, and multiple yard exits.',
    tags: ['open plan', 'campus', 'education'],
    buildings: [
      {x:-14, z:-6,  w:8,  d:4, h:4,  color:0x4a3a1e, label:'Classrooms A'},
      {x:  0, z:-6,  w:8,  d:4, h:4,  color:0x4a3a1e, label:'Classrooms B'},
      {x: 14, z:-6,  w:8,  d:4, h:4,  color:0x4a3a1e, label:'Classrooms C'},
      {x:-10, z: 6,  w:5,  d:5, h:6,  color:0x3a2a4a, label:'Gym'},
      {x:  5, z: 7,  w:8,  d:4, h:3,  color:0x2a3a2a, label:'Cafeteria'},
      {x: -4, z:-14, w:4,  d:3, h:3,  color:0x1e3a3e, label:'Admin'},
    ],
    defaultExits: [{x:-24,z:8},{x:24,z:8},{x:0,z:-24},{x:-10,z:20},{x:10,z:20}],
  },
  {
    id: 'hospital',
    name: 'Hospital',
    desc: 'Dense ward layout with narrow corridors and critical bottlenecks.',
    tags: ['high density', 'corridors', 'critical'],
    buildings: [
      {x: -9, z:-10, w:6,  d:12, h:7,  color:0x1a3a4a, label:'Ward A'},
      {x:  9, z:-10, w:6,  d:12, h:7,  color:0x1a3a4a, label:'Ward B'},
      {x:  0, z: -8, w:5,  d:8,  h:10, color:0x2a2a5a, label:'Main Block'},
      {x:-12, z:  6, w:4,  d:6,  h:5,  color:0x1a3a4a, label:'ICU'},
      {x: 12, z:  6, w:4,  d:6,  h:5,  color:0x1a3a4a, label:'Surgery'},
      {x:  0, z:-16, w:8,  d:3,  h:4,  color:0x1a2a3a, label:'ER'},
    ],
    defaultExits: [{x:-24,z:-10},{x:24,z:-10},{x:0,z:-24},{x:0,z:22}],
  },
  {
    id: 'warehouse',
    name: 'Industrial Warehouse',
    desc: 'Large open warehouse with racking clusters and limited exits.',
    tags: ['industrial', 'open', 'bottlenecks'],
    buildings: [
      {x:-12, z:-8,  w:5,  d:8,  h:9,  color:0x3a3a2a, label:'Rack A'},
      {x: -2, z:-8,  w:5,  d:8,  h:9,  color:0x3a3a2a, label:'Rack B'},
      {x:  8, z:-8,  w:5,  d:8,  h:9,  color:0x3a3a2a, label:'Rack C'},
      {x:-12, z: 4,  w:5,  d:6,  h:9,  color:0x3a3a2a, label:'Rack D'},
      {x:  8, z: 4,  w:5,  d:6,  h:9,  color:0x3a3a2a, label:'Rack E'},
      {x:  0, z: 5,  w:4,  d:4,  h:5,  color:0x2a2a3a, label:'Office'},
    ],
    defaultExits: [{x:-24,z:0},{x:24,z:0},{x:0,z:22}],
  },
  {
    id: 'stadium',
    name: 'Stadium / Arena',
    desc: 'Ring-shaped arena with central pitch and radial exit corridors.',
    tags: ['high capacity', 'radial', 'sports'],
    buildings: [
      {x:-18, z:-4,  w:5,  d:10, h:6,  color:0x2a4a2a, label:'Stand W'},
      {x: 18, z:-4,  w:5,  d:10, h:6,  color:0x2a4a2a, label:'Stand E'},
      {x:  0, z:-16, w:18, d:5,  h:6,  color:0x2a4a2a, label:'Stand N'},
      {x:  0, z: 12, w:18, d:5,  h:6,  color:0x2a4a2a, label:'Stand S'},
      {x:-12, z:-12, w:4,  d:4,  h:5,  color:0x1a3a1a, label:'Corner NW'},
      {x: 12, z:-12, w:4,  d:4,  h:5,  color:0x1a3a1a, label:'Corner NE'},
    ],
    defaultExits: [{x:-24,z:-14},{x:24,z:-14},{x:-24,z:14},{x:24,z:14},{x:0,z:-24},{x:0,z:22}],
  },
  {
    id: 'hotel',
    name: 'Hotel / High-rise',
    desc: 'Tall tower with floor plates and a tight central core.',
    tags: ['high-rise', 'vertical', 'stairwells'],
    buildings: [
      {x:  0, z: 0,  w:8,  d:8,  h:18, color:0x3a2a5a, label:'Tower'},
      {x:-10, z:-4,  w:4,  d:6,  h:5,  color:0x2a2a4a, label:'Annex L'},
      {x: 10, z:-4,  w:4,  d:6,  h:5,  color:0x2a2a4a, label:'Annex R'},
      {x:  0, z:-10, w:10, d:3,  h:4,  color:0x1a1a3a, label:'Lobby'},
      {x:-14, z: 8,  w:4,  d:4,  h:4,  color:0x1a2a3a, label:'Parking A'},
      {x: 14, z: 8,  w:4,  d:4,  h:4,  color:0x1a2a3a, label:'Parking B'},
    ],
    defaultExits: [{x:-22,z:-12},{x:22,z:-12},{x:-22,z:12},{x:22,z:12}],
  },
];
