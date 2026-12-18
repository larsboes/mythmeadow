---
paths: >-
  src/client/world3d/{frame-policy,profile,scene,residency,quality}.ts
  src/client/net/{local-room,session}.ts src/client/scene-performance.ts
  scripts/scene-shot-{profile,soak}.ts src/tests/scene-shot-profile.test.ts package.json bun.lock
gates:
  - shot --world 3d --profile3d --walk ArrowDown:1000 --out test-results/profile-gate
---

# Profile the 3D world

[Doctor](../development.md#project-health) checks that the [profiler](../../scripts/scene-shot-profile.ts) reads frames from a live 3D canvas. This short run cannot establish a performance gain. Keep the [first-play checks](scene-perf-check.md) and [3D budgets](../project/design/world-3d.md#budgets).

## Compare two builds

1. Stop other heavy jobs. Run `bun run status`. Use the same browser, viewport, quality and starting tile for both builds.
2. Run the command below twice per build. Check the confirmed tiles. Walk through Willowbank into Briarwood Vale, then return through Willowbank to the start. The named stops after the walk measure separate arrivals.
3. Replace `--profile3d` with `--cpu` and repeat. Use these runs for browser CPU cost without the GPU recorder. Compare the change with the spread between runs.
4. Repeat with `--quality phone` for the emulated tier. Follow the [walking comparison](../project/playtest.md#walking-comparison) on the affected browser and physical phones.
5. For [buffer ownership](scene-perf-check.md), run `bun run shot --world 3d --quality desktop --settle 4750 --buffers Willowbank "Home Farm" Willowbank` separately. For a co-op comparison, sample the host after each guest leaves. Repeat with the same guests and looks before testing new ones.

```sh
bun run shot --world 3d --quality desktop --settle 4750 --profile3d \
  --at "Home Farm 3,21" --walk "ArrowDown:4000,ArrowLeft:3000,ArrowRight:3000,ArrowUp:4000" \
  Willowbank "Home Farm"
```

## Co-op memory

Run `bun run soak` for 30 minutes or `bun run soak 1` for a short [co-op check](../../scripts/scene-shot-soak.ts). The command starts a disposable farm. It waits for Rowan to join, walks both players south and back, and samples each page after garbage collection every minute. Check the host before the visit, with Rowan present and after departure. Compare repeated samples with the same players and clothes. A retained outfit after departure is different from growth on each repeat.

Run `bun run soak --looks` to compare fresh guests with different outfits. The host stays in the same farm for two rounds. Compare backing storage after each departure with the same departure in the next round. The geometry column includes decoded sources. The TypeGPU column includes host buffers, not device memory.

Run this separately from frame timing. Garbage collection and heap snapshots pause play. The test covers repeated movement, not an unlimited sequence of new looks.

## Read the results

- The shot measures three phases: 4 s idle after arrival, the `--walk`, and each district stop with the 4 s after it arrives. A stop the map reaches by fast travel lands at once, so its phase mostly times the districts that load and dress.
- Browser CPU adds process CPU seconds per wall second across this isolated Chromium instance. The GPU process consumes CPU too. This excludes the room server. Repeat if a process starts or exits during sampling.
- Session reports wall time inside active client updates in milliseconds per second. Add `--solo` without `--at` to measure the local room too. A server room has no local pump. Do not add these times to process CPU.
- The “Walk frames” line counts browser animation callbacks. “Cadence” counts actual Shallot steps per second with their interval percentiles. Expect fewer steps during idle animation. Check that input, camera movement, loading and either player's steps restore full cadence.
- GPU reports mean sampled time per frame and the most expensive spans. The [opt-in plugin](../../src/client/world3d/profile.ts) requests timestamp queries. Missing queries mean unknown cost. GPU readback trails the CPU by a few frames. Missed samples count from startup. Indirect commands are not visible object counts.
- “Engine CPU” adds the sampled wall time of every timed engine system per second. It is a lower bound of the renderer process CPU: work outside the systems, garbage collection and the GPU process are not in it.
- “Scene sync” counts the [3D sync](../../src/client/world3d/scene.ts) steps in the phase and the work they skipped: writes whose value had not changed and crown groups beyond the wind's reach. A zero count means the skip path did not run.
- “Unavailable” names each counter family the browser did not report. An unavailable counter is unknown cost, not zero.
- For CPU frame cost, compare `Rendering/prepare-global-transform-history` in the CPU systems output. This times one engine step’s transform preparation. Check `--cpu` separately before claiming a reduction across Chromium.
- Memory reports engine buffer and texture allocations. Never add those figures to Chromium backing storage. Neither is total process memory.
- Storybook draws until 3D starts. Its `--perf` marks, including `scene-frame`, do not time the active 3D renderer.
