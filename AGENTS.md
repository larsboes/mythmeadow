# Mythmeadow contributor guide

## Start with the checkout

1. Run `bun run status` before editing. Check the branch, recent commits, local changes and [current priorities](TODO.md#now). Local refs are not proof that a push or merge happened. Do not assume a branch, a running server or the state in an old handoff.
2. Identify the files you own. For planned work, run `bun run status --for src/domain/regions/home-farm.ts` with your own paths. Read **all** matching skills. The hints come from [skill metadata](docs/development.md#project-status), not from a fixed task list. Check the behavior too. A UI change that alters saved values also needs save checks.
3. Reproduce the problem or define an observable acceptance check. Trace the existing owner through its callers before adding code. For parallel work, [divide ownership](docs/development.md#stage-parallel-work) including generated outputs. Do not reset, stash, overwrite or stage another session’s edits.
4. Use the Bun version in [package.json](package.json) and the [test setup](docs/development.md#tests). Use `bun run` to discover scripts. Use `bun run status --json` for exact wardrobe routes and matched files. Neither command runs checks.

## Verification

Run `bun run check` after every code slice. Keep strict types and all tests enabled. Never weaken a check, loosen a budget or substitute a screenshot for an assertion. Add the checks below for every behavior you touched.

| Change | Evidence to collect |
| --- | --- |
| Rendering, scenery, map or UI | [Visual check](.claude/skills/visual-check/SKILL.md). Run `bun run shot "<district>"` for scene changes. Inspect the PNGs and changed UI on wide and narrow screens. |
| District data | [Terrain authoring](.claude/skills/terrain-authoring/SKILL.md). Run `bun run terrain`, the affected district reports and the visual check. |
| Movement, saves, map dialog or co-op | [Save and room checks](.claude/skills/save-and-coop-check/SKILL.md) and `bun run test:e2e`. Use disposable farms, never a player’s save. |
| Avatars, garments, portraits or creatures | [Art checks](.claude/skills/avatar-creature-art/SKILL.md). [Trial the generator](docs/development.md#trial-a-fitted-look) before replacing runtime assets. Treat [fit scores](docs/development.md#compare-candidate-fits) as suggestions, never acceptance. Compare the actual selected look against its original and inspect movement. Check the default scene separately from the Canvas trace. |
| Rendering or loading performance | [Profile the changed path](.claude/skills/scene-perf-check/SKILL.md). Measure the baseline twice on the same route. Show that the code ran. Report the effect alongside the baseline variation. |

Use `bun run doctor --plan` to see which checks the [health command](docs/development.md#project-health) covers. Run `bun run doctor` before a push: it adds the focused Chromium tests and the first-play budget, which [CI](.github/workflows/check.yml) does not run. It does not replace manual review or the other checks above. If a check fails, keep the failure visible. Identify the failing path and distinguish confirmed causes from guesses.

## Where changes belong

- [Domain](src/domain): pure TypeScript rules, constants, data and transitions. Test new mechanics here before wiring UI or server behavior. No DOM, browser globals, SQLite, Canvas or WebGL.
- [Room](src/game): Shallot ECS, actions, validation, replication, snapshots and persistence through an injected store. Runs on Bun and in the browser. Import only Shallot and domain code. No DOM, Bun, Node or SQLite APIs. Follow [room architecture](docs/room-architecture.md).
- [Server](src/server): Bun HTTP/WebSocket host, SQLite, cloud saves and optional dialogue adapter. No DOM or browser globals.
- [Client](src/client): browser composition, networking, controls, storage, rendering and audio. Import domain and room code, never the server or SQLite. Follow [world architecture](docs/world-architecture.md) for neighbor masks, roads, nonblocking chunk baking and world-space depth.
- [Scripts](scripts): developer commands, offline asset generation and benchmarks. Keep asset generation out of the game. [Bun tests](src/tests) cover rules and integration; [Playwright](e2e) covers browser flows.
- [Fablefurrow-Vault](Fablefurrow-Vault/Home.md): the project's own Obsidian vault. It holds the dated record and ships with the public repository, so keep personal data out of it; design, playtest and owner decisions stay in [docs/project](docs/project/README.md) because contributors read them there. Do not copy the same text into both places.

## Invariants

- Append to `Zone`, `regionLandmarks`, `FORAGE_SPOTS`, saved wardrobe choices and serialized fields. Never reuse an index. Read gated access from existing progress through `valleyAccess`, not a new save field.
- Author terrain as rows in [regions](src/domain/regions), never coordinate predicates. Keep border levels equal. Put visible high ground north or west of low ground. Read trees, features and walkability only after the registry is complete.
- The [cast table](src/client/render/avatar/avatar-cast.ts) owns fitted looks. Keep illustrated fallbacks for unsupported combinations and preserve [the original sheets](art/characters/archive/illustrated/README.md). Never infer the active recipe from visible pieces.
- Build new art and polish for Storybook. [Retro 2D](README.md#views) stays playable with working movement and menus. Use plain fallbacks where needed. Do not add Retro-specific art or tests.

## Code and handoff

- Use strict TypeScript with verbatim module syntax. Prefer narrow types and readonly data tables. No `any` or suppressed errors without a documented reason. Prefer early returns. Keep functions small and modules focused. Aim below 300 lines. Split mixed responsibilities before the [source limit](src/tests/repo-rules.test.ts).
- Use tables and shared loops for variants. Reuse typed storage and JSON helpers, mesh math, projection, sprite caches and [drawingCanvas](src/client/render/canvas.ts). Accept a root when mounting views. No top-level DOM queries or inline `style.cssText`. Use [shared UI](src/client/ui) and [CSS](src/client/styles).
- Finish callers, tests, cleanup and docs together. Preserve unrelated comments. Document new public APIs and explain non-obvious invariants. Remove obsolete code, unused exports and debug logs.
- Name the constant or command instead of copying a derived value. Date measurements and record the command. Keep active work in [the roadmap](TODO.md#how-work-is-tracked), not in this guide. Follow its issue limits and remove shipped items.
- Before a handoff, check `git diff --check` and rerun `bun run status`. Report what changed, proof, unverified work, parallel edits and the next action. Use explicit paths for staging and commits. Follow [contribution rules](CONTRIBUTING.md#make-a-change). Never push, merge, publish or deploy without approval.
