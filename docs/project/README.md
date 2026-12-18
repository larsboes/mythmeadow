# Project notes

Mythmeadow gives friends a browser farm whose crops, creatures, and story choices change the same valley. The next milestone is a complete friends playtest, not a larger feature count. Players should enter without waiting for the film, walk without lag, grow and offer a crop, and know what to do after the chapter ends.

These notes hold direction, plans and release readiness. What the game does today is in the [playing guide](../playing.md). The work queue is the [GitHub issues](https://github.com/larsboes/mythmeadow/issues); do not keep a second backlog here.

## Current focus

The first playtest feedback calls for a more visible player and richer scenery. The [framing review](https://github.com/larsboes/mythmeadow/issues/65) kept the camera distance and added a stronger ground ring.

- **3D world.** The game starts in 3D with Storybook as the fallback. Continue the [3D world plan](design/world-3d.md); the phone tier and the look review are open.
- **Walking.** [#29](https://github.com/larsboes/mythmeadow/issues/29) covers small improvements across browsers. Faster terrain generation did not eliminate occasional late frames on the emulated phone tier. [Profile the return to Home Farm](../checks/world-3d-profile.md#compare-two-builds) before deciding whether to spread district loading across frames. The cause remains unverified. Use the [walking comparison](playtest.md#walking-comparison) to check other browsers and physical phones.
- **Characters.** Use the [wardrobe review](playtest.md#wardrobe-review) to check the wearer-specific previews. The [men’s art pass](men-art-pass.md) records the current designs. [#75](https://github.com/larsboes/mythmeadow/issues/75) tracks the next comparison. The [women’s art pass](women-art-pass.md) lists open hair defects.
- **Systems wait.** Breeding, legendaries, profiles, shiny boosts and dishes ship thin. Their [expansions](design/system-expansions.md) wait until the first loop is stable.

## Notes

| Note | Read when you |
| --- | --- |
| [Project direction](direction.md) | Need a rule for the whole game (3D world, devices, co-hosts, character art) or an open question with options and a recommendation |
| [First friends playtest](playtest.md) | Prepare or run a remote session |
| [Men's art pass](men-art-pass.md) | Work on Jun, Ren or Rowan |
| [Women's art pass](women-art-pass.md) | Work on Mira, Kit, Mei or Linnea, or on a salon cut |
| [The Waking Valley](design/waking-valley.md) | Write story, places or creatures |
| [Feature ideas](design/feature-ideas.md) | Propose a feature; each idea names its player problem |
| [System expansions](design/system-expansions.md) | Plan deeper breeding, legendaries, profiles, shiny boosts or dishes |
| [3D world plan](design/world-3d.md) | Work on the Shallot 3D world, its generators or the cutover |
| [Check cost](design/check-cost.md) | Change the local checks, doctor, the browser test launch or a CI workflow, or need the CPU cost of a gate |
| [Mesh storage study](design/mesh-storage.md) | Change how fitted looks are stored, sent or decoded, or speed up `build:avatar --check` |
| [Browser and engine plan](design/engine-plan.md) | Question the engine choice (historical commands and pins) |
| [Release readiness](release/readiness.md) | Prepare the public release: name, art, container image, field guide and hosting |
| [Dependency notices](release/dependency-notices.md) | Check a package licence or a container notice |
| [NOTICE](../../NOTICE.md) | Need the public summary of the art and third-party notices |

## Scope

Finish the first playable loop before you expand village building, farming depth, companion progression, or arena formats. The local [3D integration](design/world-3d.md) starts in 3D where supported and keeps Storybook as the fallback. See the [3D world direction](direction.md#3d-world).

**Team and title.** Confirm the roles for art and world direction, gameplay, co-op and hosting, and narrative together. Mythmeadow is a working title, not a cleared mark ([release readiness](release/readiness.md#name)).

## Keep the record

Follow the [documentation rules](../../CONTRIBUTING.md#write-documentation). In these notes, put a rule for the whole game in [Project direction](direction.md), a design fact in its design note, a release blocker in [Release readiness](release/readiness.md) and open work in an issue. The Docker image copies only the entry files, `src/` and `art/`, so these notes never ship in it.
