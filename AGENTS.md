# Mythmeadow contributor guide

## Start with the checkout

1. Run `bun run status` before editing. Check the branch, recent commits, local changes and the open issues it lists (`now` first). Local refs are not proof that a push or merge happened. Do not assume a branch, a running server or the state in an old handoff.
2. Identify the files you own. For planned work, run `bun run status --for src/domain/regions/home-farm.ts` with your own paths. Read every [matching guide](docs/development.md#project-status). Check the behavior too. A UI change that alters saved values also needs save checks.
3. Reproduce the problem or define an observable acceptance check. Trace the existing owner through its callers before adding code. For parallel work, [divide ownership](docs/development.md#stage-parallel-work) including generated outputs. If another session has local changes, start your own worktree: `git worktree add ../mythmeadow-wt/<branch> -b <branch> main`, then `bun install --frozen-lockfile` in it. Do not reset, stash, overwrite or stage another session’s edits.
4. Use the Bun version in [package.json](package.json) and the [test setup](docs/development.md#tests). Use `bun run` to discover scripts. Use `bun run status --json` for exact wardrobe routes and matched files. Neither command runs checks.

## Working mode

The [current focus](docs/project/README.md#current-focus) names the active milestone. These rules override the broader checks below while it holds.

1. Pick work from the milestone that the current focus names. Put other findings in a new issue without a milestone.
2. Ship vertical slices. Write the rule in [domain](src/domain) with a unit test. Wire the room and client. Add or extend one browser flow. A slice is done when it plays in `bun run dev` and its browser test passes.
3. Run `bun run quick` while editing. Run `bun run doctor` once before the push.
4. For a UI or scene change, take one wide and one `--narrow` `bun run shot` of the changed place. Do the full visual guide only when the change targets layout or scenery.
5. Character art is [frozen](docs/project/README.md#current-focus) until [#1](https://github.com/larsboes/mythmeadow/issues/1) converts the cast. Do not add looks or rebuild the cast. Fix only a defect a player sees in play.
6. Do not profile or optimize without a reproducible report from a real device, recorded by the [walking comparison](docs/project/playtest.md#walking-comparison).
7. End each session with one comment on the issue you worked on: what a player can do now that they could not before.

## Verification

Keep verification **incremental, dynamic and adaptive**. Start with the Git diff, including untracked files. Select checks from the affected behavior and the matching guides. Widen coverage when shared code changes or dependencies are uncertain. Adapt worker counts to available CPU. Never trade away isolation, assertions or timing budgets.

Start one heavy check or build at a time per session. On macOS, project commands share [verification slots](docs/development.md#tests) across worktrees: background jobs share the host up to `maxSlots`, and a timing measurement runs alone. A busy command waits in a queue and names the holder. Do not write your own wait loops or chain heavy commands in the background. `bun run status` shows the holders and the queue. Do not bypass the slots or lower the priority of timing measurements. Keep the default `--jobs` and profile. The scripts [cap parallel browsers and Blender](docs/development.md#tests) to the host, and run quieter on battery. Use `--stills` for an intermediate cast review.

Use `bun run quick` during edits and `bun run scan:changed` for local Gitleaks checks. Do not start a raw full scan or test suite when feedback defers a file. Review the reason and ask before widening local checks. Run `bun run doctor --plan` and then `bun run doctor` before handoff or push. Check the base and the selected gates. If the plan misses affected behavior, run the missing check and correct the guide. Doctor reuses a gate that already passed on the same inputs. Do not repeat one by hand. Use disposable farms. A screenshot cannot replace an assertion.

| Behavior | Additional checks |
| --- | --- |
| Rendering, scenery, map or UI | [Visual review](docs/checks/visual-check.md) on wide and narrow screens. For the 3D world, also follow the [3D checks](docs/checks/world-3d.md). |
| District data | [Terrain reports and crossings](docs/checks/terrain-authoring.md) and visual review |
| Movement, saves, map dialog or co-op | [Save and room checks](docs/checks/save-and-coop-check.md) and `bun run test:e2e` |
| Avatars, garments, portraits or creatures | [Art trials and review](docs/checks/avatar-creature-art.md) before replacing assets. Inspect motion and the default scene. Scores are not approval. |
| Rendering or loading performance | [Profile the changed path](docs/checks/scene-perf-check.md) in the 3D world. Measure the baseline twice. Report the effect alongside baseline variation. |

The [health checks](docs/development.md#project-health) supplement [CI](docs/development.md#tests) and manual review. Report the scope, failures and unverified work. Compare CPU time, wall time and peak memory when changing test performance.

## Commands

`status`, `doctor`, `build:avatar`, `review:avatar`, `review:cast` and `clean:review` print their options with `--help`. The [shot options](scripts/scene-shot.ts) are at the top of the script.

| Job | Command | Guide |
| --- | --- | --- |
| Orient, match guides to paths | `bun run status`, `bun run status --for <path>` | [Project status](docs/development.md#project-status) |
| Play locally | `bun run dev` | [Run the game](docs/development.md#run-the-game) |
| Affected tests during edits | `bun run quick [--since ref] [--plan] [--fresh]` | [Tests](docs/development.md#tests) |
| Changed files only, one at a time | `bun run scan:changed [--since ref] [--plan] [--fresh]` | [Tests](docs/development.md#tests) |
| Types and all unit tests | `bun run check` | [Tests](docs/development.md#tests) |
| Browser flows | `bun run test:e2e [file filter]` | [Tests](docs/development.md#tests) |
| Checks for what you changed | `bun run doctor [--since ref] [--plan] [--fresh]` | [Project health](docs/development.md#project-health) |
| Scene and HUD screenshots | `bun run shot --out <dir> "<district>"` | [Visual review](docs/checks/visual-check.md) |
| Check a deployed server | `bun run verify:live <url>` | [Verify before sharing](docs/hosting.md#verify-before-sharing) |
| Static field guide | `bun run site check` | [Site checks](docs/checks/site.md) |
| District terrain | `bun run terrain` | [Terrain authoring](docs/checks/terrain-authoring.md) |
| One avatar look | `bun run review:avatar <character> [--set field=index]` | [Review a character look](docs/avatar-pipeline.md#review-a-character-look) |
| Cast gallery | `bun run review:cast [character] [--changed] [--jobs N] [--stills]` | [Cast gallery](docs/avatar-pipeline.md#cast-gallery) |
| Generate or verify meshes | `bun run build:avatar [--trial \| --check] [--changed \| --only <look>]` | [Art trials and review](docs/checks/avatar-creature-art.md) |
| Tell a changed mesh from platform drift | `bun run compare:avatar <look>` | [Reproducing today's meshes](docs/project/design/modular-characters.md#reproducing-todays-meshes) |
| Draw looks as today and from parts | `bun run compare:parts [look \| pattern]` | [Assembled looks](docs/project/design/modular-characters.md#assembled-looks-against-todays) |
| Chooser portraits | `bun run bake:portraits [--check]` | [Art trials and review](docs/checks/avatar-creature-art.md) |
| Load and walk performance | `bun run bench:first-play` | [Scene profiling](docs/checks/scene-perf-check.md) |
| Prune old review output | `bun run clean:review [--dry]` | [Stage parallel work](docs/development.md#stage-parallel-work) |

## Where changes belong

- [Domain](src/domain): pure TypeScript rules, constants, data and transitions. Test new mechanics here before wiring UI or server behavior. No DOM, browser globals, SQLite, Canvas or WebGL.
- [Room](src/game): Shallot ECS, actions, validation, replication, snapshots and persistence through an injected store. Runs on Bun and in the browser. Import only Shallot and domain code. No DOM, Bun, Node or SQLite APIs. Follow [room architecture](docs/room-architecture.md).
- [Server](src/server): Bun HTTP/WebSocket host, SQLite, cloud saves and optional dialogue adapter. No DOM or browser globals.
- [Client](src/client): browser composition, networking, controls, storage, rendering and audio. Import domain and room code, never the server or SQLite. Follow [world architecture](docs/world-architecture.md) for neighbor masks, roads, nonblocking chunk baking and world-space depth.
- [Scripts](scripts): developer commands, offline asset generation and benchmarks. Keep asset generation out of the game. [Bun tests](src/tests) cover rules and integration; [Playwright](e2e) covers browser flows.
- [Project notes](docs/project/README.md): current focus, direction, design and release readiness. Follow the [documentation rules](CONTRIBUTING.md#write-documentation). Everything in `docs/` ships with the public repository.

## Invariants

- Append to `Zone`, `regionLandmarks`, `FORAGE_SPOTS`, saved wardrobe choices and serialized fields. Never reuse an index. Read gated access from existing progress through `valleyAccess`, not a new save field.
- Author terrain as rows in [regions](src/domain/regions), never coordinate predicates. Keep border levels equal. Put visible high ground north or west of low ground. Read trees, features and walkability only after the registry is complete.
- The [cast table](src/client/render/avatar/avatar-cast.ts) owns fitted looks. Characters draw only fitted looks. The dressing room offers a choice only when `offeredLook` finds a fitted look for the edited draft. `fittedWardrobe` migrates a loaded wardrobe without one to the signature look. Preserve [the original sheets](art/characters/archive/illustrated/README.md) as reference. Never infer the active recipe from visible pieces.
- Follow the [3D world direction](docs/project/direction.md#3d-world). The 3D world is the only world view. A browser without hardware WebGPU gets the unsupported-browser screen, not a second renderer.

## Code and handoff

- Use strict TypeScript with verbatim module syntax. Prefer narrow types and readonly data tables. No `any` or suppressed errors without a documented reason. Prefer early returns. Keep functions small and modules focused. Aim below 300 lines. Split mixed responsibilities before the [source limit](src/tests/repo-rules.test.ts).
- Use tables and shared loops for variants. Reuse typed storage and JSON helpers, mesh math, projection, sprite caches and [drawingCanvas](src/client/render/canvas.ts). Accept a root when mounting views. No top-level DOM queries or inline `style.cssText`. Use [shared UI](src/client/ui) and [CSS](src/client/styles).
- Finish callers, tests, cleanup and docs together. Preserve unrelated comments. Document new public APIs and explain non-obvious invariants. Remove obsolete code, unused exports and debug logs.
- Name the constant or command instead of copying a derived value. Write docs by the [documentation rules](CONTRIBUTING.md#write-documentation). Keep active work in GitHub issues, not in this guide. Close an issue when its work ships.
- Before a handoff, check `git diff --check` and rerun `bun run status`. Report what changed, proof, unverified work, parallel edits and the next action. Use explicit paths for staging and commits. Follow [contribution rules](CONTRIBUTING.md#make-a-change). Push your branch, open a pull request and merge it yourself once its checks pass and it has no conflict. Leave the pull requests of other sessions to them. Never publish or deploy without approval.
