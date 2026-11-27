---
name: terrain-authoring
description: Edit or add a Fablefurrow district's terrain (rows, levels, gates, borders) in src/domain/regions/. Use when a task changes where paths, water, cliffs, stairs, thickets, or district borders are. Not for art palettes; those live in src/client/render/scene/district-themes.ts.
---

# Terrain authoring

Each district is one file in `src/domain/regions/`. `rows` holds one character per tile. `levels` holds one digit per tile, 0 to 9, and is optional. Row 0 is north, column 0 is west. The legend is `groundLegend` in `src/domain/terrain/ground.ts`.

| Char | Ground | Walk |
|---|---|---|
| `.` | grass | yes |
| `=` | path | yes |
| `~` | water | no |
| `b` | bridge over water | yes |
| `+` | boardwalk over land | yes |
| `s` | sand | yes |
| `#` | thicket wall | no |
| `^` | crag | no |
| `/` | stairs: joins its level and the next one up | yes |
| `%` | briar gap: opens with a Bramblefox | gated |
| `r` | reed ford: opens with the Reedwake form | gated |

## Rules

1. A step keeps its level, or changes it by one when the lower tile is stairs. Give every stairs tile exactly one walkable neighbor one level up.
2. Put higher ground north or west of lower ground if its cliff face must be visible. The camera only sees south and east faces.
3. Water that meets a lower tile becomes a waterfall. Put a pool below it.
4. Match levels on both sides of every border gap. Close the rest of a shared border with `#` or `^`. Give long borders two or more gaps.
5. Keep every landmark, forage spot, and creature walkable and reachable from the farm without story routes. Put gated rewards only behind `%` or `r`, and add `gate` to their entry in `FORAGE_SPOTS`.
6. Append a new district to `Zone` in `src/domain/zone.ts` and to the registry in `src/domain/regions/index.ts`. Its world rectangle must not overlap another district.

## Check

```sh
bun run terrain                    # summary: levels, falls, crossings per neighbor
bun run terrain "frostpeak"        # grid with pins and levels side by side, plus problems
bun run check                      # the invariants above are tests in src/tests/domain/terrain.test.ts
```

Then use the visual-check skill on the district you changed.
