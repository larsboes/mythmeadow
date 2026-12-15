# Room Architecture

One room is one farm: a shared world and one seat per tile in `SPAWN_TILES` ([home-farm.ts](../src/domain/regions/home-farm.ts)). The room code in [`src/game/`](../src/game/) is a Shallot `Game` ([farm.ts](../src/game/farm.ts)). The same code runs on the Bun server and in a solo browser tab.

## Intents

A client sends operations as number arrays. The first number is an `Action` or `TrainingAction` id.

1. `validateFarmIntent` ([validation.ts](../src/game/validation.ts)) checks the shape and ranges of each record. It does not read the world.
2. `applyFarmIntent` ([handlers.ts](../src/game/handlers.ts)) sends each operation to its handler module. Handlers check game rules against room state, for example distance to a crop or the story stage.
3. A seat takes one step per `MOVE_INTERVAL` ticks, or `RUN_INTERVAL` ticks when running, through `MoveClock` ([world-handlers.ts](../src/game/world-handlers.ts)).

## Replication

`farm.rules` ([farm.ts](../src/game/farm.ts)) sends the shared farm entity (story, trail, garden, town, a pending villager move-in, grove) to every seat. A component missing from these rules stays on the server even when it is in `schema`. A seat receives its own inventory, training, creature roster, incubating egg, legendary record, stats, bonds, dish boost, and transient movement clock. For other seats it receives only the avatar and waypoint. The public avatar carries the active creature's species and shiny flag; its XP, slot, and the rest of the roster are private. The client builds a `FarmSnapshot` ([snapshot.ts](../src/game/snapshot.ts)) only when the replicated rows change.

The client schedules a step no earlier than the room’s last reported legal tick and does not queue more moves behind a future step. The room still validates cooldown and destination. If two requests arrive on the same tick, a cooldown refusal names the request; only the latest unexpired press can retry once. The movement clock is not saved. A preview ends on confirmation, a refused request, or the `previewWindowMs` deadline ([movement-timing.ts](../src/client/movement-timing.ts)); the confirmed tile always wins. [Diagnose walking lag](development.md#diagnose-walking-lag) explains the timing marks.

## Breeding

`Action.Breed` takes two distinct roster slots at the Home Farm cottage path. [Breeding rules](../src/domain/breeding.ts) define the level requirement, incubation duration, hybrid table, and base shiny odds. Hybrids use a single parent affinity in combat and have no wild spawn. The room checks deadlines each fixed tick after intents. If the roster is full, the egg waits without drawing a roll. Successful wild acquisitions and hatches draw from the same per-room seeded stream, independent of Shallot's transport simulation. Both sample the shared ripe garden and the acquiring seat's Explorer points at acquisition; `shinyBoost` caps their sum.

## Legendary arenas

[Legendary venues](../src/domain/legendary.ts) extend the district arena table with the gate, opponent, recommended level, and phase rules. The room derives the venue from the confirmed avatar tile and checks its existing `valleyAccess` gate for both `DistrictArena` and `ClaimLegendary` intents. The battle phase is transient; depleting the final phase records a defeat on the seat's private legendary record. A claim at the ring requires that defeat, an unclaimed catch, and roster space. Only the successful claim appends a creature and draws from the normal catch shiny stream. Legendaries aren't valid wild encounters, generic sparring opponents, or breeding parents.

## Hosts

- **Server**: `serveRooms` in [server.ts](../src/server/server.ts) hosts rooms over WebSocket and stores checkpoints in SQLite.
- **Solo**: `openLocalRoom` ([local-room.ts](../src/client/net/local-room.ts)) hosts the same `Game` in the tab through Shallot's `local()`, with the checkpoint in localStorage. The room advances once per animation frame, so a hidden tab pauses the world. Friends cannot join a browser-hosted room. `?solo=1` selects it, and the game also uses it when `/rooms` fails.

## Opening to friends

**Go online** reserves a private code through Shallot's existing `POST /rooms` path. The tab flushes and pauses its solo room, then connects using the reservation's creator token and the same owner key. It hands over personal progress via `LoadProfile` and the solo checkpoint via `LoadHomestead`, before sending appearance selection. The server compares against the record claimed by this room. The newer write wins; an untimed checkpoint is oldest and a tie keeps the server's copy. This compares wall-clock times from the two hosts, so a misset device clock can affect the result.

The transfer uses the existing homestead and personal validators, checks the resume route against the winning homestead and loaded roster, and is accepted only from the initial owner before appearance selection. After the new seat is confirmed and its entry terrain is ready, the tab switches sessions without a reload. A reservation or connection failure leaves the solo room playable. Online invites share only the room code, never the creator token or owner key. The welcome screen's **Join by code** and invite links use the same guest join path. A room with friends in it keeps running after its owner leaves; guests cannot reopen the saved world.

**Co-hosts.** The owner can issue up to `cohostGrantLimit` named co-host grants through `/api/cohosts` ([`cohost-api.ts`](../src/server/cohost-api.ts)), authenticated with the owner key. A grant is a `cohost:` token, returned once and stored only as its hash. A room credential that is a live grant authenticates as the owner, so the co-host reopens and writes the owner's checkpoint ([owner decision](project/owner-decisions.md#co-hosts--2026-12-15)). Revoking the grant refuses new rooms with `revokedCohostReason`; a room already open keeps running. Each claim raises the record's revision, so when a second host reopens the homestead the older room's `FarmStore.write` returns false and that room stops saving and sets `Plot.superseded`, which the HUD announces. The owner issues and revokes invites under **Co-hosts** in the Cloud save dialog ([`cohost-view.ts`](../src/client/views/cohost-view.ts)). An invite link carries the token as `?cohost=`. It offers only **Continue**, never a farm hosted in the tab, and a revoked link shows the refusal.

Each seat can send its entry and save hydration intents while choosing a character. The game applies gameplay intents after that seat finishes selection, including later operations in the same tick. The early chapter’s crop recovery on departure also requires a selected seat. Admitted guests can contribute to shared progress.

## Saves

`withHomesteadPersistence` ([persistence.ts](../src/game/persistence.ts)) wraps the `Game` for both hosts. Each host gives it a `FarmStore` for an owner and a clock.

- **Owner**: the initial first seat (slot 0) with a valid account key. The room stores the SHA-256 of that key, not the key. **Fresh chapter** rooms and guests join without a credential and never claim a checkpoint.
- **Checkpoint**: the homestead state ([homestead-save.ts](../src/domain/homestead-save.ts)), the owner's resume tile, and the optional `writtenAt` write time in Unix milliseconds. Older checkpoints without a time still restore. The room checks for changes every `saveInterval` ticks and when a seat leaves; unchanged state does not get a new timestamp.
- **One writer**: each server claim increases the owner's SQLite revision, and a write applies only with the revision it claimed. When a second room claims the same owner, the first room's writes stop.
- **Restore** checks for a route from Home Farm using the restored homestead. If that first check fails, the room tries again after the owner loads their personal roster before character selection. With no reachable route, the owner starts at Home Farm.
- **Damaged saves** cause an owned room to refuse entry if its stored homestead fails JSON decoding or validation. Cloud Restore reports the same damage and can still recover the personal profile. The original homestead data remains available for recovery, and a fresh chapter can still open without claiming it.
- **Profile**: wardrobe, encounter notes, world-event perks, the creature roster, the incubating egg, and legendary wins and catches belong to the player, not the room. The client sends them once per seat per session (`Action.LoadProfile`, [personal-save.ts](../src/domain/personal-save.ts)). Cloud saves of the profile go through [cloud-api.ts](../src/server/cloud-api.ts).
- **Looks**: browser and cloud saves store the equipped and named looks as numeric wardrobe slots, not preset IDs. The [lookFields](../src/domain/characters.ts) order puts fitting indices after the existing item slots. Old saves default missing fittings to the original shape. Appearance and restyle intents use the complete list, so use matching client and server builds. The avatar replicates the equipped settings. Only the farm wardrobe can change the full fit after entry. Homestead checkpoints contain no looks.
- **Layout**: save arrays are positional. Add fields only at the end of `homesteadFields` and `personalFields`, so old saves keep their positions. [save-layout.test.ts](../src/tests/domain/save-layout.test.ts) checks this.
- **Creature roster**: the profile suffix holds the active slot and one packed word per creature, with no padding up to `ROSTER_CAP`. Without the suffix, the room restores one creature per legacy owned species, copies its XP up to `TRAINING_XP_CAP`, and selects the former partner when owned. The suffix always takes precedence when present. The legacy prefix still projects one creature per original species: the active individual's XP for its species, highest XP for each other species, and the active species as partner if representable (otherwise the first represented species). A prefix-only reader cannot see duplicates or shiny status; older builds that require the exact old length reject the extended array.
- **Egg**: after the occupied roster slots, an optional `eggTag` (not a valid creature word) introduces the two parent species in selection order and remaining incubation ticks. An egg-free profile keeps the pre-breeding layout. On `LoadProfile`, the room rebases the saved remaining ticks onto its own clock. A ready egg waiting for roster space saves with zero ticks left. Opening a saved profile does not count time spent outside the room.
- **Legendaries**: an optional `legendaryTag` follows the occupied roster slots and egg, if any. Its `defeated` and `caught` bitmasks use append-only venue positions. These are separate from discovery bits (shared with the room) and encounter wins (transient). Old profiles without the tag start with neither flag set. A caught bit requires its defeated bit and exactly one corresponding roster entry. Mid-bout stamina and phase are not saved.
- **Extra seeds**: an optional `extraSeedsTag` after the roster, egg and legendary progress carries the second packed seed word (`seedBagExtra`), leaving every original seed byte in place. Profiles without the tag have no stock in that word. The shared garden still saves each plant's existing seed-index and growth word.
