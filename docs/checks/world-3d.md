---
paths: >-
  src/client/world3d/** src/tests/render/world3d*.ts e2e/world3d*.e2e.ts patches/shallot-room-host.patch
gates:
  - shot --world 3d --out test-results/world3d-gate
  - test:e2e farm first-play-smoke first-play-budget world3d-phone
---

# 3D world checks

The game tries 3D first. Use `?world=2d` for Storybook. The shot tool uses Storybook unless you pass `--world 3d`. The [3D world plan](../project/design/world-3d.md) owns the phases, budgets and lanes.

1. Run `bun test src/tests/render/world3d-terrain.test.ts` after any change to [terrain-mesh.ts](../../src/client/world3d/terrain-mesh.ts), [wall-mesh.ts](../../src/client/world3d/wall-mesh.ts) or [stair-mesh.ts](../../src/client/world3d/stair-mesh.ts). The test meshes every district. Run `bun test src/tests/render/world3d-detail.test.ts` after a change to a detail generator or shape: it checks determinism, the per-tile `detailBudget`, `SHAPE_TRIANGLES` and the waterfalls. Run `bun test src/tests/render/world3d-ground-shade.test.ts` after a change to [ground-mesh.ts](../../src/client/world3d/ground-mesh.ts) or [ground-shade.ts](../../src/client/world3d/ground-shade.ts). Run `bun test src/tests/render/world3d-avatar.test.ts` after a change to `standingHeight` or the treads in `stair-mesh.ts`: it checks that a walker stands on the treads the mesh draws on every stair in the valley.
   Run `bun test src/tests/render/world3d-dress.test.ts` after a change to a detail generator, [district-dress.ts](../../src/client/world3d/district-dress.ts) or a district layout. It checks that the Home Farm trails reach the cottage door, a path and the garden, that Willowbank's lanes start at both doors, that no edging, border or trail lies on water or under a building, and that no `groundClutter` piece or trunk stands on a path, a stair or an arrival tile.
   Run `bun test src/tests/render/world3d-view.test.ts` after a change to [residency.ts](../../src/client/world3d/residency.ts), [avatar-actors.ts](../../src/client/world3d/avatar-actors.ts), `playerOrbit` or the orbit in [scene.ts](../../src/client/world3d/scene.ts). It checks that a crown over the player fades at full size and returns, that the default camera sees the player at each district's arrival past tree tops and terrain, and that a walker faces its diagonal leg.
2. Run `bun test src/tests/render/world3d-live.test.ts` after any change to [live.ts](../../src/client/world3d/live.ts), [prop-shapes.ts](../../src/client/world3d/prop-shapes.ts) or [story-shapes.ts](../../src/client/world3d/story-shapes.ts). It checks the budget, the mesh names and the face winding.
3. [world3d-phone.e2e.ts](../../e2e/world3d-phone.e2e.ts) starts the 3D world on a 390 × 844 touch screen, where the coarse pointer picks the phone tier, and checks the canvas and HUD. It skips when the browser has no WebGPU adapter. It does not judge the picture. Run `bun run shot --world 3d --out <prefix> "<district>"`. The script launches full Chromium with WebGPU and fails when the page falls back to Storybook (`data-world="unavailable"`). No hardware adapter is a normal fallback. For a startup error, check the console warning.
4. Compare the capture with a Storybook `bun run shot` of the same district. For the world edge and far districts, add `--zoom 6` or more. Add `--quality phone` to see the phone tier, which has no lens blur, glow, face detail or ambient occlusion; its ground darkens around houses and trunks instead. The desktop tier must not change when you change that shade. Check terrace heights, water banks, stairs, crossings, tree placement, and that every villager, creature and interactive prop of the 2D capture is present.
5. On a disposable farm, walk next to the golden crop. Click its flower or the Harvest badge. Check that the crop counter increases once. Repeat on a narrow touch viewport. Press **V** twice and check that one 3D canvas and one label layer return.
6. For a performance change, follow the [budgets](../project/design/world-3d.md#budgets) and the [3D profiling procedure](world-3d-profile.md). Measure one run at a time.
7. An engine change goes to the Shallot fork first. Then regenerate the patch with `bun patch @dylanebert/shallot@<version>`, edit, and `bun patch --commit`. Keep the file name `patches/shallot-room-host.patch`, because `package.json` and the log link to it. Install from scratch to prove the patch applies.

## Automated and manual

The tests above fail on these regressions: feet off a tread, a crown that shrinks or stays faded, a player hidden behind tree tops or terrain at an arrival, a walker that faces a cardinal heading on a diagonal, scree or plants on stairs, paths or arrival tiles, and dress pieces in water or under houses. [Terrain tests](../../src/tests/domain/terrain.test.ts) cover seams in both directions with diagonals and the route from the farm to every arrival.

A person still checks the picture: colors, light, the look of trees, water and stairs, and how the scene reads at play zoom. The view test does not model houses, props or villagers in front of the player. Browser emulation does not replace a physical phone.
