# Project notes

Mythmeadow gives friends a browser farm whose crops, creatures, and story choices change the same valley. Players should enter without waiting for the film, walk without lag, grow and offer a crop, and know what to do after the chapter ends.

These notes hold direction, plans and release readiness. What the game does today is in the [playing guide](../playing.md). The work queue is the [GitHub issues](https://github.com/larsboes/mythmeadow/issues); do not keep a second backlog here.

## Current focus

The World and Features milestones are done, and [chapter two](design/chapter-two.md) is built. The second friends playtest is on 2026-12-27 ([#80](https://github.com/larsboes/mythmeadow/issues/80)). The active milestone is [Lean pipeline](https://github.com/larsboes/mythmeadow/milestone/4): cheaper checks and modular characters, in the order of [#128](https://github.com/larsboes/mythmeadow/issues/128). [Working mode](../../AGENTS.md#working-mode) sets the working rules.

- **3D world.** The 3D world is the only world view. The [3D world plan](design/world-3d.md) lists what each phase still misses.
- **Checks.** Story and quest flows move from browser tests to room-level Bun tests. About 15 browser smoke flows stay ([#98](https://github.com/larsboes/mythmeadow/issues/98)). Remove a browser flow only after a room test covers it.
- **Characters.** Garments become checked-in `.glb` assets on one rig per body, with structure checks only. The Blender build leaves `quick` and `doctor` ([#32](https://github.com/larsboes/mythmeadow/issues/32)). The [design note](design/modular-characters.md) defines a prototype, which stays on a branch until after the playtest. Until then the shipped art is frozen. Add no looks and do not rebuild the cast. Fix only a defect a player sees in play. The [men’s](men-art-pass.md) and [women’s](women-art-pass.md) art passes record the current designs.
- **Walking.** Clean Chromium walks meet the frame budget ([#29](https://github.com/larsboes/mythmeadow/issues/29)). Performance work resumes only from a real-device report taken with the [walking comparison](playtest.md#walking-comparison).
- **Systems wait.** Breeding, legendaries, profiles, shiny boosts and dishes ship thin. Their [expansions](design/system-expansions.md) come after the Lean pipeline milestone.

## Notes

| Note | Read when you |
| --- | --- |
| [Project direction](direction.md) | Need a rule for the whole game (3D world, devices, co-hosts, character art) or an open question with options and a recommendation |
| [First friends playtest](playtest.md) | Prepare or run a remote session |
| [Men's art pass](men-art-pass.md) | Work on Jun, Ren or Rowan |
| [Women's art pass](women-art-pass.md) | Work on Mira, Kit, Mei or Linnea, or on a salon cut |
| [The Waking Valley](design/waking-valley.md) | Write story, places or creatures |
| [Chapter two](design/chapter-two.md) | Follow the three arcs after the rillkin uses its gift |
| [Feature ideas](design/feature-ideas.md) | Propose a feature; each idea names its player problem. Every listed idea is built |
| [System expansions](design/system-expansions.md) | Plan deeper breeding, legendaries, profiles, shiny boosts or dishes |
| [3D world plan](design/world-3d.md) | Work on the Shallot 3D world, its generators or the cutover |
| [Check cost](design/check-cost.md) | Change the local checks, doctor, the browser test launch or a CI workflow, or need the CPU cost of a gate |
| [Modular characters](design/modular-characters.md) | Work on character meshes, garments, the rig or generated villagers |
| [Mesh storage study](design/mesh-storage.md) | Change how today's per-look meshes are stored or decoded. [#32](https://github.com/larsboes/mythmeadow/issues/32) replaces them with garment assets |
| [Browser and engine plan](design/engine-plan.md) | Question the engine choice (historical commands and pins) |
| [Release readiness](release/readiness.md) | Prepare the public release: name, art, container image, field guide and hosting |
| [Dependency notices](release/dependency-notices.md) | Check a package licence or a container notice |
| [NOTICE](../../NOTICE.md) | Need the public summary of the art and third-party notices |

## Scope

Finish the first playable loop before you expand village building, farming depth, companion progression, or arena formats. The [3D integration](design/world-3d.md) is the only world view. See the [3D world direction](direction.md#3d-world).

**Team and title.** Confirm the roles for art and world direction, gameplay, co-op and hosting, and narrative together. Mythmeadow is a working title, not a cleared mark ([release readiness](release/readiness.md#name)).

## Keep the record

Follow the [documentation rules](../../CONTRIBUTING.md#write-documentation). In these notes, put a rule for the whole game in [Project direction](direction.md), a design fact in its design note, a release blocker in [Release readiness](release/readiness.md) and open work in an issue. The Docker image copies only the entry files, `src/` and `art/`, so these notes never ship in it.
