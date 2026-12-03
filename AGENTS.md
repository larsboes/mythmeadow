# AGENTS.md — Fablefurrow Engineering & Clean Code Guide

This file defines the architecture, clean-code standards, and verification workflow for **Fablefurrow**. All contributors and coding agents must follow these rules.

---

## 1. Tech Stack & Verification

- **Runtime / Package Manager**: Bun (`>= 1.4.5`), TypeScript (`strict: true`, `verbatimModuleSyntax: true`), Vite, Shallot ECS (`@dylanebert/shallot`), SQLite (`bun:sqlite`).
- **Always verify** before finishing any code change:
  ```sh
  bun run check   # runs `bun run typecheck` (tsc --noEmit) + `bun test`
  ```
- Keep `tsconfig.json` and `package.json` scripts passing with zero skipped tests or relaxed types.
- **Also verify by change type**:
  - Rendering, terrain, scenery, or map UI: `bun run shot "<district>"` and look at the PNGs (skill: `.claude/skills/visual-check`).
  - District terrain: `bun run terrain` and `bun run terrain <district>` (skill: `.claude/skills/terrain-authoring`).
  - Movement, saves, map dialog, or co-op flows: `bun run test:e2e`.

---

## 2. Clean Code Principles

1. **Single Responsibility & Bounded File Size**
   - Keep modules focused on one domain or layer. Avoid adding new unrelated logic to files over the limit below; run `find src -name '*.ts' | xargs wc -l | sort -rn | head` to list them.
   - Target **< 300 lines** per module. When a file grows past ~350 lines or mixes concerns (e.g., DOM binding + networking + game math), split it by responsibility. `src/tests/repo-rules.test.ts` fails a module over 350 lines and a broken repo link in the docs.
   - Keep functions small, single-purpose, and shallowly nested; prefer early returns over deep `if/else` chains.

2. **Extract Unified Components — Never Duplicate**
   - **UI Primitives**: Do not hand-roll inline `style.cssText` or duplicate modal, row, button, or badge markup across views. Use shared UI helpers and CSS classes in `styles/`.
   - **Canvas / 3D Primitives**: Share `Mesh`, `Vec3`, math, projection, and sprite-caching utilities between avatars, creatures, and world rendering instead of duplicating projection or canvas boilerplate. Create main-thread canvases with `drawingCanvas` (`src/client/render/canvas.ts`).
   - **Storage & API**: Use shared typed wrappers for `localStorage` and `fetch` JSON error handling rather than repeating `try/catch` storage blocks.
   - **Data-Driven Variants**: Handle variants (districts, crops, species, wardrobe slots, NPCs, recipes) via tables/mappings and shared loops rather than `if/elif` chains or copy-pasted handlers.

3. **Strict Layer Boundaries**
   - **`domain/` (or pure game logic)**: Pure TypeScript rules, types, constants, and state transitions (`story`, `progression`, `characters`, `map`, `valley-map`, `valley-events`, `ferry-quest`). **No DOM, no `window`/`document`, no `bun:sqlite`, no WebGL/Canvas.** Must be 100% unit-testable in Bun.
   - **`game/` (Shallot room)**: ECS schema and actions, intent validation, handlers, snapshot, homestead persistence through an injected store. Runs on the Bun server and in the browser (client prediction, solo play). **No DOM, no `bun:sqlite`, no Bun or Node APIs.** Imports only Shallot and `domain/`.
   - **`server/` (Bun host)**: Bun HTTP/WS server, SQLite storage, cloud-save API, optional Gemini adapter. **No DOM or browser globals.**
   - **`client/` (Browser app, UI, rendering, audio)**: DOM views, unified UI components, Canvas/WebGL2 renderers, WebSocket client, `localStorage`. Imports from `domain/` and `game/`, never `server/` or SQLite code.
   - **`scripts/`**: CLI asset exporters (`export-avatars.ts`, `export-creatures.ts`) and benchmarks.

4. **Types, Naming & Documentation**
   - Prefer explicit, narrow types and `readonly` / `as const` data tables. Never use `any` or suppress type errors without a documented reason.
   - **Name values, do not restate them.** Docs and comments name the constant (`MOVE_INTERVAL`, `terrainBudget`) or the command that prints a derived value (`bun run terrain` prints the district count and terrain memory), never a copy of the number. A measurement is the exception: keep its figures with the date and the command that produced them.
   - Preserve existing comments and docstrings unrelated to your change. Add concise docstrings to new public functions/types and comment the *why* for non-obvious invariants (e.g., coordinate spaces, ECS bitmasks, revision checks).
   - Never leave dead code, unused exports, or `console.log` debug statements behind.

---

## 3. Project Structure

The codebase is organized by layer under `src/`. Keep new modules in their matching layer:

```text
fablefurrow/
├── AGENTS.md, TODO.md            # This guide; the roadmap and its tracking rules
├── index.html                    # Lean shell HTML; styles & templates in src/client/
├── art/                          # Binary assets (GLBs, concept art, portraits, textures)
├── .claude/skills/               # Agent skills (Codex reads the same set from .agents/skills/)
├── .github/                      # CI workflows, issue and PR templates, CODEOWNERS, Dependabot
├── deploy/                       # systemd unit and Caddyfile for a self-hosted server
├── docs/                         # Playing, development, room and world architecture
│   └── project/                  # Design direction, playtest plan, owner decisions, release clearance
├── e2e/                          # Playwright browser tests and the disposable room server
├── scripts/                      # Asset export, benchmark, scene-shot, and terrain-report CLIs
└── src/
    ├── domain/                   # Pure game rules & data: story, progression, characters, saves, map, events
    │   ├── terrain/              # Ground kinds & gates, grid parser, bitmasks, roads, world chunks, defineRegion
    │   └── regions/              # One authored terrain grid per district, plus the registry
    ├── game/                     # Shallot room: ECS schema, validation, handlers, snapshot, homestead persistence
    ├── server/                   # Bun HTTP/WS server, SQLite, cloud-save API, Gemini adapter, dev watcher
    ├── client/                   # Browser composition (main.ts), farm session lifecycle, play input, audio, movement timing, perf marks
    │   ├── net/                  # Shallot sessions, room admission, movement intent & preview
    │   ├── storage/              # Typed localStorage & profile/cloud helpers
    │   ├── render/               # Shared mesh & projection, creatures, valley-map pictures
    │   │   ├── avatar/           # Avatar models, rig, gait, sprites, bake worker, WebGL2 preview
    │   │   └── scene/            # Storybook 2.5D, Retro 2D (frozen beta), GPU terrain, terrain cache & bake worker
    │   ├── ui/                   # Unified reusable UI components (`dom`, `keyed-list`, `list-row`, `focus`, `status`, `modal`, `disclosure`, `portrait`)
    │   ├── views/                # Startup entry, play shell, and individual feature panels
    │   └── styles/               # Extracted CSS (`main.css`, `play.css`)
    └── tests/                    # Bun unit & integration tests (`domain/`, `game/`, `server/`, `render/`)
```

---

## 4. Rules for Adding & Refactoring Code

- **Finish End-to-End — No Quick Fixes or Half-Migrations**: Research the root cause and existing architecture before designing. When you commit to a plan, ship the full pipeline (data/domain, worker/renderer, UI wiring, and cleanup) instead of leaving "foundation-only" helpers or band-aid workarounds.
- **Verify Behavior, Not Just Types**: Run `bun run check` after every slice, and also run the matching visual/E2E verification (`bun run shot`, `bun run terrain`, `bun run test:e2e`) whenever rendering, terrain, UI, or movement changes.
- **Track Work in `TODO.md`**: One line per item. Open a GitHub issue (Feature template) only for work that spans several sessions or waits on an owner decision, and keep five or fewer open. Remove the line when the work ships and record it in `docs/`.
- **Incremental, Green-Build Changes**: Run `bun run check` after every slice.
- **No Inline `style.cssText` in TS**: Use CSS classes in `src/client/styles/` and unified `src/client/ui/` builders.
- **No Top-Level DOM Queries**: Views and components must accept a root container `HTMLElement` (or mount into one) rather than querying global `#ids` at module import time.
- **Retro 2D Is a Frozen Beta**: See README ("Views"). Keep it working (no crash, movement and menus usable), but build new art, effects, and visual polish for Storybook only. A new feature may skip Retro or draw a plain fallback there; do not add Retro-specific art or tests for it.
- **Author Terrain as Data**: Change a district by editing its rows in `src/domain/regions/`, never with coordinate predicates. Keep levels equal on both sides of a border gap, and put higher ground north or west of lower ground when its cliff face should be visible.
- **Append to Bitmask Lists**: `regionLandmarks`, `FORAGE_SPOTS`, and `Zone` are stored in saves by index or bit position. Add entries only at the end; never reorder or remove one.
- **Gates Use Existing Progress**: A gated ground kind reads its ability from state that already exists (story, creatures, market, ferry) through `valleyAccess`. Do not add a save field for a gate.
- **Read Scenery After the Registry**: Region files define terrain only. Trees, features, and walkability grow in `src/domain/regions/index.ts` after every district exists; never read them at import time inside a region file.
- **Follow World & Terrain Architecture**: Keep terrain/chunk/road rendering aligned with [docs/world-architecture.md](docs/world-architecture.md) (bitmask neighbor autotiling, non-blocking chunk baking, world-space depth order). Keep room, replication, and save changes aligned with [docs/room-architecture.md](docs/room-architecture.md).
- **Stage Only Your Own Files**: Other sessions may edit the tree at the same time. Commit with explicit paths, never `git add -A` over files you did not change.
- **Keep Domain Pure & Tested**: New mechanics (quests, shortcuts/easter-egg state machines, progression) belong in `src/domain/` with unit tests in `src/tests/` before wiring DOM/server bindings.
