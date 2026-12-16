---
paths: >-
  src/client/world3d/** src/tests/render/world3d*.ts patches/shallot-room-host.patch
gates:
  - shot --world 3d --out test-results/world3d-gate
---

# 3D world checks

The 3D view is opt-in with `?world=3d` until cutover. The [3D world plan](../project/design/world-3d.md) owns the phases, budgets and lanes.

1. Run `bun test src/tests/render/world3d-terrain.test.ts` after any change to [terrain-mesh.ts](../../src/client/world3d/terrain-mesh.ts). The test meshes every district.
2. Run `bun test src/tests/render/world3d-live.test.ts` after any change to [live.ts](../../src/client/world3d/live.ts) or [prop-shapes.ts](../../src/client/world3d/prop-shapes.ts). It checks the budget, the mesh names and the face winding.
3. Run `bun run shot --world 3d --out <prefix> "<district>"`. The script launches full Chromium with WebGPU and fails when the page falls back to Storybook (`data-world="unavailable"`). The page prints the reason as a console warning, and the script shows it.
4. Compare the capture with a default `bun run shot` of the same district. For the world edge and far districts, add `--zoom 6` or more. Add `--quality phone` to see the phone tier, which has no lens blur, glow or face detail. Check terrace heights, water banks, stairs, crossings, tree placement, and that every villager, creature and interactive prop of the 2D capture is present.
5. For a performance change, follow the [budgets](../project/design/world-3d.md#budgets) and the [scene profiling check](scene-perf-check.md). Measure one run at a time.
6. An engine change goes to the Shallot fork first. Then regenerate the patch with `bun patch @dylanebert/shallot@<version>`, edit, and `bun patch --commit`. Keep the file name `patches/shallot-room-host.patch`, because `package.json` and the log link to it. Install from scratch to prove the patch applies.
