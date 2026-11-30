# EVAC SIM — Emergency Evacuation Simulator

A browser-based 3D crowd evacuation simulator. Pick a site layout, a hazard type and a few parameters. Then watch simulated occupants react, route around buildings and the hazard, and head for the exits.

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

EVAC SIM is for exploring how site layout, exit availability and hazard type affect an evacuation. It runs as a visual "what-if" sandbox in the browser, with no installation needed for end users. The longer-term goal is to generate datasets from many simulated runs, then train models that predict outcomes before or during a run. Outcomes of interest include clearance time, casualties and exit usage.

## Features

**Setup screen**
- Six structure layouts: Office Complex, School Campus, Hospital, Industrial Warehouse, Stadium / Arena and Hotel / High-rise. Each card has a live blueprint preview.
- Five hazard types: Fire, Gas Leak, Flood, Structural and Explosion.
- Parameters:
  - **Occupants:** 20–200 agents
  - **Panic level:** 1–5; faster movement and reactions, higher casualty risk
  - **Exit count:** 1–6, capped by the layout
  - **Hazard delay:** 0–30 s; the hazard auto-triggers after this much simulated time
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
- **Colour people by** state, local crowd density (people/m²) or walking speed.
- **Floor overlay** shows live crowd density or accumulated usage (person-seconds) as a smoothed heatmap. The legend shows the scale.
- Building name labels and numbered exit signs, which can be turned off.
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
  | T | Switch theme |
  | Esc | Close results, then back to setup |

- Results dialog with evacuated count, casualties, total time, peak density and survival rate. It offers three buttons: **Run again** (new seed), **Replay seed** and **Export JSON**.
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
├── src/
│   ├── styles/
│   │   ├── base.css             # Reset, dark/light theme variables, shared elements
│   │   ├── setup.css            # App bar and scenario setup screen
│   │   └── hud.css              # Workspace: sidebar, viewport overlays, playback bar, status bar
│   └── js/
│       ├── main.js              # Entry point
│       ├── config/
│       │   ├── presets.js       # Structure layouts (buildings + candidate exits)
│       │   ├── hazardTypes.js   # Per-hazard growth, radius, colours, particles
│       │   └── themes.js        # 3D, minimap and preview colours per theme
│       ├── core/
│       │   ├── constants.js     # World, timing and behaviour constants
│       │   └── app.js           # Run lifecycle, fixed-timestep loop, wiring
│       ├── sim/                 # Pure simulation (no Three.js, no DOM; runs in Node)
│       │   ├── simulation.js    # Create / step a run, hazard control, results summary
│       │   ├── agents.js        # Spawning and per-step agent behaviour
│       │   ├── hazard.js        # Hazard placement and growth
│       │   ├── navGrid.js       # Navigation grid and Dijkstra route fields
│       │   ├── world.js         # Buildings, exits, spatial queries, collisions
│       │   ├── density.js       # Local crowd density and floor occupancy/usage grids
│       │   ├── terrain.js       # Terrain height function and O(1) lookup
│       │   └── random.js        # Seeded random number generator
│       ├── render/              # Three.js and canvas drawing
│       │   ├── viewport.js      # Renderer, camera, mouse/touch orbit controls
│       │   ├── sceneView.js     # Scene built from sim state; per-frame sync; disposal
│       │   ├── humanoid.js      # Instanced walking human figures
│       │   ├── heatmap.js       # Floor density / usage overlay
│       │   ├── labels.js        # Building labels and exit signs
│       │   ├── minimap.js       # Overhead 2D minimap
│       │   └── preview.js       # Setup-screen blueprint previews
│       ├── ui/
│       │   ├── setup.js         # Setup screen inputs and seed
│       │   ├── hud.js           # Sidebar stats, overlays, status bar, results dialog
│       │   ├── display.js       # Display options and legend
│       │   ├── controls.js      # Playback bar, app bar and keyboard shortcuts
│       │   ├── icons.js         # Inline SVG icons
│       │   ├── log.js           # Event log
│       │   └── theme.js         # Light/dark theme switching
│       └── utils/               # Colour scale, DOM, formatting, storage and download helpers
├── test/
│   └── simulation.test.js       # Headless tests for the simulation core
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

## Testing

```bash
npm test
```

This runs the headless test suite in `test/` with Node's built-in runner. The suite checks:
- determinism: the same seed gives the same run
- that every layout fully evacuates, with one exit and with all exits
- every hazard type
- sim-time hazard timing and hazard clearing
- that agents never end a step inside a building
- the density measures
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

- The world is a 60 × 60 unit square. A **layout** is a set of axis-aligned building footprints and an ordered list of candidate exits; the exit-count slider uses the first *N*.
- **Terrain** is flat across the site and rolls gently toward the world edges. It is a deterministic sum-of-sines surface sampled to an 81 × 81 grid. It is purely visual: agents move on a flat 2D plane.
- A **navigation grid** of 0.5-unit cells marks building footprints (plus a 0.6-unit clearance) and the world edge as blocked.

### Routing

- For each exit, a Dijkstra search over the navigation grid gives every open cell its walking distance to that exit. This is called a **route field**.
- Each agent targets the exit with the shortest route and steps toward its lowest-distance neighbour cell. Agents walk around buildings and can't get trapped in dead ends.
- While a hazard is active, route fields are rebuilt about once per simulated second as it grows. Cells within 1.3× the hazard radius get a penalty, so routes bend away from it and agents may switch to a safer exit.

### Agents

Each step, an active agent:

1. **Hazard exposure.** Inside the hazard radius it is *in danger* and may become a casualty. The probability per second is `0.03 × panic level × depth`, where depth runs from 0 at the edge to 1 at the centre.
2. **Reaction.** It waits for the evacuation order plus its own reaction delay, which is random and shorter at higher panic. Agents already in danger react immediately.
3. **Arrival.** Within 2.5 units of any exit centre, it is evacuated.
4. **Movement.** The route direction is combined with separation from agents within 1.4 units (using a spatial hash) and local repulsion from the hazard. Velocity is smoothed. Agents in danger move 40% faster.
5. **Collision.** It is pushed out of any building footprint and kept inside the world.

### Crowd density

- **Local density:** for each agent, the number of people within 1.4 m divided by that circle's area, in people/m². It's used to colour figures and for the peak-density statistic.
- **Floor grids:** a 1 m grid records live occupancy and accumulated usage (person-seconds of movement per cell). The heatmap overlay blurs and colours these.

### Hazards

The hazard is a circular zone placed at a random open point near the centre. Once triggered, it grows to a type-specific maximum (`config/hazardTypes.js`):

| Type | Growth (units/s) | Max radius |
|---|---|---|
| Fire | 0.9 | 10 |
| Gas Leak | 1.4 | 14 |
| Flood | 0.6 | 12 |
| Structural | 0.3 | 8 |
| Explosion | 5.0 (starts at 0.5) | 16 |

Clearing the hazard removes it; agents keep evacuating along normal routes.

### Rendering

`render/sceneView.js` builds the Three.js scene from the simulation state once per run, and syncs it every frame. People are five instanced meshes: the body, two arms and two legs. Limbs pivot at the hip and shoulder, the walk cycle advances with the distance walked, and figures turn smoothly toward their direction of travel. All animation is render-only and never feeds back into the simulation. The renderer is reused between runs, and each run's geometries, materials and textures are released when it ends.

## Exported results

**Export JSON** in the results dialog downloads a file with this shape (the values are illustrative):

```jsonc
{
  "format": "evac-sim-run/1",
  "generatedAt": "…",
  "config":   { "presetId": "hospital", "presetName": "Hospital", "hazardType": "explosion", "agentCount": 150,
                "panicLevel": 3, "exitCount": 3, "hazardDelay": 0, "seed": 4242 },
  "outcome":  { "complete": true, "simulatedTime": 69.07, "hazardTriggeredAt": 37.5, "evacuationStartedAt": 38.32,
                "evacuated": 147, "casualties": 3, "remaining": 0, "survivalRate": 0.98, "peakLocalDensity": 1.9 },
  "exits":    [ /* one entry per active exit: { "id", "x", "z", "evacuated" } */ ],
  "timeline": [ /* one sample per simulated second:
                   { "t", "waiting", "moving", "evacuated", "inDanger", "casualties", "meanDensity", "hazardRadius" } */ ]
}
```

The timeline is sampled once per simulated second. A run with an automatic hazard (hazard delay > 0) is fully reproducible from `config`. With a manual trigger, `hazardTriggeredAt` records when the hazard started.

## Known limitations

- **One hazard model for all types.** All hazard types use the same expanding circle; they differ only in parameters and visuals. Flooding does not follow terrain, gas does not drift, and structural collapse doesn't block paths.
- **Single level.** Layouts are 2D footprints. Agents start outdoors between buildings, and building interiors, floors and stairwells are not modelled. Some preset tags, such as "multi-floor", describe the building type only.
- **Exits have unlimited capacity.** There is no queueing or flow limit at exits; crowding only comes from agent separation.
- **Simple casualty model.** It depends only on depth in the hazard zone and panic level. Slow-growing hazards rarely cause casualties, because agents react and leave the zone.
- **Manual triggers aren't in the seed.** Replaying the same seed reproduces the start of a run. A manually triggered hazard depends on when you press the button.
- **CDN-hosted libraries.** Three.js (r128, an older release) and the fonts load from CDNs, so the app needs an internet connection.

## Roadmap

**Done**
- Modular project structure and documentation.
- Simulation core separated from rendering, running headless with a fixed timestep and seeded RNG.
- Grid-based routing (no stuck agents), hazard-aware rerouting, reaction delays.
- Light/dark themes, touch controls, keyboard shortcuts, responsive layout, JSON export, automated tests.
- Analysis-tool interface, walking human figures, density/speed colouring and floor density/usage heatmaps.

**Next: data collection**
- A batch runner (Node) that sweeps layouts, hazards and parameters and writes datasets (JSON/CSV).
- Richer per-run metrics: per-agent travel times, exit congestion over time, hazard exposure.
- Continuous integration running `npm test` on every push.

**Then: predictive modelling**
- Train models on simulated data to predict clearance time, casualties and exit load from scenario parameters.
- Show predictions next to the live simulation, and compare predicted with simulated outcomes.

**Later: richer scenarios**
- Layout editor and custom exits.
- Type-specific hazard behaviour, such as terrain-aware flooding, drifting gas and blocked paths after a collapse.
- Exit capacity and queueing; heterogeneous agents (mobility, familiarity, groups); multi-floor buildings.
- Bundle Three.js locally and upgrade it to a current release.
