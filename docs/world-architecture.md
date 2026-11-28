# World & Terrain Architecture

How the valley's terrain is stored, baked, and drawn. Keep new terrain, road, and chunk work inside these rules.

## Terrain and depth

Each file in [`src/domain/regions/`](../src/domain/regions/) defines one district's terrain rows, optional level rows, world origin, and arrival tile. The client and server share `valleyStep`: ordinary steps preserve level, stairs join the next level up, and stepping off a district checks the neighboring world tile. Only story crossings and ferry routes warp between non-neighboring tiles. Keep levels matched across open borders and grow scenery after the registry is complete so trees do not obstruct crossings.

The camera looks from the southeast. Higher ground north or west exposes a cliff face; a north- or west-facing drop gets a rim instead. [`terraces.ts`](../src/client/render/scene/terraces.ts) clips baked ground by level and sorts raised columns with actors so a cliff occludes walkers behind it in both renderer modes. Context determines scenery: waterfalls land in water, reeds line banks, scree follows cliffs, and sand gets dune cover. The cloud fringe is visual only.

Willowbank's [shared court layout](../src/domain/willowbank.ts) drives building footprints, shop thresholds, and server interaction range. Upgrades replace buildings on their existing parcels; market variants keep the same footprints so a time-of-day change cannot strand a player.

## Tile bitmasks

[`bitmask.ts`](../src/domain/terrain/bitmask.ts) packs per-tile flags into flat `Uint32Array` words and gives 4-bit `N/E/S/W` neighbor masks. Neighbor lookups cross district borders through `neighborTile`. The valley map uses these masks today. Route search in [`valley-map.ts`](../src/domain/valley-map.ts) marks visited tiles in a packed bitset (64×64 tiles per district) and does not use string keys.

## Roads

[`road-spline.ts`](../src/domain/terrain/road-spline.ts) turns road tiles into smoothed polylines plus junction centers. [`district-ground.ts`](../src/client/render/scene/district-ground.ts) and [`farm-ground.ts`](../src/client/render/scene/farm-ground.ts) stroke those polylines. Never stroke separate 1×1 road stubs: they make staircase corners on diagonal routes.

## Baking

[`terrain-cache.ts`](../src/client/render/scene/terrain-cache.ts) bakes one canvas per district.

- **Never block a live frame.** The main thread bakes each district in time-boxed slices. Camera-overlapping districts use `urgentSliceBudgetMs` per animation frame. Background slices use `warmBudgetMs` and `idleSliceBudgetMs` to bound their idle budget.
- **Worker opt-in** (`?terrainWorker=1` in play, `--worker-terrain` for shots). [`terrain-bake.worker.ts`](../src/client/render/scene/terrain-bake.worker.ts) paints separate ground and overlay bitmaps per terrace level into integer crops and returns their district-local offsets. [`terrace-raster.ts`](../src/client/render/scene/terrace-raster.ts) bounds the column outlines with room for overhanging art; the unclipped base ground includes the entire district and its sea/cloud fringe. Flat districts still transfer one full-size ground bitmap. The main thread draws each level as ground → clipped scenery → snow, shadows, foam, rims, and cliff faces, then paints stairs last. Live play never waits for a worker bake. For parity, compare opt-in and default shots with [`scripts/pixel-diff.ts`](../scripts/pixel-diff.ts); inspect thick regions rather than assuming they are all animation.
- **Warm in order.** Districts that overlap the camera come first (`warmUrgent`). The other districts warm in idle time (`warmNext`). Main-thread warming skips the district the worker is baking, but visible demand can still bake it immediately.
- The cache evicts by bytes, least recently used first (`terrain-residency.ts`). Its `terrainBudget` fits every district (`bun run terrain` prints the total), so a walk never re-bakes one. Visible and upcoming districts are never evicted. The cache holds at most one district's transferred bitmaps at a time and closes them when consumed or discarded.

In two back-to-back headless Chromium pairs (2026-11-28, `bun run shot --perf --worker-terrain "Home Farm" Willowbank "Clover Hollow" "Frostpeak Pass"`), worker-backed districts went from 4 to 5 and from 5 to 5. Transferred RGBA peaked at 48.8 → 19.7 MiB in both pairs, still above the 9.8 MiB main-thread pending peak on the same route without the flag. The worst terrain-slice group p95 fell from 25.0 → 12.4 ms and from 25.1 → 11.2 ms, but individual groups rose (for example Saltmarrow Coast: 11.0 → 12.4 ms and 4.7 → 7.9 ms). Keep the worker opt-in until the transferred peak fits within the main-thread pending peak and no slice p95 rises. These are nominal raster bytes and headless timings, not mobile process memory or frame cadence.

The static pixel-parity gate is also still open. Headless Chromium shots of Lantern Reach, Frostpeak Pass, and Suncrest Ridge on 2026-11-28 (`bun run shot [--worker-terrain]` and `bun scripts/pixel-diff.ts`) showed no region thicker than 2 px at Frostpeak Pass, but found 3 px static terrace-edge regions at Lantern Reach and Suncrest Ridge. The same boxes appear against the uncropped worker at `64c3eef`; they are not animation and are not new with cropping. The comparison threshold stays unchanged.

## Not used

- Mesh techniques from voxel engines (greedy meshing, one-triangle quads) do not apply: terrain is a few baked images per frame, not a mesh.
- Occlusion culling (Hi-Z) does not apply: the renderer draws opaque district images back to front, and a whole frame takes about 6 ms at p95 in headless Chromium (2026-11-28).

## World chunks

[`world-chunks.ts`](../src/domain/terrain/world-chunks.ts) divides world space into 16×16-tile chunks. [`world-chunk-grid.ts`](../src/client/render/scene/world-chunk-grid.ts) uses them to pick the districts to draw (`districtsForCamera`) and to warm (`districtsForWorldRing`). Baking is still per district, not per chunk.

## Valley map

`worldMapCanvas` in [`world-map.ts`](../src/client/render/world-map.ts) draws the whole valley once at 8 px per tile and caches it. [`map-view.ts`](../src/client/views/map-view.ts) overlays player, landmark, and gate markers at their world tiles. Gates are read from the authored terrain and marked passable or locked using the same `valleyAccess` as movement. The map does not reuse the Storybook bakes.
