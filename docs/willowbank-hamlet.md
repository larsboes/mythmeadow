# Willowbank market hamlet

**Goal:** Turn the roadside shops into a small, readable town. The creek trail and bridge stay as through routes; a side lane opens into a court with full-scale buildings, thresholds, walls, and planted edges. Use a calm composition (enclosure, quiet ground, framed views), not extra decoration everywhere.

## Plan

1. [ ] Author one Willowbank layout for footprints, court approach, shop doors and night stalls. Keep bridge, trail, landmark IDs, market flags, town upgrade IDs and saves intact. Validate routes and server interaction range at each door and stall.
2. [ ] Paint the court, three distinct buildings, connected lane, and low garden boundaries. Move existing construction rewards off the bridge/road. Bake fixed art into existing terrain and sprite caches; render the same footprints in Retro.
3. [ ] Show the existing market work as visible changes: produce, dyed cloth, and a restored evening court. Open shop stalls and light windows at dusk without adding a new quest, changing progression, or rebuilding terrain each frame.
4. [ ] Check normal-zoom daylight and dusk views from both approaches, including the bridge, shop access, and a return save for an old tile. Test Canvas, opt-in GPU, and Retro in disposable Chrome rooms; run `bun run check` and `git diff --check`.
