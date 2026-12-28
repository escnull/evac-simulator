/**
 * Data about people: walking speeds by mobility, and how long people take to
 * respond to an alarm. Published values name their source; anything marked
 * ASSUMPTION is our own choice and should be replaced when better data turns up.
 * Full references are in docs/BEHAVIOUR.md.
 *
 * Speed quantiles are [minimum, lower quartile, upper quartile, maximum] in m/s
 * on the flat, from Boyce et al. (1999), reprinted in BRANZ SR318 (2014), Table 3.
 */
export const MOBILITY = {
  none: { label: 'No impairment', aid: null },
  unaided: { label: 'Impaired, no aid', aid: null, share: 42, speed: [0.24, 0.70, 1.02, 1.68] },
  stick: { label: 'Walking stick', aid: 'stick', share: 26, speed: [0.26, 0.49, 1.08, 1.60] },
  frame: { label: 'Walking frame', aid: 'frame', share: 8, speed: [0.10, 0.34, 0.83, 1.02] },
  crutches: { label: 'Crutches', aid: 'crutches', share: 5, speed: [0.63, 0.67, 1.24, 1.35] },
  // Wheelchairs: the sources give means only (0.69 and 0.89 m/s). ASSUMPTION: spread of ±30%.
  manualChair: { label: 'Manual wheelchair', aid: 'chair', share: 10, speed: [0.48, 0.59, 0.79, 0.90], stepFree: true },
  electricChair: { label: 'Electric wheelchair', aid: 'chair', share: 2, speed: [0.62, 0.76, 1.02, 1.16], stepFree: true },
  // Can't walk or wheel themselves out: needs someone with an evacuation chair.
  assisted: { label: 'Needs assistance', aid: 'chair', share: 7, speed: [0, 0, 0, 0], needsHelp: true },
};
// Shares: the four walking groups keep the proportions of the 101 people measured
// by Boyce et al. (52 : 33 : 10 : 6). ASSUMPTION: 12% wheelchair users and 7% needing assistance.

/** Evacuation chair handling, from the HEPTAD hospital evacuation tool (University of Greenwich). */
export const EVAC_CHAIR = {
  prepTime: 29,    // seconds to get someone into the chair
  maxSpeed: 1.54,  // m/s on the flat; the helper's own speed applies if lower
};

/**
 * Response time (alarm to starting to leave) as gamma distributions, in
 * seconds, from Lovreglio, Kuligowski, Gwynne and Boyce (2019), "A
 * pre-evacuation database for use in egress simulations". Mostly unannounced drills.
 * mean = shape × scale.
 */
export const RESPONSE_TIMES = {
  office:   { label: 'offices', shape: 1.291, scale: 103.901 },
  // The school data treats each classroom as one group, so a room shares one delay here too.
  school:   { label: 'schools', shape: 0.757, scale: 30.111, byRoom: true },
  hospital: { label: 'hospital outpatients', shape: 5.595, scale: 8.460 },
  retail:   { label: 'shops', shape: 3.005, scale: 14.564 },
  assembly: { label: 'theatres', shape: 5.544, scale: 9.949 },
  hotel:    { label: 'hotels', shape: 2.787, scale: 29.503 },
};
export const DEFAULT_OCCUPANCY = 'office';

/** ASSUMPTION: longest response time drawn, in seconds (cuts the extreme tail). */
export const MAX_RESPONSE_TIME = 600;

/** Average response time in seconds for a building type. */
export function meanResponseTime(occupancy) {
  const r = RESPONSE_TIMES[occupancy] ?? RESPONSE_TIMES[DEFAULT_OCCUPANCY];
  return r.shape * r.scale;
}

/** How people who ignore or miss the alarm are won over, and how closed exits are noticed. */
export const BEHAVIOUR = {
  /** Share of people who take in a standard sign in view (38%: Galea, Xie and Lawrence, 2014). */
  signNoticeRate: 0.38,
  // The rest are ASSUMPTIONS.
  signDistance: { interior: 5, site: 10 },   // m: a "closed" sign can be read from here
  doorDistance: { interior: 1.5, site: 2.5 }, // m: anyone this close finds the exit closed
  tellDistance: 1.5,     // m: people turning back tell others this close who are still heading there
  queueNotice: 2,        // s: people stuck this long within sign distance work it out
  cueRadius: 8,          // m: how far away someone notices others leaving
  cueCount: { unheard: 2, sceptical: 3 }, // people seen leaving at once before they follow
  cueInterval: 0.5,      // s between checks of the surroundings
  followDelay: [2, 6],   // s from being convinced to starting to leave
  hazardSight: 3,        // m beyond the hazard's edge at which it can be seen
  helpRange: 25,         // m: how far someone will walk to help
  rescueWait: 60,        // s: end the run this long after only people awaiting rescue remain
};
