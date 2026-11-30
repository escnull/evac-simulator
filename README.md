# EVAC SIM — Emergency Evacuation Simulator

A browser-based 3D crowd evacuation simulator. Pick a site layout, a hazard type and a few parameters. Then watch simulated occupants react to the hazard, steer around buildings and each other, and head for the exits.

The project is currently a **rule-based, real-time visual simulation**. It is being restructured to support a planned **predictive, machine-learning-assisted evacuation simulator** (see [Roadmap](#roadmap)). No AI or ML features are implemented yet.

---

## Contents

- [Purpose](#purpose)
- [Current features](#current-features)
- [Technologies](#technologies)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [How the simulation works](#how-the-simulation-works)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)

---

## Purpose

EVAC SIM is for exploring how site layout, exit availability and hazard type affect an evacuation. It runs as a visual "what-if" sandbox in the browser, with no installation needed for end users. The longer-term goal is to use runs of this simulator as a source of data, and later to add models that predict evacuation outcomes (such as clearance time, casualties and exit congestion) before or during a run.

## Current features

**Setup screen**
- Six structure layouts: Office Complex, School Campus, Hospital, Industrial Warehouse, Stadium / Arena and Hotel / High-rise. Each card has a live blueprint preview.
- Five hazard types: Fire, Gas Leak, Flood, Structural and Explosion.
- Parameters:
  - **Occupants**: 20–200 agents
  - **Panic level**: 1–5; raises agent speed and casualty probability
  - **Exit count**: 1–6, capped by the number of exits the layout defines
  - **Hazard delay**: 0–30 s; if set, the hazard triggers automatically after this delay

**Simulation view**
- 3D scene with shadows, fog, rolling terrain, building blocks and pulsing exit zones.
- Orbit camera: drag to rotate, scroll to zoom.
- Agents are coloured by state: idle, evacuating, in danger, or casualty.
- Hazard sphere grows over time. Fire and explosion show ember particles; gas shows cloud puffs.
- HUD:
  - top bar with elapsed time, agents, evacuated, casualties and at-risk counts, plus a status badge
  - evacuation progress bar and per-state counts
  - phase indicator: Standby → Hazard Triggered → Evacuation Active → Complete
  - legend
  - overhead minimap
  - hazard panel showing radius, agents in the zone and growth rate
  - timestamped event log
- Controls: Setup, Reset, Pause/Play, speed from 0.5× to 6×, and Trigger/Clear Hazard.
- Completion overlay with the evacuated count, casualty count, total time and survival rate, plus a Run Again button.

## Technologies

| Area | Technology |
|---|---|
| 3D rendering | [Three.js](https://threejs.org/) r128, loaded from the cdnjs CDN as a global `THREE` |
| Application code | Vanilla JavaScript, as native ES modules (no framework, no bundler) |
| UI | HTML and CSS. The 2D minimap and preset previews use the Canvas 2D API |
| Fonts | Google Fonts (Share Tech Mono, Barlow Condensed) |
| Hosting | Vercel, as a static site with no build step |

## Project structure

```
evac-simulator/
├── index.html                  # Markup for the setup screen and HUD; loads CSS, Three.js and main.js
├── src/
│   ├── styles/
│   │   ├── base.css            # Fonts, reset, theme variables
│   │   ├── setup.css           # Setup / configuration screen
│   │   └── hud.css             # In-simulation HUD, controls, overlays
│   └── js/
│       ├── main.js             # Entry point: wires up the setup screen, controls and resize
│       ├── config/
│       │   ├── presets.js      # Structure layouts (buildings + candidate exits)
│       │   └── hazardTypes.js  # Per-hazard growth rate, max radius, colours, particles
│       ├── core/
│       │   ├── constants.js    # World size, terrain grid, minimap size, agent colours
│       │   ├── state.js        # Shared mutable simulation state
│       │   ├── simulation.js   # Launch / stop a run
│       │   └── loop.js         # requestAnimationFrame loop and completion check
│       ├── sim/
│       │   ├── agents.js       # Agent spawning and the per-step behaviour update
│       │   ├── hazards.js      # Hazard placement, trigger/clear, growth, particles
│       │   ├── terrain.js      # Terrain height function and height lookup
│       │   └── world.js        # Spatial queries (building/exit checks, spawn points)
│       ├── render/
│       │   ├── scene.js        # Renderer, camera, orbit controls, lighting, terrain mesh
│       │   ├── layout.js       # Building and exit meshes, exit pulse animation
│       │   ├── minimap.js      # Overhead 2D minimap
│       │   └── preview.js      # Setup-screen blueprint previews
│       ├── ui/
│       │   ├── setup.js        # Preset cards, hazard picker, sliders, launch button
│       │   ├── hud.js          # Stats, phase dots, status badge, panels, overlays
│       │   ├── controls.js     # Bottom control bar
│       │   └── log.js          # Event log
│       └── utils/
│           ├── dom.js          # getElementById shorthand
│           └── format.js       # Time formatting
├── package.json                # Local dev server scripts (no runtime dependencies)
├── .editorconfig
├── .gitignore
└── README.md
```

**Dependency direction:** `main` → `ui` / `core` → `sim` / `render` → `config` / `utils`. All modules share one `state` object (`core/state.js`). It replaces the top-level variables of the original single-file version.

## Getting started

### Prerequisites

- A modern browser with WebGL (Chrome, Edge, Firefox or Safari).
- An internet connection, to load Three.js and the fonts from their CDNs.
- One way to run a local static web server, for example:
  - **Node.js 18+** (uses `npx serve`), or
  - **Python 3** (`http.server`), or
  - the VS Code **Live Server** extension.

> **Why a server?** The app uses native ES modules (`<script type="module">`). Browsers block module imports from `file://` URLs, so if you open `index.html` by double-clicking, the preset cards won't appear and the buttons won't respond. Serve the folder over `http://localhost` instead.

### Run locally

```bash
git clone https://github.com/escnull/evac-simulator.git
cd evac-simulator

# Option A — Node.js
npm run dev            # serves on http://localhost:3000

# Option B — Python
python3 -m http.server 3000
```

Then open <http://localhost:3000>.

There is no build step. Edit any file under `src/` and refresh the browser.

### Using the simulator

1. Choose a structure layout, a hazard type and the parameters, then click **Launch Simulation**.
2. Click **Trigger Hazard**, or set a hazard delay so it starts on its own.
3. Drag to orbit the camera and scroll to zoom. Use the control bar to pause, change speed, clear the hazard, reset, or return to setup.

## Deployment

The site is fully static. On Vercel, use these settings:

- **Framework preset:** Other
- **Build command:** none (leave empty)
- **Output directory:** the repository root (default)

`index.html` stays at the repository root and every asset path is relative, so the existing Vercel project should work without configuration changes. `package.json` contains only dev-server scripts and no dependencies or `build` script, so Vercel serves the files as they are.

## How the simulation works

### World

- The world is a 60 × 60 unit square centred on the origin.
- **Terrain** is a deterministic sum-of-sines surface, flattened near the centre. Heights are sampled at the 81 × 81 mesh vertices and looked up by nearest vertex.
- A **layout** (`config/presets.js`) is a set of axis-aligned building footprints, which act as obstacles, and an ordered list of candidate exits. The exit-count slider uses the first *N* exits.
- Agents spawn at random open points: outside building footprints and away from exits, within the central 44 × 44 area. Buildings are solid obstacles; agents do not move through building interiors.

### Agents

Each agent has a position, a velocity, a base speed and a target exit. The base speed is randomised and scaled by the panic level. The initial target is the nearest exit.

Each frame, every active agent goes through these steps:

1. **Hazard exposure.** Inside the hazard radius the agent counts as *in danger*. Each step it has a chance of becoming a casualty. The chance grows with how deep it is in the zone and with the panic level.
2. **Idle.** Before the evacuation starts, agents stay in place and bob gently.
3. **Arrival.** Within 2.5 units of its target exit, an agent is marked evacuated and removed.
4. **Exit re-selection.** Near an active hazard, an agent switches to the exit that scores best on "far from the hazard, not too far from me".
5. **Steering.** The desired direction is the direction to the target plus several avoidance terms:
   - a push away from building footprints, with a margin
   - repulsion from the hazard
   - separation from agents closer than 1.4 units

   Velocity is smoothed toward that direction. Agents inside the danger zone move 40% faster. Positions are clamped to the world bounds.

### Hazards

- Each hazard is a sphere placed at a random open point near the centre of the site.
- When triggered, it grows at a type-specific rate up to a type-specific maximum radius. See `config/hazardTypes.js`:

  | Type | Growth (units/s) | Max radius |
  |---|---|---|
  | Fire | 0.9 | 10 |
  | Gas Leak | 1.4 | 14 |
  | Flood | 0.6 | 12 |
  | Structural | 0.3 | 8 |
  | Explosion | 5.0 | 16 |

- The hazard types currently differ **only** in these numbers and in their visuals. The same radial model drives all of them. For example, Flood does not follow terrain height, despite its "Fills low areas" card subtitle.
- After a hazard triggers there is a short alert phase (0.8 s). Then all remaining agents start moving.
- Clearing the hazard removes it. Every agent then retargets its nearest exit and keeps evacuating.

### Time and completion

- The loop uses `requestAnimationFrame`. Each frame's time step is the real elapsed time, capped at 50 ms and multiplied by the speed setting. It is zero while paused.
- The run completes once every agent is either evacuated or a casualty. At that point the completion overlay reports the survival rate.

## Known limitations

These come from the original implementation. They are left unchanged so that the refactor keeps behaviour identical.

- **Agents can get permanently stuck.** The building-avoidance push can cancel out the pull toward the target, for example in narrow gaps between buildings. Stuck agents never arrive, and the run never reaches "Evacuation Complete".
- **Speed setting scales casualty risk twice.** The casualty chance multiplies by `simSpeed` on top of a time step that already includes it. Casualty rates therefore differ between speed settings.
- **Some timers use wall-clock time.** The auto-hazard delay and the 0.8 s alert phase use `setTimeout`, so they ignore pause and speed. The alert-phase timer is not cancelled on Reset or Setup. If you reset within 0.8 s of triggering a hazard, the new run switches to "evacuating".
- **Runs are not reproducible.** All randomness uses `Math.random()` with no seed. Results also vary with frame rate.
- **Simulation and rendering are coupled.** Agents own their Three.js meshes, and the update step sets their colours. The simulation cannot yet run headless.
- **Terrain lookups are slow.** `getTerrainHeight` is a linear scan over all 6,561 terrain vertices, run per agent per frame.
- **Resets leak GPU memory.** Old geometries and materials are not disposed between runs.
- Camera controls are mouse-only; there is no touch support.
- Some preset tags, such as "multi-floor" and "stairwells", describe the building type. The simulation is single-level.
- Two agent fields, `panicMult` and `reactionDelay`, are generated but not used.

## Roadmap

Planned direction. None of this is implemented yet.

**Stage 1 — Project organisation (this release)**
- Modular file structure, documentation and config. Behaviour unchanged.

**Stage 2 — Simulation core hardening**
- Decouple the simulation state and step logic from Three.js, so a run can execute headless (Node or a Web Worker) as well as in the browser.
- Seedable random number generator and a fixed simulation timestep, for reproducible runs.
- Fix the known limitations above. The most important are stuck agents (better path-finding, such as a navigation grid with A* or flow fields) and the timers that ignore sim time.
- Unit tests for the simulation core.

**Stage 3 — Data collection**
- Record per-run inputs (layout, hazard, parameters) and outcomes (clearance time, casualties, per-exit throughput, time series of agent states).
- A batch runner to generate large scenario datasets, with an export format such as JSON or CSV.

**Stage 4 — Predictive modelling**
- Train models on simulated data to predict outcomes such as clearance time, casualties and exit congestion from scenario parameters.
- Show predictions in the UI next to the live simulation, and compare predicted with simulated results.

**Stage 5 — Richer scenarios**
- Layout editor and custom exits.
- Hazard models that differ in behaviour, such as terrain-aware flooding and directional smoke spread.
- Heterogeneous agents (mobility, familiarity with exits, group behaviour) and multi-floor buildings with stairwells.
