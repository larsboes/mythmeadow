---
name: save-and-coop-check
description: Verify save compatibility, bitmask safety, and co-op sync when editing Zone, regionLandmarks, FORAGE_SPOTS, homestead-save.ts, cloud-save.ts, or src/game/ handlers.
---

# Save & co-op compatibility check

Fablefurrow persists player checkpoints, discoveries, and homesteads by numeric indices and bitmasks. Breaking ordering or coordinates strands returning players.

## Rules

1. **Append-only bitmasks & enums**: Never reorder or remove entries in `Zone` (`src/domain/zone.ts`), `regionLandmarks`, or `FORAGE_SPOTS` (`src/domain/map.ts`). Append only at the end.
2. **Save-safe region expansion**: When expanding an existing district, grow only east (`+x`) and south (`+z`) so existing `(zone, x, z)` coordinates stay valid. Shift neighboring region `origin`s without changing their local `(0, 0)` coordinates.
3. **Gates use existing progress**: Derive gated-tile access from existing story/creature/market/ferry state in `valleyAccess`—never add a dedicated save field for a gate.
4. **Co-op authority**: Keep room state validation in `src/game/validation.ts` and never let temporary replay rooms overwrite durable owner checkpoints.

## Verify

```sh
bun test src/tests/server/continue-save.test.ts src/tests/server/farm.test.ts src/tests/server/expansion.test.ts
bun run test:e2e
```
