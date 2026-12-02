---
name: scene-perf-check
description: Profile Fablefurrow walking, camera panning, and region-crossing performance using ?perf=1 marks in headless Chromium. Use after changes to terrain-cache, terrain-bake.worker, gpu-terrain, storybook, or visible-layers.
---

# Scene performance check

Use the [movement profiling procedure](../../../docs/development.md#measure-first-play-separately-from-the-terrain-tour) for baseline runs and interpretation. Use the same browser, route, and options before and after a change.

## Run

```sh
bun run shot --perf --out test-results/perf "Willowbank" "Clover Hollow"
bun run bench:first-play --mode skip
```

## What to check

1. Use `terrain-slice` to identify the district and raster tier that ran. `sliceBudgetMs` and `reducedSliceBudgetMs` are scheduling budgets. Once started, a unit of terrain work can extend beyond the budget.
2. Compare `terrain-residency` and the `scene-frame` groups with and without a reduced raster. Add `--worker-terrain` for the opt-in worker and check the reported worker-backed district count.
3. Use the first-play benchmark's real animation-frame intervals for held cadence and seam stalls. Check its confirmed tiles and compare its held and crossing samples with both baseline runs.
4. For a GPU change, verify real GPU draws and confirm the same route. Record headless results and physical-device measurements separately.
