---
paths: >-
  src/game/** src/domain/{*save*,characters,tailoring,zone,map,regions/*,species,progression,story,bell,supper,school}.ts scripts/shot-spot.ts
  src/client/{storage,net}/** src/client/*session*.ts src/server/{*save*,*storage*,*room*,*sqlite*}.ts
  src/tests/{game,server}/** src/tests/domain/*save*.ts e2e/{*save*,*coop*,*handoff*,*room*,cohost.e2e,farm-server}.ts
  src/client/views/{wardrobe*,lookbook,named-looks,boutique*}.ts e2e/{wardrobe,dressing-room,go-online,outfit-links}.e2e.ts
gates:
  - test:e2e
---

# Save and co-op compatibility

Trace a real older fixture through [saves](../room-architecture.md#saves), [intent validation](../../src/game/validation.ts) and [replication](../room-architecture.md#replication). Use disposable data only.

- Append to `Zone`, `regionLandmarks` and `FORAGE_SPOTS`. Never reorder existing indices. Grow a district east or south. Move neighboring origins without changing their local coordinates. Derive gates from existing progress.
- Preserve the order of [wardrobe slots and choices](../../src/domain/characters.ts). Check defaults for old saves, named looks, cloud restore, shop permissions, replicated styles and sprite cache keys. Reject invalid indices without mutating the equipped look.
- Check [a new farm's harvest](../../src/tests/game/harvest-journey.test.ts) after **Continue** and with a guest. The [solo flow](../../e2e/farm.e2e.ts) checks the record that a tab keeps for itself.
- Check [the bell handoff](../../src/tests/game/bell-journey.test.ts) after **Continue** and **Go online**, and [its buttons and labels](../../e2e/bell.e2e.ts). The [shot fixture](../../scripts/shot-spot.ts) also writes the homestead tail. With `--at` and `--bell beds` or `--bell gate`, check the confirmed resume tile and the labeled post.
- Check [A place for Iona](../../src/tests/game/supper-journey.test.ts) with two cooks, after Continue and through Go online, and [its board and labels](../../e2e/supper.e2e.ts). Use `--supper` with `--at` to see the saved bowl in Willowbank or the invitation at Home Farm.
- Check [The cottage school](../../src/tests/game/school-journey.test.ts) after a guest’s bout, Continue and Go online, and [its label, pages and buttons](../../e2e/school.e2e.ts). Use `--school` with `--at` for the book at Home Farm and the tip at Reed Ring.
- Verify who may import a checkpoint before and after the original seat leaves. Temporary rooms must not write durable checkpoints. Test guest rejection and owner success, not just the happy path.

The [co-host check](../../e2e/cohost.e2e.ts) runs against a snapshot of a live disposable database. It cannot verify the deployed backup system. Use the [hosting checklist](../hosting.md#verify-before-sharing) on the chosen host.

Run `bun run check` and `bun run test:e2e`. For hydration changes, test Continue and Go online from an existing fixture and a fresh room. Confirm the restored positions, ownership and inventory on both clients after reconnecting. Use the [test setup](../development.md#tests) if a LAN adapter is ambiguous.
