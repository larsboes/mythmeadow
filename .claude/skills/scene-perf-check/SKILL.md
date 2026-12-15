---
name: scene-perf-check
description: Measure scene, first-play, sprite, terrain, camera and region-crossing performance. Use when changing caching, renderer selection, workers or performance budgets.
metadata:
  paths: >-
    src/client/render/scene/{terrain*,*gpu*,*atlas*,storybook,visible*,foreground,camera,scene-frame,frame-resolution,avatar-tracking}.ts
    src/client/render/avatar/{*bake*,*sprite*}.ts src/client/scene-performance.ts scripts/{benchmark*,scene-shot*}.ts
    e2e/first-play* src/server/build-browser.ts
---

# Scene performance

Use [the profiling procedure](../../../docs/development.md#measure-first-play-separately-from-the-terrain-tour). Run one measurement at a time. Stop concurrent builds or wait for them to finish. Run the unchanged baseline twice with the same browser, viewport, route, flags and input. Record the difference alongside the effect.

- **First play:** `bun run bench:first-play --mode skip`. Compare animation-frame intervals, input latency, confirmed tiles and held and crossing samples. Use `bun run test:e2e first-play-budget` for the enforced budget. Never relax a threshold to pass.
- **Walking and baking:** `bun run shot --perf --out test-results/perf "Willowbank" "Clover Hollow"`. Check `terrain-slice` for the district and raster tier. A scheduling budget does not preempt a running work unit. Compare `terrain-residency` and `scene-frame` across tiers. For the worker path, add `--worker-terrain` and check the worker-backed district count.
- **Memory:** add `--memory` to a shot route. It prints live pixel memory and the JS heap after each arrival, then the largest owners by allocation site. It counts main-thread canvases, bitmaps, images and WebGL textures, not worker or browser copies. Profile an unminified build to read the owner names.
- **Walking hitches:** `bun run shot --perf --at "Home Farm 3,21" --walk "ArrowDown:4000,ArrowLeft:3000"` holds keys from a fixed tile and prints frame percentiles and each hitch with its tile.
- **GPU:** verify actual GPU draws on the same route. A Canvas avatar trace, a successful upload or a renderer preference is not proof of a GPU draw. Keep headless timings separate from [device measurements](../../../docs/development.md#check-the-terrain-cache-on-iphone).

Run the [visual checks](../visual-check/SKILL.md) and `bun run check`. Report the command, path evidence and remaining uncertainty. A run that missed the changed path measures nothing.
