---
paths: >-
  src/client/scene-performance.ts src/client/world3d/{mount,avatar-tracking,residency}.ts src/client/render/avatar/*bake*.ts
  scripts/{benchmark*,scene-shot*,shot-buffers}.ts src/tests/shot-buffers.test.ts
  e2e/first-play* e2e/return-walk.e2e.ts src/server/build-browser.ts src/client/render/avatar/avatar-mesh-{codec,file}.ts
gates:
  - test:e2e first-play-budget first-play-smoke return-walk
---

# Scene performance

Use [the first-play procedure](../development.md#measure-first-play). Run one measurement at a time. Stop concurrent builds or wait for them to finish. Run the unchanged baseline twice with the same browser, viewport, route, flags and input. Record the difference alongside the effect.

- **First play:** `bun run bench:first-play --mode skip`. Compare animation-frame intervals, input latency, confirmed tiles and held and crossing samples. Use `bun run test:e2e first-play-budget` for the enforced budget. Never relax a threshold to pass.
- **Flaky or real budget miss:** `bun run bench:first-play --mode skip --runs 5` repeats the budget's route on a fresh server each run. It prints the startup bytes, first move and district paint of each run, then their minimum, median and maximum. Compare them with `firstPlayBudget` in [first-play-budget.e2e.ts](../../e2e/first-play-budget.e2e.ts). A miss in one run that the median clears is noise. A median over the limit is a regression. `--runs` defaults to 2.
- **Return walks:** `bun run bench:first-play --mode skip --returns 8`. A warmed leg lists no `district-mesh` job. `bun run test:e2e return-walk` enforces that.
- **3D renderer:** [Profile the active Shallot renderer](world-3d-profile.md) for CPU, GPU and cadence.
- **CPU buffers:** run `bun run shot --quality desktop --buffers --out test-results/desktop Willowbank` twice. Repeat with `--quality phone` and another output prefix. The [shot command](../../scripts/scene-shot.ts) collects garbage before each sample. Chromium includes external strings in backing storage. The separate ArrayBuffer table counts each store once by a retaining property: TypeGPU host buffers, ImageData, geometry or other. It excludes device memory and workers. Snapshots pause the page, so measure frame times separately.
- **Walking hitches:** `bun run shot --at "Home Farm 3,21" --walk "ArrowDown:4000,ArrowLeft:3000"` holds keys from a fixed tile and prints frame percentiles and each hitch with its tile.
- **Devices:** keep headless timings separate from the [walking comparison](../project/playtest.md#walking-comparison) on a physical phone.

Run the [visual checks](visual-check.md) and `bun run check`. Report the command, path evidence and remaining uncertainty. A run that missed the changed path measures nothing.
