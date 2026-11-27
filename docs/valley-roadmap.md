# Valley roadmap after the Willowbank hamlet

Keep Shallot authority, Canvas as default, Retro, co-op, and backwards-compatible saves. Work in playable slices, and measure before changing the renderer. New authored dialogue runs locally; no new personal history is sent to a dialogue provider.

## Shipped

1. **Willowbank evenings.** Ellis and Vera have daytime and market-specific greetings, one favourite food reaction each, a Confidant encounter after dusk and a Partner encounter under the stars. The room checks time, bond, gift inventory, and keeper proximity. Memories and keepsakes are private to the visiting profile, readable in Town & Bonds, and saved in an optional trailing mask that leaves the first 21 personal fields intact. Iona now responds to town, path, and relationship facts after the opening chapter.
2. **Home Farm polish.** The creek has a darker current, broken shallow-edge highlights, and sheltered clusters of bank foliage. The clearing morning shows tracks; the farm morning shows damp headlands and bright new shoots. Flower planters add blooms at their bases from the shared placement. These visuals add no collision or new save fields.
3. **District venues.** Walk to Reed Ring, Lantern Steps, and Moss Court from the Valley map. They add distinct rules for bracing, lunges, and tactics respectively. Moss Court requires the existing Battle Pavilion. Generic sparring and wild encounters still work away from the rings. The room selects and validates the venue; a client cannot choose a remote venue or bypass the Pavilion.

## Remaining

1. **World events and move-ins.** First playable event per path, using actual activity points, not a permanent dominant-path lockout. Use existing homestead state for the first physical plot/cottage, then extend only when the loop works. Decide who may initiate an event and who authorizes lasting changes to an owned co-op town before extending its save.
2. **More places and art.** Prototype the optional seed-stable meadow with a guaranteed route and add expressive portraits where a scene benefits. Sampled the six base looks and twelve layered combinations in four facings and walk/run poses at sprite scale. No obvious silhouette break justified changing the rig on those samples; close-up layer intersections and physical motion acceptance are still open. Add more battle formats only after assessing the three arenas already playable.
3. **Physical acceptance.** Measure movement and long frames on real devices. iPhone Safari and an older laptop are still untested. The 390 px Chrome checks cover layout, not physical-device performance. Verify extra terrain/streaming cost before a WebGPU firefly experiment or renderer-default change.

## Verification

`bun run check`: 61 passed. Room tests cover co-op scene isolation, one-time gift consumption, legacy-width profiles, arena proximity and the Pavilion gate. Disposable Chrome rooms exercised daylight, dusk and starlight, Continue and cloud restore at 390 px, Fresh chapter isolation, all three arena routes and battles, and Canvas/GPU/Retro. At the same game camera, captured each morning branch and reviewed the compact battle panel and mobile memory list.

A clean checkout installed with `bun install --frozen-lockfile` and passed all 61 checks. Its production server also passed Vera’s full Chrome visit: exactly one tart consumed, both keepsakes recorded, and **Continue** restored Vera as Partner, all three memories, and the Willowbank checkpoint. A separate smoke test on the local dev server started a Reed Ring trial in a temporary chapter.

Local evidence: `../fablefurrow-perf/valley-roadmap.K8PJ8U/`, especially `visits.log`, `vera-continue.log`, `arena-landscape.log`, `morning-branches.jpg`, `mobile-memories.png`, and `scene-looks.png`.
