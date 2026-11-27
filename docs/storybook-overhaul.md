# Storybook overhaul

Make Fablefurrow responsive from the first input and bring the whole valley up to the opening farm’s visual standard. Keep Shallot, the room protocol, saves, wardrobe IDs, Canvas as the default, and Retro. Don’t make an engine migration a prerequisite for better art.

Implementation and automated route checks are complete. Hands-on movement acceptance is tracked in [TODO.md](../TODO.md). Compare root and foot motion separately at normal game zoom before changing timing; hidden-window traces do not show what actually reached the display.

## A. Movement and turns

- [x] Derive all four sprite facings from projected tile travel. Warm the equipped look during room join and after changes; never substitute another heading. Use a directional stand-in while the exact facing is still baking.
- [x] Replace the two-pose cross-fade with separate eight-frame walk and run cycles. Drive them by rendered distance, with contact, passing, and planted/swing legs. Keep prediction bounded and keep one image per avatar per frame. Heading and stride tests protect the geometry and phase boundary; the contact sheet shows all four facings and both gaits.
- [x] Match confirmed interpolation to click-route cadence. On slow devices, reduce backing resolution and effects rather than deliberately dropping active movement to 30 FPS. Keep the existing keyboard send cadence and server validation. Check first press, reversals, stop, click routing, adjacent crossings, Retro, reduced motion, co-op, and reconnection.

## B. Willowbank art reference

- [x] Use Home Farm as the material and wayfinding reference. Replace Willowbank’s tile-grid ground with continuous meadow, worn paths, creek banks, a boardwalk, and a market clearing. Rebuild the shop silhouettes, signs, and vegetation clusters. Retain the authored collision and interaction tiles.
- [x] Give Iona, Ellis, and Vera distinctive clothes and hair in the player mesh pipeline. Stage them against the buildings without changing their interaction logic. Capture Willowbank in both daylight and dusk.
- [x] Use cached water gradients, ripples, and clipped tree reflections. Reject a live water shader for this pass: the reflection is static scenery and the cache already covers both renderer modes. The existing GPU renderer remains opt-in.

## C. Player art and wardrobe

- [x] Review front/profile/back and face close-ups for the six base looks and eight layered combinations. Repeat the inspection at scene scale and compare walk contact, walk passing, and run passing.
- [x] Fit underlying hair to stop it swallowing shorter styles. Rebuild the bob, curls, and braided silhouette; separate round and angular jaw/cheek shapes. Give the rain cape, shawl, and mantle distinct drape; improve linen, quilted vest, and garden overalls. Correct the front-face winding of the tailored shells so the visible fabric, not its interior, renders.
- [x] Keep wardrobe IDs, dyes, fitted presets, and original illustrated texture coordinates. Verify the WebGL dressing room, its Canvas context-loss fallback, and a live shop restyle. No generated assets or new dependencies.

## D. Valley rollout and verification

- [x] Carry the shared terrain and foliage pipeline through Lantern Reach and Mistwood, with different palettes, waterways, trees, paving, and landmarks. Bring Nessa and Alder into the matching NPC style. Leave Home Farm’s opening terrain intact.
- [x] Replay Farm → Willowbank → Lantern Reach → Mistwood in installed Chrome. Check the map-guided route, two-player room, a 390 px viewport, dressed characters, and opt-in GPU terrain/sprites. Verify a dropped client resumes and can move again. Use a managed Interceptor window for real Chrome interaction and day/dusk captures without stealing focus.
- [x] Run `bun run check` and `git diff --check`. Keep compositor intervals, Canvas frame timings, and input timings separate in reporting.

## Benchmark results

Temporary servers used disposable SQLite files, not the player's homestead.

- **Keyboard:** Three alternating before/after Chrome 158 runs on the Apple M4 Pro. Immediate cold taps measured about 15 ms median to the Canvas draw; fast buffered reversals still wait the legal turn. No prediction corrections in the tap/run samples. The old run rendered two stride poses and 207 partial-alpha avatar draws; the new run rendered all eight poses with no avatar cross-fades.
- **Click route:** Over three Farm → Willowbank runs per build, gaps over 34 ms between moving-footing draws fell from 16 to zero. This measures application draws, not physical refresh. Terrain builds at startup cost more for the richer Willowbank chunk (~7 ms vs <1 ms in the isolated probe); neither of the later crossings had a demand build on the active route.
- **Compositor:** Two before/after pairs at 957 × 861, DPR 2, ANGLE Metal. Walk/run `AnimationFrame::Presentation` medians stayed around 16.6 ms. Baseline p95 was 17.4–18.5 ms; polished p95 was 17.2–20.0 ms. Post-GC page heap went from 16.0–16.1 to 16.2 MiB. These are offscreen Chrome measurements, not a guarantee about physical presentation or a general FPS improvement.
- **Live smoke:** Interceptor reached Willowbank and captured both lighting states. Playwright exercised both player and guest, mobile layout, wardrobe context loss, the four-district route and a separate reconnect scenario. `bun run check`: 40 tests passed.
