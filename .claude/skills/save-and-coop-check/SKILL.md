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
4. **Co-op authority**: Keep room intent validation in `src/game/validation.ts`. Check import authority in `src/game/persistence.ts` and `src/game/homestead.ts`. A temporary room cannot write a durable checkpoint. Test who can hydrate the room before and after the original seat leaves.

## Verify

```sh
bun test src/tests/domain/save-layout.test.ts src/tests/game/checkpoint-resume.test.ts src/tests/game/homestead-import.test.ts src/tests/game/farm.test.ts src/tests/server/expansion.test.ts
bun run test:e2e
```

Use the [room architecture](../../../docs/room-architecture.md) to trace packed layouts, solo handoff, and owner versus guest authority. For a changed hydration flow, check Continue and Go online with an existing save as well as a fresh room.
