# Valley foundations: continuity, shared components, and efficiency

**Resume here:** Read `AGENTS.md` and the active slice below. Inspect `git status` and preserve the existing migration and all unrelated edits. Advance one verified slice at a time; update this plan with the evidence, decision, and next unchecked item. Keep scripts/results with local evidence unless they are reusable project tests. Preserve the Shallot simulation, save format, default Canvas renderer, and supported view modes.

**Status: implementation and automated verification complete.** The remaining acceptance check is physical-display feel at normal game zoom. Use the live game to try the Farm road, both Willowbank landings, and a quick walk/run reversal before changing animation timing again.

## A. Connect the landscape

- [x] Captured matched Chrome views on both approaches and at the boardwalk. Removed the dirt skirts, blended shared meadow edges, and baked irregular verges with scrub and painted foliage. Only shared borders carry tracks through; the fringe adds no walkable tiles.
- [x] Replaced the last placeholder trees on Home Farm with the same bounded species/variant rasters used elsewhere. Both boardwalk landings now have gravel aprons meeting the dirt track. Chrome exercised Canvas, GPU terrain/sprites, and the route to Mistwood. `bun run check`: 41 passed; `git diff --check` clean. Local evidence: `../fablefurrow-perf/valley-foundations.1RwsYA/landscape-comparison.jpg`, `landscape/`.

## B. Build shared components by removing duplication

- [x] Shared the terrain brushes and static sprite placement, and removed the old tree painter. Scene mount is down from 616 to 303 lines: Storybook rendering, avatar reconciliation, and inverse camera projection now have their own modules. Direct tests cover exact prediction handoff, correction, crop hit-testing, and Retro tile boundaries.
- [x] Reused typed select options, guarded labels, and pressed-state updates in the HUD, wardrobe, and boutique. Chrome exercised click routes, held walk/run, Retro, reduced motion, all districts, and GPU settings. `bun run check`: 43 passed. Evidence: `components/` in the local archive.

## C. Measure, then improve the hot paths

- [x] Replayed [Storybook](storybook-overhaul.md#local-evidence) and the four-seat valley benchmark on Chrome 158 / Apple M4 Pro (ANGLE Metal). Measured Canvas operations, main-thread draw work, compositor presentation, GC heap, wardrobe tasks, and terrain demand separately.
- [x] Cached Home Farm's remaining sorted edge plants and resolved static raster coordinates when publishing a terrain chunk. A walk at 957 CSS px used **88 → 5** Canvas `save()` calls and **219 → 84** `fill()` calls per Home Farm frame; Willowbank used **82 → 7** `save()` calls. Clear idle stayed at zero paints. Two walk/run trace pairs spent **18–31% less total time** in scene draws on Home Farm. Desktop and 390 px results varied; compositor presentation stayed about 16–17 ms median, with p95 varying between ~17 and 22 ms. Post-GC walk/run heap stayed around 16 MiB. Preloading built the visible Farm and Willowbank chunks on join; the benchmark crossings did not add demand builds.
- [x] Reused bounded footing and shadow sprites in opt-in WebGL. The four-seat walk benchmark's `128x128` uploads (avatar staging) dropped to zero. Per-seat upload totals over 3.7 s fell from **95–106 to 41–56 MiB** at normal CPU speed and **54–63 to 28–31 MiB** at 4× slowdown. Dynamic dust, tools, stand-ins, and non-avatar effects still use staging. Canvas remains default; do not enlarge the atlas or switch renderers on this evidence.
- [x] Moved quest UI into a scoped view and cached journal derivation by story facts instead of rebuilding strings on movement snapshots. Wardrobe's largest main-thread task in the repeated outfit replay was 38.8 ms; no further wardrobe optimization claimed. Separately sampled 2,400 ticks per workload × three runs of a four-seat Shallot room, with and without homestead serialization to an in-memory writer. `host.pump()` p95 was 0.051–0.063 ms. Did not change serialization, SQLite writes, or room authorization: the local benchmark excludes real network and disk cost and gives no reason to rewrite them.

## Verification and release

`bun run check` passed (43 tests); `git diff --check` was clean. Fresh Chrome contexts and temporary SQLite rooms covered four districts, both crossings in the benchmark, reconnect, click routes, Retro, reduced motion, GPU modes, and desktop/390 px quest, tools, map, and named outfit controls. A separate background Interceptor run joined the temporary room and reached Willowbank; its named browser group was closed afterward. Canvas remains default; walkability, input cadence, save formats, and the Shallot protocol are unchanged.

Local archive: `../fablefurrow-perf/valley-foundations.1RwsYA/`. Start with `landscape-comparison.jpg`, `final/canvas-gpu-comparison.jpg`, and `final/compositor-summary.txt`. The background Interceptor capture is `final/interceptor-willowbank.webp`. Instrumented counts are in `{components,rasters}/canvas-work.jsonl`, upload breakdowns in `final/valley-304{1,2}.json`, and isolated room samples in `final/room-bench.jsonl`. Offscreen Chrome compositor events are not evidence of physical scanout or hands-on input feel.
