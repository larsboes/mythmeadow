# Willowbank market hamlet

Willowbank's side lane opens into a court with full-scale buildings, clear thresholds, low walls, and planted edges. The creek trail and bridge stay open as through routes.

## Shipped

One shared layout drives building footprints, court paving, shop thresholds, dusk stalls, and authoritative interaction range in Storybook and Retro. The existing market quest visibly adds produce, dyed cloth, and an evening court with lit windows and open stalls. Travel routes, landmark IDs, upgrade IDs, and save formats are unchanged.

The bistro and atelier still use their existing upgrade flags: they replace a cottage and workshop on the same parcels instead of putting buildings on the through road. The flood marker moved to the approach; its discovery index didn't change. Stalls keep the same footprints at every quest stage so an evening transition cannot block a player in place. Day/night and stock variants are immutable rasters in the existing cache, not a second terrain build.

## Verification

Chrome covered daylight and dusk at normal zoom, both shop doors and bridge approaches, and the crossing to Lantern Reach and back. Clean, partial, and open-market fixtures exercised Canvas, opt-in WebGL sprites, Retro, and a 390 px viewport. Room tests completed the quest with four clients, rejected out-of-range evening restyles, and confirmed that a blocked legacy checkpoint falls back to Home Farm without losing town progress. `bun run check`: 54 passed at this milestone.
