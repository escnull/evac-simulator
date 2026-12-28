# Layout file format — `evac-sim-layout/1`

Every floor plan EVAC SIM can run is a JSON file in this format: the built-in layouts in `src/data/layouts/`, files you import with **Import JSON**, and (later) plans produced by the CAD converter. A machine-readable version is in [`layout.schema.json`](layout.schema.json).

All lengths are in **metres**. The plan is centred on the origin: **x** runs left → right, **z** runs top → bottom of the plan, so an interior that is `width` × `depth` spans x from `-width/2` to `width/2` and z from `-depth/2` to `depth/2`.

## Common fields

| Field | Type | Required | Notes |
|---|---|---|---|
| `format` | string | yes | Always `"evac-sim-layout/1"` |
| `kind` | string | yes | `"interior"` (one building floor) or `"site"` (buildings on an open plot) |
| `id` | string | yes | Lowercase letters, digits and dashes, up to 64 characters, e.g. `"my-office"` |
| `name` | string | yes | Shown on the layout card, up to 80 characters |
| `desc` | string | no | One-line description, up to 300 characters |
| `tags` | string[] | no | Short labels shown on the card |
| `units` | string | no | Only `"m"` is supported |
| `occupancy` | string | no | Building type, used for realistic response times: `office` (default), `school`, `hospital`, `retail`, `assembly` or `hotel` |

## Interiors (`kind: "interior"`)

| Field | Type | Required | Notes |
|---|---|---|---|
| `width`, `depth` | number | yes | Footprint size, 4–200 m. The outer walls are added automatically. |
| `walls` | `[x1, z1, x2, z2][]` | no | Interior wall segments. Must be horizontal or vertical and inside the footprint. |
| `doors` | `{ x, z, w }[]` | no | Openings cut into a wall at (x, z), `w` = clear width 0.6–12 m. A door not on any wall is a warning. |
| `exits` | `{ x, z, w, label?, steps? }[]` | yes (≥ 1) | Exit doors. Must lie on the outer wall (`x = ±width/2` or `z = ±depth/2`). `steps: true` means wheelchair users can't use it on their own. |
| `rooms` | `{ name, rect: [x1, z1, x2, z2], people? }[]` | yes (≥ 1) | Named areas where people start. `people` is relative occupancy (default 1; 0 = nobody starts here). |
| `furniture` | `{ type, x, z, w, d, h }[]` | no | Boxes people walk around. (x, z) is the centre; `w` along x, `d` along z, `h` height. |

### Minimal example

```json
{
  "format": "evac-sim-layout/1",
  "kind": "interior",
  "id": "tiny",
  "name": "Tiny plan",
  "width": 10,
  "depth": 6,
  "walls": [[0, -3, 0, 3]],
  "doors": [{ "x": 0, "z": 0, "w": 1 }],
  "exits": [{ "x": 5, "z": 0, "w": 1.2, "label": "East door" }],
  "rooms": [
    { "name": "West room", "rect": [-5, -3, 0, 3] },
    { "name": "East room", "rect": [0, -3, 5, 3] }
  ],
  "furniture": [{ "type": "table", "x": -2.5, "z": 0, "w": 1.2, "d": 0.8, "h": 0.75 }]
}
```

## Sites (`kind: "site"`)

The plot is always 60 × 60 m (x and z from -30 to 30).

| Field | Type | Required | Notes |
|---|---|---|---|
| `buildings` | `{ x, z, w, d, h, label?, color? }[]` | yes | Building blocks. `color` is `"#rrggbb"`. |
| `exits` | `{ x, z, label?, steps? }[]` | yes (≥ 1) | Exit zones on the plot. `steps` as above. |

## Checks

Imports go through two checks:

1. **Validation** (`src/js/sim/layoutSchema.js`): structure, types and ranges. Errors name the field, e.g. `walls[2]: must be horizontal or vertical`. Any error rejects the file.
2. **Playability** (`src/js/sim/layoutCheck.js`): builds the plan and warns about rooms nobody can leave, rooms filled by furniture, and exits nobody can reach. Warnings don't block the import.

## Versioning

The `format` string carries the version. A breaking change gets a new version (`evac-sim-layout/2`); files in the old format will keep loading.
