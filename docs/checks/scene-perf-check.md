---
paths: >-
  src/client/render/scene/{terrain*,*gpu*,*atlas*,storybook,visible*,foreground,camera,scene-frame,frame-resolution,avatar-tracking}.ts
  src/client/render/avatar/{*bake*,*sprite*}.ts src/client/scene-performance.ts scripts/{benchmark*,scene-shot*,shot-buffers}.ts src/tests/shot-buffers.test.ts
  e2e/first-play* src/server/{build-browser,mesh-bundle}.ts src/mesh-delta.ts src/client/render/avatar/avatar-mesh-{codec,file}.ts
gates:
  - test:e2e first-play-budget first-play-smoke
---

# Scene performance

Use [the profiling procedure](../development.md#measure-first-play-separately-from-the-terrain-tour). Run one measurement at a time. Stop concurrent builds or wait for them to finish. Run the unchanged baseline twice with the same browser, viewport, route, flags and input. Record the difference alongside the effect.

- **3D:** [Profile the active Shallot renderer](world-3d-profile.md) separately from Storybook startup.
- **First play:** `bun run bench:first-play --mode skip`. Compare animation-frame intervals, input latency, confirmed tiles and held and crossing samples. Use `bun run test:e2e first-play-budget` for the enforced budget. Never relax a threshold to pass.
- **Walking and baking:** `bun run shot --perf --out test-results/perf "Willowbank" "Clover Hollow"`. Check `terrain-slice` for the district and raster tier. A scheduling budget does not preempt a running work unit. Compare `terrain-residency` and `scene-frame` across tiers. For the worker path, add `--worker-terrain` and check the worker-backed district count.
- **Memory:** add `--memory` to a shot route. It prints live pixel memory and the JS heap after each arrival, then the largest owners by allocation site. It counts main-thread canvases, bitmaps, images and WebGL textures, not worker or browser copies. Profile an unminified build to read the owner names.
- **CPU buffers:** run `bun run shot --world 3d --quality desktop --buffers --out test-results/desktop Willowbank` twice. Repeat with `--quality phone` and another output prefix. The [shot command](../../scripts/scene-shot.ts) collects garbage before each sample. Chromium includes external strings in backing storage. The separate ArrayBuffer table counts each store once by a retaining property: TypeGPU host buffers, ImageData, geometry or other. It excludes device memory and workers. Snapshots pause the page, so measure frame times separately.
- **Walking hitches:** `bun run shot --perf --at "Home Farm 3,21" --walk "ArrowDown:4000,ArrowLeft:3000"` holds keys from a fixed tile and prints frame percentiles and each hitch with its tile.
- **GPU:** verify actual GPU draws on the same route. A Canvas avatar trace, a successful upload or a renderer preference is not proof of a GPU draw. Keep headless timings separate from [device measurements](../development.md#check-the-terrain-cache-on-iphone).

Run the [visual checks](visual-check.md) and `bun run check`. Report the command, path evidence and remaining uncertainty. A run that missed the changed path measures nothing.
