# Project notes

Mythmeadow gives friends a browser farm whose crops, creatures, and story choices change the same valley. The next milestone is a complete friends playtest, not a larger feature count. Players should enter without waiting for the film, walk without lag, grow and offer a crop, and know what to do after the chapter ends.

These notes hold direction, plans and decisions. What the game does today is in the [playing guide](../playing.md). The work queue is the [GitHub issues](https://github.com/larsboes/mythmeadow/issues); do not keep a second backlog here.

## Current focus

The first playtest feedback calls for a more visible player and richer scenery. Review the closer camera and scenery at Home Farm and Willowbank.

- **3D world.** Since 2026-12-16 the game starts in 3D with Storybook as the fallback. Continue the [3D world plan](design/world-3d.md); the phone tier and the owner's look review are open.
- **Walking.** [#29](https://github.com/larsboes/mythmeadow/issues/29) needs a [comparison in the affected browser](playtest.md#walking-comparison). Desktop Chromium did not reproduce the hitch.
- **Characters.** Use the [wardrobe review](playtest.md#wardrobe-review) to check the wearer-specific previews. The [men’s art pass](men-art-pass.md) still needs visual review. The [women’s art pass](women-art-pass.md) lists open hair defects. On 2026-12-17 the owner set the order: the women’s hair and clothes first, then a larger or closer player in play ([#65](https://github.com/larsboes/mythmeadow/issues/65)), then consolidation of the avatar code.
- **Systems wait.** Breeding, legendaries, profiles, shiny boosts and dishes ship thin. Their [expansions](design/system-expansions.md) wait until the first loop is stable ([systems review](archive/systems-review-2026-12-15.md)).

## Notes

| Note | Read when you |
| --- | --- |
| [Owner decisions](owner-decisions.md) | Need an open choice with options and a recommendation, or the direction the owner set |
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
| [Whiteboard sources](design/whiteboard/README.md) | Need the original team sketches |
| [Release decisions](release/decisions.md) | Prepare a release: licences, title, hosting, the public tree and the [local field guide](release/decisions.md#a-field-guide-on-github-pages--2026-12-17) |
| [Asset provenance](release/asset-provenance.md) | Check where an art asset came from |
| [Dependency notices](release/dependency-notices.md) | Check a package licence or a container notice |
| [NOTICE](../../NOTICE.md) | Need the public summary of the art and third-party notices |

### Archive

Finished work, kept as written history. These notes describe old paths and branches; do not follow them as instructions.

| Note | What it records |
| --- | --- |
| [Systems review, 2026-12-15](archive/systems-review-2026-12-15.md) | Which of five proposed systems shipped, and the order of work the owner set |
| [Codex run brief](archive/codex-run-brief.md) and [log](archive/codex-run-log.md) | The long agent run of 2026-12-02 and its evidence |
| [Rex handoffs](archive/rex-handoffs.md) | The 2026-12-02 and 2026-12-11 session checkpoints |
| [Diorama research, 2026-12-16](archive/diorama-research-2026-12-16.md) | The procedural-detail and lighting research behind the 3D world plan |
| [Engine brainstorm](archive/engine-brainstorm.md) | The imported planning chat behind the engine and title choices |

## Scope

Finish the first playable loop before you expand village building, farming depth, companion progression, or arena formats. The local [3D integration](design/world-3d.md) starts in 3D where supported and keeps Storybook as the fallback. See the [owner decision](owner-decisions.md#3d-world--2026-12-16).

**Team and title.** The team whiteboard proposes roles for art and world direction, gameplay, co-op and hosting, and narrative; confirm them together. Mythmeadow is a working title, not a cleared mark ([release decisions](release/decisions.md)).

## Keep the record

- Notes hold current state. Put a decision in the [owner decisions](owner-decisions.md), a design fact in its design note and open work in an issue. Replace stale text instead of adding to it. There is no dated log; Git history is the record.
- Date each measurement and name the command behind it. Say "unverified" when you did not check a cause.
- Cite a source for each claim: a repository path with a line, an upstream URL, or a decision and its date.
- Name local-only evidence (`avatar-review/`, `/tmp`) as plain text, not as a link. The [repo rules test](../../src/tests/repo-rules.test.ts) checks every link in `docs/`.
- Everything in `docs/` ships with the public repository. The Docker image copies only the entry files, `src/` and `art/`. Keep personal data, real player saves and screenshots of them out of `docs/`.
- The archive, the whiteboard and the asset provenance note name the games that inspired early drafts, as history. The [release name check](../releases.md#publish-the-public-repository) skips them; keep such names out of every other file.
