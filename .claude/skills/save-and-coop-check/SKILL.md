---
name: save-and-coop-check
description: Check save indices, migration, room authority, solo handoff, replication and cloud restore when changing persistent game or wardrobe data.
metadata:
  paths: >-
    src/game/** src/domain/{*save*,characters,tailoring,zone,map,regions/*,species,progression,story}.ts
    src/client/{storage,net}/** src/client/*session*.ts src/server/{*save*,*storage*,*room*,*sqlite*}.ts
    src/tests/{game,server}/** src/tests/domain/*save*.ts e2e/{*save*,*coop*,*handoff*,*room*}.ts
---

# Save and co-op compatibility

Trace a real older fixture through [saves](../../../docs/room-architecture.md#saves), [intent validation](../../../src/game/validation.ts) and [replication](../../../docs/room-architecture.md#replication). Use disposable data only.

- Append to `Zone`, `regionLandmarks` and `FORAGE_SPOTS`. Never reorder existing indices. Grow a district east or south. Move neighboring origins without changing their local coordinates. Derive gates from existing progress.
- Preserve the order of [wardrobe slots and choices](../../../src/domain/characters.ts). Check defaults for old saves, named looks, cloud restore, shop permissions, replicated styles and sprite cache keys. Reject invalid indices without mutating the equipped look.
- Verify who may import a checkpoint before and after the original seat leaves. Temporary rooms must not write durable checkpoints. Test guest rejection and owner success, not just the happy path.

Run `bun run check` and `bun run test:e2e`. For hydration changes, test Continue and Go online from an existing fixture and a fresh room. Confirm the restored positions, ownership and inventory on both clients after reconnecting. Use the [test setup](../../../docs/development.md#tests) if a LAN adapter is ambiguous.
