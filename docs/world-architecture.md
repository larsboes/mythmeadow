# World & Terrain Architecture

How the valley's terrain is stored, baked, and drawn. Keep new terrain, road, and chunk work inside these rules.

## Terrain and depth

Each file in [`src/domain/regions/`](../src/domain/regions/) defines one district's terrain rows, optional level rows, world origin, and arrival tile. The client and server share `valleyStep`: ordinary steps preserve level, stairs join the next level up, and stepping off a district checks the neighboring world tile. Only story crossings and ferry routes warp between non-neighboring tiles. Keep levels matched across open borders and grow scenery after the registry is complete so trees do not obstruct crossings.

The camera looks from the southeast. Storybook composites visible district rasters back to front by the isometric depth of their centers, not by zone number, in both Canvas and WebGL. Higher ground north or west exposes a cliff face; a north- or west-facing drop gets a rim instead. [`terraces.ts`](../src/client/render/scene/terraces.ts) clips baked ground by level and sorts raised columns with actors so a cliff occludes walkers behind it in both renderer modes. Context determines scenery: waterfalls land in water, reeds line banks, scree follows cliffs, and sand gets dune cover. The cloud fringe is visual only.

Willowbank's [shared court layout](../src/domain/willowbank.ts) drives building footprints, shop thresholds, and server interaction range. Upgrades replace buildings on their existing parcels; market variants keep the same footprints so a time-of-day change cannot strand a player.

## Tile bitmasks

[`bitmask.ts`](../src/domain/terrain/bitmask.ts) packs per-tile flags into flat `Uint32Array` words and gives 4-bit `N/E/S/W` neighbor masks. Neighbor lookups cross district borders through `neighborTile`. The valley map uses these masks today. Route search in [`valley-map.ts`](../src/domain/valley-map.ts) marks visited tiles in a packed bitset (64×64 tiles per district) and does not use string keys.

## Roads

[`road-spline.ts`](../src/domain/terrain/road-spline.ts) turns road tiles into smoothed polylines plus junction centers. [`district-ground.ts`](../src/client/render/scene/district-ground.ts) and [`farm-ground.ts`](../src/client/render/scene/farm-ground.ts) stroke those polylines. Never stroke separate 1×1 road stubs: they make staircase corners on diagonal routes.

## Baking

[`terrain-cache.ts`](../src/client/render/scene/terrain-cache.ts) owns two runtime raster tiers per district.

- **Keep a base tier resident.** The intro/picker starts warming terrain at `reducedTerrainScale`. The room confirms the spawn while warming runs; Storybook entry waits only for that district's base tier, not the whole valley. Retro entry does not need a terrain bake. The reduced canvas uses the same ground and baked-prop painters and draws at the same world size. It keeps the sorted scenery the painters already emitted, at unchanged sprite resolution and world positions. Each tier cuts its terrace occluders from its own ground raster, so cliffs still hide walkers and trees. No district entry starts a synchronous bake.
- **Promote only the camera and the approach.** `fullTierDistricts` in [`terrain-residency.ts`](../src/client/render/scene/terrain-residency.ts) retains the camera districts plus nearby walkable crossings and unlocked warps in the avatar's forward cone. It tests the local exit, not the warp destination. Unwanted full canvases and work in progress are dropped. A visible district draws its reduced ground and scenery until the full bake is ready to replace it. A cold neighbor can appear as soon as its reduced bake finishes.
- **Bound both tiers.** `terrainBudget` sums the raster bytes for the current full targets, not all districts. `reducedTerrainBudget` covers every reduced canvas (`bun run terrain` prints the nominal capacity). `sliceBudgetMs` and `reducedSliceBudgetMs` bound main-thread work between painter yields. A slice never mixes tiers. Missing visible ground advances on animation frames.
- **Fill small marks in batches.** Safari pays a fixed cost for each Canvas fill call, so one painter step with thousands of single-mark fills can outlast a frame. Ground cover, planting, plant and thicket shadows, track gravel, water ripples, bank stones and snow hollows collect their marks in [`mark-batch.ts`](../src/client/render/scene/mark-batch.ts) and fill each color once before every yield. Cliff faces still paint face by face, because their layers must stay in order per face. Instead, the overlay and the stairs yield between small groups of faces and flights (`facesPerSlice` in [`terrace-pass.ts`](../src/client/render/scene/terrace-pass.ts)), and the decks start a new slice after the shoreline.
- **Worker opt-in** (`?terrainWorker=1` in play, `--worker-terrain` for shots). [`terrain-bake.worker.ts`](../src/client/render/scene/terrain-bake.worker.ts) paints separate ground and overlay bitmaps per terrace level into integer crops and returns their district-local offsets. [`terrace-raster.ts`](../src/client/render/scene/terrace-raster.ts) bounds the column outlines with room for overhanging art; the unclipped base ground includes the entire district and its sea/cloud fringe. Flat districts still transfer one full-size ground bitmap. The main thread draws each level as ground → clipped scenery → snow, shadows, foam, rims, and cliff faces, then paints stairs last. Live play never waits for a worker bake. For parity, compare opt-in and default shots with [`scripts/pixel-diff.ts`](../scripts/pixel-diff.ts); inspect thick regions rather than assuming they are all animation. It stays opt-in: its transferred bitmaps peak above the main thread's pending bake, and it does not shorten the longest background slice ([#8](https://github.com/larsboes/fablefurrow/issues/8)). That slice is the first cliff cut of a full bake: its `drawImage` reads the fresh district canvas and forces the deferred ground drawing to run at once, on either path.
- **Warm in order.** The confirmed spawn or missing reduced camera districts can preempt an unfinished background bake. Promote the active district first. Among visible neighbors, favor the nearest exits ahead of the player. Keep offscreen preloads behind visible ground. While the local avatar moves, prepare only camera districts and approaching crossings. Resume other base bakes when the stride ends. The opt-in worker prepares neighbors while the page handles the active district. If the player arrives before a worker finishes, live play can start the bake on the page. Comparison shots wait for the worker. The cache holds at most one district's transferred bitmaps at a time and closes them when consumed or discarded.

The ground pass tests the projected district diamond, including sea-level clouds and raised terraces. It skips transparent corners of the rectangular raster. Scenery and actors keep their wider bounds. A tree can extend into the view even when the ground beneath it does not. Nearby exits still qualify for explicit preloading.

WebGL keeps full ground textures across return trips. It draws each texture at its own dimensions, even when the CPU cache holds only the base tier. The full bake cuts cliff sprites in slices before upload. Once the GPU holds full ground and the base raster exists, the cache releases the full canvas. It keeps the sorted layers and full cliff cuts until the texture leaves the cache. Canvas uses its own full bakes after a renderer switch or context loss. The active district gets priority on animation frames. Neighbor promotions use idle time with a timeout to prevent starvation.

The renderer and avatar tracks use the document timeline for the same frame. A callback that runs late must not advance the start of the next step past the camera’s sample time. The [movement intervals](../src/client/movement-timing.ts) control visual overlap separately from the room’s movement cooldown. When consecutive sprint steps overlap in the same direction, the camera would otherwise have to cover more than one tile in a single step. The animation uses half the remaining time, capped at half the sprint overlap. Turns, reversals and explicit route timings do not inherit that time.

At high zoom, [terrain detail](../src/client/render/scene/terrain-detail.ts) shifts patch padding toward camera travel. Fractional camera positions at the same zoom use a fixed raster size. WebGL updates the existing texture when the dimensions match. The [sprite atlas](../src/client/render/scene/gpu-atlas.ts) allocates its large array only when a visible sprite needs it.

The Canvas ground pass crops each submitted rectangle to the camera and the raster’s nontransparent row extents, retaining a texel guard for filtering. It uses the original camera crop until the raster has been drawn and its coverage scanned. [`terrain-coverage.worker.ts`](../src/client/render/scene/terrain-coverage.worker.ts) reads a bitmap snapshot of one raster at a time, because a readback on the page can stall a frame in WebKit. Without `OffscreenCanvas`, the page scans in bands. Each scan or handoff counts as `terrain-slice` work, with `coverage` and `worker` in its detail; `scene-frame` measures report the smaller submitted area as `clippedTerrainTexels`. Scenery and actor ordering is unchanged.

## Not used

- Mesh techniques from voxel engines (greedy meshing, one-triangle quads) do not apply: terrain is a few baked images per frame, not a mesh.
- Occlusion culling (Hi-Z) does not apply: the renderer draws opaque district images back to front, and a whole frame takes about 6 ms at p95 in headless Chromium (2026-11-28).

## World chunks

[`world-chunks.ts`](../src/domain/terrain/world-chunks.ts) divides world space into 16×16-tile chunks. [`world-chunk-grid.ts`](../src/client/render/scene/world-chunk-grid.ts) uses them to pick the districts to draw and prioritize for full detail (`districtsForCamera`). Baking is still per district, not per chunk.

## Valley map

`worldMapCanvas` in [`world-map.ts`](../src/client/render/world-map.ts) draws the whole valley once at 8 px per tile and caches it. [`map-view.ts`](../src/client/views/map-view.ts) overlays player, landmark, and gate markers at their world tiles. Gates are read from the authored terrain and marked passable or locked using the same `valleyAccess` as movement. The map does not reuse the Storybook bakes.
