# EVAC SIM — Emergency Evacuation Simulator

A browser-based 3D crowd evacuation simulator. Pick a building interior (or an outdoor site), a hazard and a few crowd parameters. Then watch occupants leave their rooms, queue at doorways, avoid the spreading hazard and head for the exits.

EVAC SIM is a **rule-based, deterministic simulation** with a real-time 3D view. Its core runs headless, every run can be reproduced from a seed, and results can be exported as JSON. This makes it the foundation for a planned **predictive, machine-learning-assisted evacuation simulator** (see [Roadmap](#roadmap)). No AI or ML features are implemented yet.

---

## Contents

- [Purpose](#purpose)
- [Features](#features)
- [Technologies](#technologies)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Testing](#testing)
- [Deployment](#deployment)
- [How the simulation works](#how-the-simulation-works)
- [Exported results](#exported-results)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)

---

## Purpose

EVAC SIM is for exploring how a building's layout, its open exits and the type of hazard affect an evacuation. It runs as a visual "what-if" sandbox in the browser, with no installation needed for end users. The longer-term goal is to generate datasets from many simulated runs, then train models that predict outcomes before or during a run. Outcomes of interest include clearance time, casualties and exit usage.

## Features

**Setup screen**
- **Building interiors** (the main mode), each a single floor with walls, doors, named rooms, furniture and several exit doors:

  | Layout | Size | Highlights |
  |---|---|---|
  | Office Floor | 36 × 24 m | open-plan desks, three meeting rooms, kitchen, conference room, lobby |
  | School Wing | 48 × 20 m | six classrooms with desk rows along a long corridor, lobby, library |
  | Hospital Ward | 40 × 22 m | twelve two-bed patient rooms, nurses' station, supplies, staff room |
  | Retail Store | 40 × 30 m | eight shelving aisles, checkouts, stockroom |
  | Event Hall | 34 × 26 m | banquet tables, stage, kitchen, washrooms |

- **Outdoor sites** (six 60 × 60 m sites where people evacuate from the grounds between buildings): Office Campus, School Campus, Hospital Campus, Warehouse Yard, Stadium Grounds and Hotel Towers.
- Each layout card shows a live plan preview, its size, number of areas and exits.
- Five hazard types: Fire, Gas Leak, Flood, Structural and Explosion.
- Parameters:
  - **Occupants:** 20–200 agents
  - **Panic level:** 1–5; faster movement and reactions, higher casualty risk
  - **Exits in use:** how many of the layout's exits are used, in priority order (main entrance first); the others are shut
  - **Hazard delay:** 0–30 s; the hazard auto-triggers after this much simulated time
- People and alarm ([how it works, with sources](docs/BEHAVIOUR.md)):
  - **Reduced mobility:** people with walking aids or wheelchairs, and people who need someone to help them out
  - **Don't hear the alarm** and **Assume a false alarm:** people who stay until something convinces them to leave
  - **Closed exits:** exits that nobody knows are closed until they get near
  - **Response time:** realistic for the type of building, or quick
- **Random seed.** The same seed and settings reproduce the same starting state and, for automatic hazards, the same run.
- **Light and dark themes.** The theme follows your system setting until you pick one, and your choice is remembered.
- Keyboard accessible: arrow keys move through layouts and hazards, and Enter or Space selects.

**Simulation workspace**
- Analysis-tool layout:
  - an app bar with a scenario summary
  - a sidebar with occupant statistics, the hazard panel, display options, legend and event log
  - a 3D viewport with a playback bar
  - a status bar with phase, time, speed, risk, casualties, seed and frame rate
- **People are drawn as walking human figures.** Each has a head, torso, and arms and legs that swing as they walk. Figures face their direction of travel, and casualties lie down. All figures are GPU-instanced, so 200 people render quickly.
- **Colour people by** state, local crowd density (people/m²), walking speed or mobility.
- **Response time panel:** average, median and 90th percentile time from the alarm to starting to leave.
- **Alarm sound:** a quiet three-tone evacuation signal, which can be muted.
- **Floor overlay** shows live crowd density or accumulated usage (person-seconds) as a smoothed heatmap. The legend shows the scale.
- Room name labels (interiors) or building labels (sites) and named exit signs, which can be turned off.
- The hazard is drawn as a tinted zone on the floor that visibly spreads through doorways and along corridors, with embers or gas puffs and a flickering light at its origin.
- Camera:
  - mouse: drag to orbit, right-drag or Shift-drag to pan, scroll to zoom
  - touch: drag to orbit, pinch to zoom and pan
  - perspective and top-view buttons
- Viewport overlays: a phase indicator, an "Exited n / N" counter and a plan-view minimap.
- Hazard zone grows over time with an outlined boundary. Fire and explosion show ember particles; gas shows cloud puffs.
- Playback bar: replay (same seed), pause/play, speed from 0.5× to 6×, trigger/clear hazard, and view buttons.
- Keyboard shortcuts:

  | Key | Action |
  |---|---|
  | Space | Pause / play |
  | H | Trigger / clear hazard |
  | + / − | Faster / slower |
  | R | Replay (same seed) |
  | V | Perspective / top view |
  | M | Alarm sound on / off |
  | T | Switch theme |
  | Esc | Close results, then back to setup |

- Results dialog with evacuated count, casualties, people still inside and why, total time, peak density and average response time, split into time to respond and time to get out. It offers three buttons: **Run again** (new seed), **Replay seed** and **Export JSON**.
- Responsive layout: on tablets and phones the sidebar becomes a slide-out panel. Display choices are remembered, and the reduced-motion system setting is respected.

## Technologies

| Area | Technology |
|---|---|
| 3D rendering | [Three.js](https://threejs.org/) r128, loaded from the cdnjs CDN as a global `THREE` |
| Application code | Vanilla JavaScript, as native ES modules (no framework, no bundler) |
| UI | HTML and CSS with custom-property themes. The minimap and previews use the Canvas 2D API |
| Tests | Node.js built-in test runner (`node:test`), with no dependencies |
| Fonts | Google Fonts (Inter, JetBrains Mono), with system fallbacks |
| Hosting | Vercel, as a static site with no build step |

## Project structure

```
evac-simulator/
├── index.html                   # Page markup; loads CSS, Three.js and src/js/main.js
├── docs/
│   ├── BEHAVIOUR.md             # How people behave, with sources and assumptions
│   ├── LAYOUT_FORMAT.md         # The floor-plan file format, field by field
│   └── layout.schema.json       # The same format as a JSON Schema (for other tools)
├── src/
│   ├── data/
│   │   └── layouts/             # Built-in layouts as JSON files + index.json listing them
│   ├── styles/
│   │   ├── base.css             # Reset, dark/light theme variables, shared elements
│   │   ├── setup.css            # App bar and scenario setup screen
│   │   └── hud.css              # Workspace: sidebar, viewport overlays, playback bar, status bar
│   └── js/
│       ├── main.js              # Entry point
│       ├── config/
│       │   ├── layouts/
│       │   │   └── index.js     # Loads the JSON layouts; built-in and imported lists
│       │   ├── occupants.js     # Mobility groups, response times and behaviour settings, with sources
│       │   ├── hazardTypes.js   # Per-hazard growth, radius, colours, particles
│       │   └── themes.js        # 3D, minimap and preview colours per theme
│       ├── core/
│       │   ├── constants.js     # Per-mode scales, timing and behaviour constants
│       │   └── app.js           # Run lifecycle, fixed-timestep loop, wiring
│       ├── sim/                 # Pure simulation (no Three.js, no DOM; runs in Node)
│       │   ├── simulation.js    # Create / step a run, hazard control, results summary
│       │   ├── agents.js        # Spawning and per-step agent behaviour
│       │   ├── behaviour.js     # Traits, response to the alarm, closed exits, helping others
│       │   ├── hazard.js        # Hazard placement and growth
│       │   ├── floorplan.js     # Layout → walls with door openings, obstacles, rooms, exit zones
│       │   ├── layoutSchema.js  # Validates layout files and explains every error
│       │   ├── layoutCheck.js   # Playability check: sealed rooms, unreachable exits
│       │   ├── navGrid.js       # Navigation grid and Dijkstra distance fields (routes, hazard)
│       │   ├── world.js         # World for one run: scale, obstacles, spawning, collisions
│       │   ├── density.js       # Local crowd density and floor occupancy/usage grids
│       │   ├── terrain.js       # Terrain height function and O(1) lookup
│       │   └── random.js        # Seeded random number generator
│       ├── render/              # Three.js and canvas drawing
│       │   ├── viewport.js      # Renderer, camera, mouse/touch orbit controls
│       │   ├── sceneView.js     # Scene built from sim state; per-frame sync; disposal
│       │   ├── humanoid.js      # Instanced walking human figures
│       │   ├── heatmap.js       # Floor density / usage overlay
│       │   ├── hazardOverlay.js # Spreading hazard zone drawn on the floor
│       │   ├── planDrawing.js   # 2D floor plans for the minimap and setup previews
│       │   ├── labels.js        # Room/building labels and exit signs
│       │   ├── minimap.js       # Overhead 2D minimap
│       │   └── preview.js       # Setup-screen plan previews
│       ├── ui/
│       │   ├── setup.js         # Setup screen: layout tabs, import/export, inputs and seed
│       │   ├── importedLayouts.js # Import, store (localStorage) and download floor plans
│       │   ├── hud.js           # Sidebar stats, overlays, status bar, results dialog
│       │   ├── display.js       # Display options and legend
│       │   ├── controls.js      # Playback bar, app bar and keyboard shortcuts
│       │   ├── icons.js         # Inline SVG icons
│       │   ├── alarm.js         # Alarm sound (Web Audio)
│       │   ├── log.js           # Event log
│       │   └── theme.js         # Light/dark theme switching
│       └── utils/               # Colour scale, DOM, formatting, storage and download helpers
├── test/
│   ├── simulation.test.js       # Headless tests for the simulation core
│   ├── behaviour.test.js        # Mobility, alarm response, closed exits, response times
│   └── layouts.test.js          # Layout files, validation messages, import/export
├── package.json                 # Dev server and test scripts (no dependencies)
├── .editorconfig
├── .gitignore
└── README.md
```

**Dependency direction:** `main` → `core/app` → `ui` / `render` / `sim` → `config` / `utils`. The `sim/` modules never import from `render/` or `ui/`, so the simulation can run without a browser.

## Getting started

### Prerequisites

- A modern browser with WebGL (Chrome, Edge, Firefox or Safari).
- An internet connection, to load Three.js and the fonts from their CDNs.
- A way to serve the folder locally:
  - **Node.js 18+**, or
  - **Python 3**, or
  - the VS Code **Live Server** extension.

> **Why a server?** The app uses native ES modules. Browsers block module imports from `file://` URLs, so opening `index.html` by double-clicking won't work. Serve the folder over `http://localhost` instead.

### Run locally

```bash
git clone https://github.com/escnull/evac-simulator.git
cd evac-simulator

npm run dev                    # http://localhost:3000  (or: python3 -m http.server 3000)
```

There is no build step. Edit any file under `src/` and refresh the browser.

### Using the simulator

1. Choose a layout, a hazard, the parameters and, optionally, a seed. Click **Launch Simulation**.
2. Press **Trigger Hazard** (or **H**), or set a hazard delay so it starts on its own.
3. Orbit and zoom the camera. Use the control bar or the keyboard shortcuts to pause, change speed, clear the hazard, replay, or switch theme.
4. When the run finishes, export the results or start another run.

### Your own floor plans

Floor plans are plain JSON files in the `evac-sim-layout/1` format ([docs/LAYOUT_FORMAT.md](docs/LAYOUT_FORMAT.md)).

1. Select any built-in layout and click **Download JSON** to get a template.
2. Edit it: change the size, walls, doors, exits, rooms and furniture (units are metres).
3. Click **Import JSON**. The file is checked and any problems are listed by field, for example `exits[0]: must lie on the outer wall`. Warnings flag plans that load but won't play well, such as a room with no door.
4. Imported plans appear under the **Imported** tab and are kept in this browser only. Nothing is uploaded.

## Testing

```bash
npm test
```

This runs the headless test suite in `test/` with Node's built-in runner. The suite checks:
- determinism: the same seed gives the same run
- that every layout fully evacuates, with one exit and with all exits
- every hazard type, and that hazards spread through doorways rather than walls
- that door openings keep their full width, every room is reachable, and exits sit outside
- that a single exit door limits flow to a realistic rate, and that speed falls with crowd density
- sim-time hazard timing and hazard clearing
- that people never end a step inside a wall, furniture or building
- the density measures
- mobility, helping, missed alarms, closed exits and response times
- the exported summary

## Deployment

The site is fully static. On Vercel, use these settings:

- **Framework preset:** Other
- **Build command:** none
- **Output directory:** the repository root

`index.html` stays at the root and all asset paths are relative. `package.json` has no dependencies and no `build` script, so Vercel serves the files as they are.

## How the simulation works

### Engine

- The simulation (`src/js/sim/`) is plain JavaScript data and functions. It can be driven headless:

  ```js
  const sim = createSimulation({ preset, hazardType, agentCount, panicLevel, exitCount, hazardDelay, seed });
  while (!sim.complete) stepSimulation(sim, FIXED_DT);
  ```

- It advances in **fixed steps of 1/60 simulated second**. The speed setting only changes how many steps run per rendered frame, so results don't depend on frame rate or speed.
- All randomness comes from one **seeded generator** (mulberry32). That covers spawn points, agent speeds and reaction delays, hazard placement and casualty rolls.
- **Phases:** Standby → Hazard Triggered (alert) → Evacuation Active → Complete. The auto-hazard delay, the 0.8 s alert period and the agents' reaction delays are all measured in simulated time, so pausing freezes them.

### World

- A **layout** describes either a building interior or an outdoor site. Built-in layouts are JSON files in `src/data/layouts/`, loaded at start-up and checked by `sim/layoutSchema.js`; imported files go through the same check.
  - **Interiors** list interior walls as line segments, doors as openings cut into them, exit doors in the outer wall, named rooms and furniture. `sim/floorplan.js` adds the outer walls, cuts every door opening at its full clear width, and turns walls and furniture into box obstacles. Each exit zone sits just outside its door, and a 5 m strip of open ground surrounds the building.
  - **Sites** list building blocks on a 60 × 60 m plot and the exit zones around it.
- Units are metres. Each mode has its own scale settings (`SCALES` in `core/constants.js`):

  | Setting | Interiors | Sites |
  |---|---|---|
  | Navigation cell | 0.25 m | 0.5 m |
  | Clearance from obstacles | 0.3 m | 0.6 m |
  | Body radius | 0.25 m | 0.35 m |
  | Exit zone radius | 1.3 m | 2.5 m |
  | Personal space | 0.75 m | 1.4 m |

- **Terrain:** interiors are level. Sites roll gently toward the edges (visual only; people move on a flat 2D plane).
- A **navigation grid** over the whole world marks obstacles (plus the clearance) and the world edge as blocked.

### Routing

- For each open exit, a Dijkstra search over the navigation grid gives every open cell its walking distance to that exit. This is called a **route field**.
- Each person targets the exit with the shortest route and steps toward the lowest-distance neighbouring cell. They walk around walls and furniture, through doors, and can't get trapped in dead ends.
- While the hazard is active, route fields are rebuilt about once per simulated second as it spreads. Cells near the hazard zone cost more to cross, so routes bend away from it, and people may switch to a safer exit.

### Agents

Indoors, people start inside rooms, spread in proportion to each room's floor area and its expected occupancy. On sites, they start on open ground. Each step, an active person:

1. **Hazard exposure.** Inside the hazard zone they are *in danger* and may become a casualty. The probability per second is `0.03 × panic level × depth`, where depth runs from 0 at the zone's edge to 1 at its origin.
2. **Response.** They wait for the evacuation order plus their own response time. People who missed or doubt the alarm wait for a reason to leave, and people who need help wait for a helper (see [docs/BEHAVIOUR.md](docs/BEHAVIOUR.md)). Anyone already in danger reacts immediately.
3. **Arrival.** Within the exit zone radius of any open exit, they are evacuated.
4. **Movement.** The route direction is combined with separation from nearby people and a push away from the hazard (along the way it spreads, never through walls). **Walking speed falls with crowd density**, following the SFPE engineering relation *S = k(1 − 0.266·D)*. People in danger move 40% faster, unless they have a mobility impairment.
5. **Collisions.** They are pushed out of walls, furniture and buildings, and overlapping bodies are pushed apart, so people can't pass through each other.
6. **Jams.** Anyone who has barely moved for over a second starts shuffling sideways (seeded random). This breaks up the "arching" that forms when a crowd pushes into a narrow doorway.

Together, these make doorways act as bottlenecks. In the tests, 200 people leaving by one 2.4 m door flow at roughly 1 person per metre of door width per second, close to observed values.

### Crowd density

- **Local density:** for each person, the number of people within 1 m (interiors) or 1.4 m (sites) divided by that circle's area, in people/m². It colours figures, slows walking speed and gives the peak-density statistic.
- **Floor grids:** a 0.5 m (interiors) or 1 m (sites) grid records live occupancy and accumulated usage (person-seconds of movement per cell). The heatmap overlay blurs and colours these. The density colour scale tops out at 4 people/m² indoors and 2 people/m² outdoors.

### Hazards

The hazard starts at a random point: inside a random room for interiors, or on open ground near the centre for sites. Once triggered, it **spreads through open space**. It covers every point whose walking distance from its origin, measured around walls and through doors, is less than its current spread radius. Indoors, smoke or fire therefore reaches a room only through its doorway, and it can follow a corridor or flow out of an exit door.

The spread grows to a type-specific maximum (`config/hazardTypes.js`):

| Type | Growth (m/s) | Maximum spread |
|---|---|---|
| Fire | 0.9 | 10 m |
| Gas Leak | 1.4 | 14 m |
| Flood | 0.6 | 12 m |
| Structural | 0.3 | 8 m |
| Explosion | 5.0 (starts at 0.5 m) | 16 m |

Clearing the hazard removes it; people keep evacuating along normal routes.

### Rendering

`render/sceneView.js` builds the Three.js scene from the simulation state once per run, and syncs it every frame. Interiors get a floor with a 1 m grid, walls, furniture coloured by type, room labels, exit door thresholds and signs. The hazard zone is a canvas texture on the floor, coloured from the same walking-distance field the simulation uses, and the minimap draws that same texture. People are five instanced meshes: the body, two arms and two legs. Limbs pivot at the hip and shoulder, the walk cycle advances with the distance walked, and figures turn smoothly toward their direction of travel. All animation is render-only and never feeds back into the simulation. The renderer is reused between runs, and each run's geometries, materials and textures are released when it ends.

## Exported results

**Export JSON** in the results dialog downloads a file with this shape (the values are illustrative):

```jsonc
{
  "format": "evac-sim-run/1",
  "generatedAt": "…",
  "config":   { "presetId": "hospital", "presetName": "Hospital", "hazardType": "explosion", "agentCount": 150,
                "panicLevel": 3, "exitCount": 3, "closedExits": 0, "mobilityPct": 10, "unheardPct": 5, "scepticalPct": 10,
                "responseModel": "observed", "hazardDelay": 0, "seed": 4242 },
  "outcome":  { "complete": true, "simulatedTime": 69.07, "hazardTriggeredAt": 37.5, "evacuationStartedAt": 38.32,
                "evacuated": 147, "casualties": 3, "remaining": 0,
                "remainingIgnoredAlarm": 0, "remainingAwaitingHelp": 0, "survivalRate": 0.98, "peakLocalDensity": 1.9 },
  "exits":    [ /* one entry per active exit: { "id", "x", "z", "evacuated", "closed", "foundClosedBy" } */ ],
  "people":   { /* count, evacuated, casualties and last time out, by mobility and by reaction to the alarm */ },
  "responseTime": { "count": 150, "mean": 41.2, "median": 39.5, "p90": 66.0 },
  "timeline": [ /* one sample per simulated second:
                   { "t", "waiting", "staying", "awaitingHelp", "moving", "evacuated", "inDanger", "casualties", "meanDensity", "hazardRadius" } */ ]
}
```

The timeline is sampled once per simulated second. A run with an automatic hazard (hazard delay > 0) is fully reproducible from `config`. With a manual trigger, `hazardTriggeredAt` records when the hazard started.

## Known limitations

- **One floor only.** Interiors are single storeys, with no stairs or lifts; exits on stair cores are treated as leading straight outside.
- **One spreading model for all hazards.** All types spread through open space the same way; they differ in speed, reach and visuals. Smoke does not fill rooms by volume, flooding does not follow floor level, and a structural collapse does not block paths.
- **Doors don't change during a run.** An exit is open or closed from the start.
- **Simple people.** There are no groups, staff guidance or exit familiarity. Several behaviour settings are assumptions, listed in [docs/BEHAVIOUR.md](docs/BEHAVIOUR.md).
- **Simple casualty model.** It depends only on depth in the hazard zone and panic level.
- **Manual triggers aren't in the seed.** Replaying the same seed reproduces the start of a run; a manually triggered hazard depends on when you press the button.
- **CDN-hosted libraries.** Three.js (r128, an older release) and the fonts load from CDNs, so the app needs an internet connection.

## Roadmap

**Done**
- Modular project structure and documentation.
- Simulation core separated from rendering, running headless with a fixed timestep and seeded RNG.
- Grid-based routing (no stuck agents), hazard-aware rerouting, reaction delays.
- Light/dark themes, touch controls, keyboard shortcuts, responsive layout, JSON export, automated tests.
- Analysis-tool interface, walking human figures, density/speed colouring and floor density/usage heatmaps.
- Building interiors: walls, doors, rooms, furniture and exit doors; hazards that spread through doorways; density-dependent walking speed, body collisions and doorway queues.
- Floor plans as a documented JSON format, with import, validation, playability checks and download.
- Reduced mobility and helpers, missed and doubted alarms, closed exits, realistic response times, and an alarm sound.

**Next: CAD import**
- Read DXF drawings in the browser and convert walls, doors and rooms to the layout format.
- A Python converter (DWG/DXF → layout JSON) and, later, an API for heavier processing.

**Next: data collection**
- A batch runner (Node) that sweeps layouts, hazards and parameters and writes datasets (JSON/CSV).
- Richer per-run metrics: per-agent travel times, exit congestion over time, hazard exposure.
- Continuous integration running `npm test` on every push.

**Then: predictive modelling**
- Train models on simulated data to predict clearance time, casualties and exit load from scenario parameters.
- Show predictions next to the live simulation, and compare predicted with simulated outcomes.

**Later: richer scenarios**
- Floor-plan editor, and importing plans from images or CAD.
- Multi-storey buildings with stairs.
- Type-specific hazard behaviour (smoke filling rooms, blocked paths after a collapse) and exits that close during a run.
- Groups, staff guidance and exit familiarity.
- Bundle Three.js locally and upgrade it to a current release.
