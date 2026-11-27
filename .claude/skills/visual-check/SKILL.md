---
name: visual-check
description: Screenshot Fablefurrow districts in headless Chromium and review them. Use after any change to rendering, terrain, scenery, or the valley map, before you report the change as done. Not for gameplay rules; those have unit tests.
---

# Visual check

`bun run check` cannot see art. Look at the result before you report a rendering change.

## Take screenshots

```sh
bun run shot --out test-results/shot "Frostpeak Pass" "Saltmarrow Coast"
```

The script starts a disposable room server, creates a farm, and walks to each district in the given order. It writes `<out>-farm.png` and one PNG per district. `test-results/` is ignored by Git.

Options:

- `--keys "ArrowUp*9,ArrowRight*2"`: key presses after each arrival. `ArrowUp` is north (-z), `ArrowRight` is east (+x).
- `--zoom 6`: zoom out to see district edges and the cloud sea.
- `--map`: also capture the valley map dialog.
- `--perf`: print terrain-bake and frame timings from the `?perf=1` marks.

Walking is slow. Name the nearest districts first and keep to two or three per run. A walk to Frostpeak Pass takes about one minute.

## Review

1. Read each PNG with the Read tool.
2. To look closer, copy the file and crop it: `sips -c <height> <width> --cropOffset <y> <x> copy.png`.
3. Check: cliffs hide what stands behind them, stairs meet their landings, waterfalls land in water, no cloud or ground spills over a neighbor district, and labels stay readable.
4. Report what you saw. Headless Chromium is not device performance; say so when you quote timings.
