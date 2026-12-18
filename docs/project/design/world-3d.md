# 3D world plan

Storybook becomes a real-time 3D world in Shallot. Rule-based generators add the fine detail, and the player can orbit the camera. [Project direction](../direction.md#3d-world) sets the rules for the 3D world.

## Status

Both tiers use the same [first view](../../../src/client/world3d/quality.ts). `playerOrbit` frames the player and the ground ring without cropping the golden flower. Iona, the nearest beds and the path stay in view. A closer or steeper start crops the flower at Home Farm, so the camera keeps its distance and the ring carries the player instead: an amber band on a dark rim (`RING_BANDS` in `soft-shapes.ts`) that reads on grass, on sand paths and on a phone. The close limit keeps the whole player in frame. Zoom out for a wider view of the route and shop signs. No wild tree grows where its top would show between the first view's camera and an arrival or spawn tile (`clear-view.ts`). Authored trees stay, because players fell them.

The camera follows the ring at the player's feet. [Standing height](../../../src/client/world3d/avatar-actors.ts) blends the height of raised beds and decks into the step. The [biomes](../../../src/client/world3d/biomes.ts) supply district colors. Gardens, roof courses and shop awnings share meshes across buildings of the same style.

The main branch starts in 3D on hardware WebGPU. If it cannot start, Storybook keeps drawing. Use `?world=2d` to choose Storybook. The [3D world checks](../../checks/world-3d.md) list the commands.

| Phase | Built | Missing |
|---|---|---|
| 0. Spike | Terrain, water, cliffs and stairs from the region rows. Orbit camera (right drag), click-to-walk, sun shadows, SSAO on the desktop tier, a phone and a desktop tier (`quality.ts`). The startup budget passes. | Check [district crossing hitches](https://github.com/larsboes/mythmeadow/issues/29), iPhone memory and frame time. Review the look on device. |
| 1. World mesher | A worker meshes each district into 16×16 chunk parts. The ground is one vertex-colored mesh per chunk (`ground-mesh.ts`) in its own tones (`ground-tones.ts`): ground kinds on one level blend with rounded edges, water carves a bed under a plane that darkens with depth, and tiles at the water take a finer `SHORE_STEPS` grid so banks curve and meander, and a tall wall is a cliff of stacked rock strata with ledges, banded in the district's rock tones (`cliff` in `biomes.ts`), under an overhanging grass lip (`rockFace` in `wall-mesh.ts`). Walls carry vertex colors. A stair with a landing draws as `STAIR_STEPS` stone steps with cheek walls on its open sides (`stair-mesh.ts`), in place of a ramp. A biome row gives a district its own ground tones (`biomes.ts`). Meshes stay cached. [Height queries](../../../src/client/world3d/ground-mesh.ts) share the mesh’s shore calculation. Only visible grid vertices need color. The extra samples for normals and scenery placement use height alone. Bridges and boardwalks get planks and handrails, and rope bridges get a railed deck at the span's level (`layDeck` in `detail.ts`). A walker on planks stands on their tops, `DECK_TOP` above the deck's level, and a walker on stone steps stands on the treads, easing over each riser (`standingHeight` in `avatar-actors.ts`, `treadHeight` in `stair-mesh.ts`). The phone tier has no ambient occlusion; instead the mesher darkens the ground's vertex colors toward house walls and trunks (`groundShade` in `quality.ts`, `ground-shade.ts`). Every district owns `VERGE` tiles of forest ground around it (`verge.ts`), so no district ends at a bare cliff. The desktop tier keeps districts within `districtReach` tiles in the scene. | Crisper path edges (color changes only at grid vertices, a third of a tile apart). A measured walk across every district. On the phone tier a far district still shows as bare lowland. |
| 2. Procedural detail | Generators in `detail.ts`, `detail-tiles.ts` and `detail-trees.ts`. `detailBudget` (`detail-kinds.ts`) caps each kind per tile of the area where it grows, so a larger district keeps its density; `SHAPE_TRIANGLES` caps each shape. Meadow trees stand on flared trunks with roots and limbs that fork into the crown; crowns come in six silhouettes of leaf clusters with sunlit tops (`tree-shapes.ts`). A biome row picks species (`biomes.ts`): weeping willows near water and rooted at grassy banks, fruit trees with apples, pears or blossom among a district's own trees, slender birches, and warm crown colors in autumn-toned districts (`crowns`). Conifers are tiers of drooping, star-cut skirts, with snow caps in the frost pass. Far canopy mounds reach out to the lowland. Meadows carry arching grass clumps (or, where a biome sets `cover`, ground cover in patches), tall seeding grass in the lushest patches, flower clusters in drifts of one color, and rare flowering shrubs (`plant-shapes.ts`). Ferns have fronds and leaflets. Stones are faceted, cut flat into the soil, and mossy on top; rock ground carries one stone per tile with a smaller one beside it, and scree with ferns gathers at cliff feet (`rock-shapes.ts`). Banks carry reeds, rushes, half-sunk stones and lily pads. Every `region.falls` gets a falling sheet with foam and rising spray where it lands and stones at the run's ends (`water-shapes.ts`); the rock behind it is dark and wet. Falls and foam draw with `FlowMaterial` (`flow-material.ts`), whose pale bands run down on the GPU from the engine clock, with no CPU work per frame; reduced motion holds them still. `district-dress.ts` derives lived-in touches from a district's own data: worn trails from the farm cottage's door to its beds and path, stone edging around garden beds, and on Willowbank town lanes toward Vale & Hem with clipped borders and flowers, against a two-track country lane toward the cottage. Also path stones, the paved court of Willowbank, logs, stumps, bridge decks. Shapes are flat- or soft-shaded meshes with vertex tints (`shape-builder.ts`). The [scenery queue](../../../src/client/world3d/residency.ts) plans one district at a time, starting with the active district. It places up to `SPAWNS_PER_FRAME` pieces per frame. Leaving range cancels unfinished work and hides outgoing scenery immediately. `REMOVALS_PER_FRAME` limits cleanup so one crossing does not destroy thousands of entities at once. Interactive props follow game state (`live.ts`, shapes in `prop-shapes.ts`) inside `liveBudget`: the farm cottage, garden plots with three growth stages and a plant shape per seed, the golden crop, forage, pickups, stumps, decor, the offering stone, the sluice, the chapter's story marks (the creature's tracks, the offering on the stone, the fed channel with Iona's delivery sign, Reedwake's crossing and the watered bed, in `story-shapes.ts`), a shape per landmark (`landmark-shapes.ts`), the quest marker, ferry signals, bought town buildings, and Willowbank's houses in both construction stages with its garden walls and night stalls. Houses have steep shingle roofs with a dormer, timber framing over a stone course, shuttered windows with flower boxes, a porch, a door lantern, ivy and a chimney (`house-shapes.ts`). A felled tree leaves the scene until it regrows. | Fences along roads and field edges, from the generator list below. The 2D view draws none outside Willowbank's garden walls, and every Willowbank parcel holds a house, so where fences go is an open design question. |
| 3. Actors | Each seat draws its fitted look in one mesh with dyed vertex colors (`avatar-meshes.ts`), packed from the look's typed vertex streams. On the desktop tier the look's detail image shades the vertices, which draws faces. Name badges, shop signs, the harvest cue and reward notes float over the view (`labels.ts`). It faces its heading, prebuilds the rest pose and the walk frames in `avatarGaitFrames`, and swaps them along the stride. The [3D look queue](../../../src/client/world3d/avatar-looks.ts) borrows decoded parts while building poses. It shares in-flight loads without retaining those parts in the wardrobe preview cache. The engine keeps packed poses, so [repeat visits](../../checks/world-3d-profile.md#co-op-memory) and new outfits have different costs. A look prepares one step per frame, and the desktop tier loads every villager's look ahead of need (`warmVillagers`) to avoid building those looks during a crossing. Villagers stand in their fitted costumes at rest, from the same look cache (`avatar-looks.ts`). Wild creatures and the story creature draw from the creature models and wander or bob (`live-actors.ts`). A seat's active companion follows a step behind it. | The illustrated texture projection (faces read plainer than in 2D), run frames, tools, riding a companion across water, the shiny companion palette. The [character look](#open-questions) is an open question. |
| 4. Look | Sun, ambient light and sky follow the valley clock (`valleyLight` in `lighting.ts`, sky colors from the 2D backdrop). A muted sage and ochre palette, a low warm day sun, and crowns shaded as one soft volume. The desktop tier adds a miniature-lens blur that focuses on the player by scene depth (`tilt-shift.ts`, a game plugin on Shallot's effect passes, no fork change) and Shallot's bloom. Door lanterns light the nearest houses after dark (`lamps.ts`). Crowns near the player sway in the wind. Smoke rises from the chimneys of nearby houses (`smoke.ts`), and a crown that hides the player fades to see-through in a few blended steps (`reveal` in `residency.ts`). A walker turns smoothly toward its walking direction, diagonals included (`avatar-actors.ts`). The look is not good enough yet (log). | Contact shadows, weather. Shallot's fog is volumetric and too heavy for the phone tier. |
| 5. Cutover | The game tries 3D first and keeps Storybook. | [Check play on supported devices](../playtest.md#walking-comparison) before changing the release default. |

## Decisions

| Decision | Consequence |
|---|---|
| A full 3D world | Terrain, buildings, props, characters and creatures become meshes. The depth buffer replaces baked rasters, terrace clipping and sprite sorting. |
| A free orbit camera | Every side of the world needs finished art. The fixed southeast rules (high ground north or west, rims on north- and west-facing drops, see-through crowns) stop applying at cutover. |
| 3D first, with fallback | The local integration keeps Storybook and Retro 2D. See [project direction](../direction.md#3d-world). |
| Engine work in the fork only | Engine changes go to [larsboes/shallot](https://github.com/larsboes/shallot). Upstream merges stay manual. Nothing is offered upstream. |

## Stay light and fast

The [frame policy](../../../src/client/world3d/frame-policy.ts) paces idle animation, not room updates. The initial walking view uses `walkingReach` from the [quality tier](../../../src/client/world3d/quality.ts). A wide, high or shallow view expands to `districtReach` until the scene closes. The sun skips the last shadow range only when the camera cannot see that far. The floor beneath the valley receives shadows but never casts them. The lens computes its blur offsets once. When crown fades settle, only a new crown or a change in the player or camera position restarts the sight tests. [Profile actual engine frames](../../checks/world-3d-profile.md) alongside browser animation callbacks.

The 3D world must stay lightweight and fast. Performance is a gate in every phase, not a cleanup at the end.

### Budgets

- **Existing ceilings stay.** `firstPlayBudget` in [first-play-budget.e2e.ts](../../../e2e/first-play-budget.e2e.ts) covers startup bytes, the first move and the p95 scene frame. The 3D view must pass it unchanged. Never relax a value to pass.
- **No regression against today.** Phase 0 measures the current Storybook view on the same route, twice, on a reference Mac (Chrome and Safari) and the iPhone (Safari 26). Every later gate compares against those numbers. The measured items are frame time, frame cadence while walking, WebContent memory and encoded startup bytes.
- **A new limit per feature.** Each generator has an instance budget per chunk. Each post pass has a GPU time budget. Each resident set has a byte budget. Write the limit as a named constant next to the code that owns it, and add a test that fails when the limit is exceeded.

### Techniques

- **Load less.** Import only the Shallot modules the view uses. Leave physics and its WASM out. Load the 3D view lazily after the menu. Generate geometry on the client from region data instead of shipping meshes. Only characters and creatures ship as assets.
- **Draw less.** Use one instanced or indirect draw per mesh kind and material, never one draw per object. Pack instance data tightly (quantized positions, a variant index, a rotation byte). Drop far detail with levels of detail and distance culling.
- **Keep the GPU cheap.**
  - Cap the device pixel ratio.
  - Scale the internal resolution down when frame time rises.
  - Run SSAO and depth of field at half resolution, and merge the post passes into one where possible.
  - Use one shadow cascade on phones.
- **Use quality tiers.** "Phone" and "desktop" tiers switch passes on or off. Measure each tier on its own device. A tier is data, not scattered `if` checks.
- **Keep the main thread free.** Meshing and generators run in a worker, chunk by chunk, around the camera. Cache chunk output with a byte budget and evict the oldest first. No allocations per frame in the draw loop.
- **Keep the fallback separate.** Load the 3D scene only after the browser reports a hardware adapter. Keep the Storybook bake tiers and workers for browsers that need them.

### Proof

Use the [scene profiling check](../../checks/scene-perf-check.md): one measurement at a time, the baseline twice, and the effect reported next to the run-to-run variation. Before you measure, run `bun run status`. If another session's build or browser check is running, wait, because it skews the numbers. Use GPU timestamp queries where the browser exposes them, and say so when it does not.

## What stays

The overhaul replaces the client renderer only. These layers keep their contracts:

- [Domain](../../../src/domain): tile rules, `valleyStep`, region rows, spans, `meadow-gen.ts`.
- [Room](../../../src/game) and [server](../../../src/server): authoritative tile movement, replication, saves and co-op. No save field changes for rendering.
- The dressing room, portraits and outfit cards keep their current pipeline until a later decision.
- The valley map keeps its 2D drawing (`world-map.ts`).

Players still move tile by tile, diagonals included. The 3D view interpolates between confirmed tiles, as the current view does.

## Phases

Each phase ends at a gate. Do not start the next phase until its gate passes. Work on a branch in a worktree. The integration default does not change the release branch.

### 0. Spike: one district in Shallot

Render Home Farm in a Shallot scene:

1. Build a terrain mesh from the region rows and levels: flat tops, cliff walls with a bevel, stairs, a water plane.
2. Draw the local avatar from its existing mesh and gait, plus one creature.
3. Add an orbit camera with zoom limits, sun shadows, SSAO and tone mapping. Shallot already has these (`examples/ambient-occlusion`, `examples/tonemapping`, `extras/orbit`, `extras/sky`).
4. Walk with the real room, not a mock.

**Gate:**

- The [budgets](#budgets) baseline for the current Storybook view is recorded.
- The 3D view passes `firstPlayBudget`, including startup bytes.
- First frame and walking frame time on the reference Mac in Chrome and Safari, compared with the baseline.
- WebContent memory on the iPhone in Safari 26.
- A two-tab co-op walk.
- A maintainer review finds the look worth the overhaul.

Record the numbers and the commands in this plan.

### 1. World mesher

Turn every district into meshes per 16×16 [world chunk](../../../src/domain/terrain/world-chunks.ts). The mesher covers terraces, cliffs, stairs, rope-bridge decks, shorelines and road surfaces from [road-spline.ts](../../../src/domain/terrain/road-spline.ts). It runs in a worker and streams chunks around the camera.

**Gate:** every district walks end to end (`bun run status` counts them), crossings work, and frame time and memory stay within the phase 0 numbers.

### 2. Procedural detail

Generators are pure and deterministic, like `meadow-gen.ts`. Each one reads region data and a seed and returns typed instance lists: kind, transform and variant. The client draws each kind with one instanced mesh. First generators:

- Stone walls and fences along road splines and parcel edges.
- Cobbles and stepping stones on roads.
- Masonry and ledges on cliff faces.
- Grass, flower and fern scatter by ground type.
- Tree variants grown from a small rule set.

Add generators one at a time. Each one gets a unit test for determinism and an instance-count budget.

**Gate:** instance counts and frame time per district are recorded. Walkability and crossings are unchanged.

### 3. Actors

Move avatars, NPCs and creatures into the scene. Decide by measurement whether the gait poses the mesh on the CPU each frame or runs as GPU skinning. The fitted wardrobe meshes from `build:avatar` stay the source.

**Gate:** the cast gallery and dressing room show no regressions. Co-op shows every seat.

### 4. Look

Add these engine features to the fork:

- A tilt-shift depth of field pass.
- Screen-space contact shadows.
- A tone-mapping LUT. Check the licence before you use a published LUT.
- A sky with hand-authored color timelines, driven by the existing time of day.
- Foliage wind.
- Dither fade for geometry between the camera and the player.

**Gate:** a maintainer approves the [visual review](../../checks/visual-check.md) on wide and narrow screens. The frame time stays within budget.

### 5. Cutover

The 3D view is the local default. The fallback stays. Keep the [view controls](../../../README.md#views) and [Storybook renderer](../../world-architecture.md) working. Check both views before a release. Retiring either 2D renderer needs a separate decision.

## Work alongside other sessions

The general rules are in [Stage parallel work](../../development.md#stage-parallel-work): one worktree per session, no shared index, one parent session for integration. This section adds the lanes and contracts for the overhaul.

### Lanes

| Lane | Owns | Does not touch |
|---|---|---|
| 3D world (branch `world/3d-spike`, later `world/*`) | A new `src/client/world3d/` folder, new domain generators, a new verification guide `docs/checks/world-3d.md`, this plan, the Shallot fork | Existing files under `src/client/render/scene/`, `src/client/render/avatar/`, `art/`, `scripts/*avatar*` |
| Characters (wardrobe, men's art, portraits) | `art/characters/`, `src/client/render/avatar/`, `scripts/build-avatar.ts`, `scripts/character/`, `inputs.json` | `src/client/world3d/` |
| UI and play polish | `src/client/views/`, `src/client/ui/`, `src/client/styles/` | `src/client/world3d/` |

### Contracts where the lanes meet

- **Who stands where.** `livePieces` in `live.ts` repeats the placement rules of `paintDistrictActors` and `paintStoryScenery` in the 2D view, because the 3D lane does not edit `src/client/render/scene/`. A change to a villager's tile, a spawn rule or a prop's condition must change both while both renderers ship.
- **Mount point.** [World selection](../../../src/client/render/scene/world-view.ts) starts and stops the 3D renderer for [mount.ts](../../../src/client/render/scene/mount.ts).
- **Character meshes.** The 3D lane reads avatar meshes only through the decoder in `avatar-mesh-codec.ts` and the cast table in `avatar-cast.ts`. It does not fork them. When the characters lane changes the mesh format or the rig, the 3D view must still load every fitted look. A test in the 3D lane decodes every look to check this, and the characters lane runs that test.
- **Shared files.** These files have one writer at a time:
  - `package.json` and `bun.lock`: [update the engine revision](../../development.md#update-dependencies) together on a review branch.
  - `CHANGELOG.md` and the sheets in `art/characters/ui/`: the integration on `main` writes these, as the development guide says.
- **Routing for other agents.** In its first commit, the 3D lane adds `docs/checks/world-3d.md` with `paths` and `gates`. After that, `bun run status --for <path>` sends any session that touches 3D files to the 3D checks.

### Timing

- **Phases 0–4 add files only.** They run in parallel with the other lanes and conflict only at the mount point.
- **Phase 3 (actors) needs a stable character interface.** Start it after the characters lane finishes its current pass (#38–#40), or freeze the mesh format for the duration.
- **If a renderer is retired later**, before deleting files that other lanes edit:
  1. List the open branches that touch the deleted paths with `git diff --name-only main...<branch>`.
  2. Merge or rebase those branches first.
  3. Record the deletion in this plan.
  4. Run the cutover as one change on a fresh `main`.

## Risks

- **Phone memory.** Nobody has measured a 3D scene on the iPhone yet. The phase 0 gate measures it first.
- **Player reach.** WebGPU-only play excludes some browsers. Firefox on Linux, Android and Intel Macs did not ship WebGPU by default at the time of the research ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers)).
- **Art workload.** Orbit means every face of every building, cliff and prop needs art.
- **Fork drift.** [package.json](../../../package.json) pins a commit of the Shallot fork. Every upstream merge into the fork costs more as fork-only changes grow.
- **Focus.** The [current focus](../README.md#current-focus) is stability and the friends playtest. Phase 0 runs now, in parallel, in its own worktree. Phases 1–5 wait for the phase 0 gate.

## Open questions

- **Character restyle.** The 3D look is a soft diorama style (see [project direction](../direction.md#3d-world)). The desktop tier samples the detail image per vertex. The phone tier uses dyed vertex colors alone. How far should characters move toward the diorama style, and who reviews them?
- **GPU generators.** Settled for now: CPU generators in a worker. `bun scripts/world3d-report.ts` prints the meshing time and the piece count per district. Revisit when a district dresses too slowly on a phone.
