---
name: scene-perf-check
description: Profile Fablefurrow walking, camera panning, and region-crossing performance using ?perf=1 marks in headless Chromium. Use after changes to terrain-cache, terrain-bake.worker, gpu-terrain, storybook, or visible-layers.
---

# Scene performance check

Verify that walking and crossing district borders do not cause main-thread terrain-bake spikes or texture-upload hitches.

## Run

```sh
bun run shot --perf --out test-results/perf "Willowbank" "Clover Hollow"
```

## What to check

1. **`terrain-demand` marks**: Should be absent or rare during normal walking (neighbors should pre-bake off-thread in `terrain-bake.worker.ts` and finish via `warmUrgent` / `warmNext`).
2. **`terrain-slice` marks**: Should stay within the `~3ms` active-frame budget (or `<= 12ms` during idle callbacks).
3. **`district-paint` & `scene-frame` marks**: Crossing a seam should not produce a single-frame spike.
4. **GPU mode**: Verify WebGL2 `TEXTURE_2D_ARRAY` LRU slot pooling (`gpu-terrain.ts`) pre-uploads neighbor chunks without dropping frames and draws the parallax cloud-sea backdrop.
5. **Caveat**: Always note that headless Chromium timings catch regressions and main-thread stalls, not real mobile/Safari GPU memory or display refresh cadence.
