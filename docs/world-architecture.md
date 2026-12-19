# World & Terrain Architecture

How the valley's terrain is stored and drawn. Keep new terrain and chunk work inside these rules.

## Terrain and depth

Each file in [`src/domain/regions/`](../src/domain/regions/) defines one district's terrain rows, optional level rows, world origin, and arrival tile. The client and server share `valleyStep`: ordinary steps preserve level, stairs join the next level up, and stepping off a district checks the neighboring world tile. Only story crossings and ferry routes warp between non-neighboring tiles. Keep levels matched across open borders and grow scenery after the registry is complete so trees do not obstruct crossings.

The camera looks from the southeast by default. Higher ground north or west exposes a cliff face toward the camera. Context determines scenery: waterfalls land in water, reeds line banks, scree follows cliffs, and sand gets dune cover.

**Rope bridges.** A district lists `spans` in its region data: deck tiles between two end tiles on one row or column, standing at a level above lower ground. [`spans.ts`](../src/domain/terrain/spans.ts) owns the step rule, which `valleyStep`, `routeTo` and the room share: a walker climbs on from an end tile along the axis, cannot step off sideways, and steps off at the far end. The ground under the deck keeps the normal rules, so two players can hold one tile on different layers. The room replicates `Avatar.deck`. A checkpoint keeps no deck flag, so a player saved mid-bridge resumes on the floor below. Import fails when a span does not end on walkable ground at its level or crosses ground at or above its deck. Scenery stays `spanClearance` tiles off the span's line.

Willowbank's [shared court layout](../src/domain/willowbank.ts) drives building footprints, shop thresholds, and server interaction range. Upgrades replace buildings on their existing parcels; market variants keep the same footprints so a time-of-day change cannot strand a player.

## Tile bitmasks

[`bitmask.ts`](../src/domain/terrain/bitmask.ts) packs per-tile flags into flat `Uint32Array` words and gives 4-bit `N/E/S/W` neighbor masks. Neighbor lookups cross district borders through `neighborTile`. The valley map uses these masks today. Route search in [`valley-map.ts`](../src/domain/valley-map.ts) marks visited tiles in a packed bitset (64×64 tiles per district) and does not use string keys.

## Movement timing

The 3D world and the avatar tracks use the document timeline for the same frame. A callback that runs late must not advance the start of the next step past the camera’s sample time. The [movement intervals](../src/client/movement-timing.ts) control visual overlap separately from the room’s movement cooldown. When consecutive sprint steps overlap in the same direction, the camera would otherwise have to cover more than one tile in a single step. The animation uses half the remaining time, capped at half the sprint overlap. Turns, reversals and explicit route timings do not inherit that time.

## 3D view

[mount.ts](../src/client/world3d/mount.ts) holds the scene state and starts the 3D world when a seat enters. Without a hardware WebGPU adapter, or when the start fails, it shows the unsupported-browser screen. [terrain-mesh.ts](../src/client/world3d/terrain-mesh.ts) turns region rows into meshes per surface and world chunk, in a worker. [residency.ts](../src/client/world3d/residency.ts) keeps the districts around the player in the scene and caches their terrain meshes. [detail.ts](../src/client/world3d/detail.ts) places detail by rule. [live.ts](../src/client/world3d/live.ts) derives villagers, creatures and interactive props from game state, and [live-actors.ts](../src/client/world3d/live-actors.ts) keeps their entities in step. [Scene startup](../src/client/world3d/scene.ts) gives the player's look priority over the starting villagers. They share one deadline, `START_LOOK_WAIT_MS`. After it, the world opens and each late look appears when ready.

The [3D world plan](project/design/world-3d.md) owns the phases.

## World chunks

[`world-chunks.ts`](../src/domain/terrain/world-chunks.ts) divides world space into 16×16-tile chunks. The [district mesher](../src/client/world3d/district-meshes.ts) splits each district's terrain along them. Meshing is still per district.

## Valley map

`worldMapCanvas` in [`world-map.ts`](../src/client/render/world-map.ts) draws the whole valley once at 8 px per tile and caches it. [`map-view.ts`](../src/client/views/map-view.ts) overlays player, landmark, and gate markers at their world tiles. Gates are read from the authored terrain and marked passable or locked using the same `valleyAccess` as movement. The map does not reuse the 3D meshes.
