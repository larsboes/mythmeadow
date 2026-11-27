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
   - Keep modules focused on one domain or layer. Avoid adding new unrelated logic to large legacy files (`browser.ts`, `scene.ts`, `farm.ts`, `avatar-models.ts`).
   - Target **< 300 lines** per module. When a file grows past ~350 lines or mixes concerns (e.g., DOM binding + networking + game math), split it by responsibility.
   - Keep functions small, single-purpose, and shallowly nested; prefer early returns over deep `if/else` chains.

2. **Extract Unified Components — Never Duplicate**
   - **UI Primitives**: Do not hand-roll inline `style.cssText` or duplicate modal, row, button, or badge markup across views. Use shared UI helpers and CSS classes in `styles/`.
   - **Canvas / 3D Primitives**: Share `Mesh`, `Vec3`, math, projection, and sprite-caching utilities between avatars, creatures, and world rendering instead of duplicating projection or canvas boilerplate.
   - **Storage & API**: Use shared typed wrappers for `localStorage` and `fetch` JSON error handling rather than repeating `try/catch` storage blocks.
   - **Data-Driven Variants**: Handle variants (districts, crops, species, wardrobe slots, NPCs, recipes) via tables/mappings and shared loops rather than `if/elif` chains or copy-pasted handlers.

3. **Strict Layer Boundaries**
   - **`domain/` (or pure game logic)**: Pure TypeScript rules, types, constants, and state transitions (`story`, `progression`, `characters`, `map`, `valley-map`, `valley-events`, `ferry-quest`). **No DOM, no `window`/`document`, no `bun:sqlite`, no WebGL/Canvas.** Must be 100% unit-testable in Bun.
   - **`server/` (ECS room & persistence)**: Shallot ECS schema/actions, SQLite storage, cloud-save API, optional Gemini adapter. **No DOM or browser globals.**
   - **`client/` (Browser app, UI, rendering, audio)**: DOM views, unified UI components, Canvas/WebGL2 renderers, WebSocket client, `localStorage`. Imports pure types/constants from `domain/`, never server/SQLite code.
   - **`scripts/`**: CLI asset exporters (`export-avatars.ts`, `export-creatures.ts`) and benchmarks.

4. **Types, Naming & Documentation**
   - Prefer explicit, narrow types and `readonly` / `as const` data tables. Never use `any` or suppress type errors without a documented reason.
   - Preserve existing comments and docstrings unrelated to your change. Add concise docstrings to new public functions/types and comment the *why* for non-obvious invariants (e.g., coordinate spaces, ECS bitmasks, revision checks).
   - Never leave dead code, unused exports, or `console.log` debug statements behind.

---

## 3. Project Structure

The codebase is organized by layer under `src/`. Keep new modules in their matching layer:

```text
fablefurrow/
├── AGENTS.md
├── TODO.md                       # Roadmap: Now / Next / Later and the tracking rules
├── index.html                    # Lean shell HTML; styles & templates in src/client/
├── package.json
├── tsconfig.json
├── art/                          # Binary assets (GLBs, concept art, portraits, textures)
├── .claude/skills/               # Agent skills: visual-check, terrain-authoring
├── .github/                      # CI workflow and the Feature issue template
├── docs/                         # Design, overhaul & benchmark reference notes
├── e2e/                          # Playwright browser tests and the disposable room server
├── scripts/                      # Asset export, benchmark, scene-shot, and terrain-report CLIs
└── src/
    ├── domain/                   # Pure, runtime-agnostic game rules & data
    │   ├── characters.ts         # Wardrobe schema, encoding, presets, shops
    │   ├── cloud-save.ts         # Profile save schema & validation
    │   ├── easter-eggs.ts        # Konami sequence, secret phrases, title whispers
    │   ├── ferry-quest.ts        # Ferry quest rules & dialogue
    │   ├── homestead-save.ts     # Homestead save schema & validation
    │   ├── iona.ts               # Iona memory & line sanitization
    │   ├── map.ts                # Landmarks, items, NPCs; re-exports district constants
    │   ├── zone.ts               # District ids (replicated zone values)
    │   ├── terrain/              # Ground kinds & gates, grid parser, climbing rule, terrain analysis, defineRegion
    │   ├── regions/              # One authored terrain grid per district, plus the registry
    │   ├── progression.ts        # Creature species, combat, XP, catch odds
    │   ├── story.ts              # Chapter stages, choices, journal
    │   ├── valley-events.ts      # Time, weather, market state
    │   └── valley-map.ts         # Seams, story routes, routing & world coordinates
    ├── server/                   # Bun server, Shallot ECS room & persistence
    │   ├── server.ts             # HTTP/WS server & asset serving
    │   ├── watch.ts              # Dev Vite + Bun watch runner
    │   ├── cloud-api.ts          # /api/cloud-save SQLite endpoint
    │   ├── gemini.ts             # Gemini Iona dialogue adapter
    │   └── room/                 # ECS room modules
    │       ├── schema.ts         # ECS components & action IDs
    │       ├── validation.ts     # Client operation intent validation
    │       ├── world-handlers.ts # Movement, farming, town & bond handlers
    │       ├── handlers.ts       # Operation dispatch & training loop
    │       ├── snapshot.ts       # Client snapshot builder
    │       ├── homestead.ts      # Homestead checkpoint persistence & restore
    │       └── farm.ts           # Room assembly & lifecycle
    ├── client/                   # Browser runtime
    │   ├── main.ts               # App bootstrap
    │   ├── audio.ts              # Web Audio ambience & chimes
    │   ├── shortcuts.ts          # Global keyboard shortcuts & easter egg bindings
    │   ├── movement-timing.ts    # Step cadence & interpolation timing
    │   ├── scene-performance.ts  # Adaptive resolution & ?perf=1 marks
    │   ├── net/                  # Shallot client, movement intent & preview
    │   ├── storage/              # Typed localStorage & profile/cloud helpers
    │   ├── render/               # Shared 3D/2D projection & scene renderers
    │   │   ├── mesh.ts           # Shared Vec3, Mesh, normals, procedural primitives
    │   │   ├── avatar/           # Avatar models, rig, gait, sprites, WebGL2 preview
    │   │   ├── creature-*.ts     # Creature models & sprite views
    │   │   ├── ground-palette.ts # Ground colors shared by Retro and the valley map
    │   │   ├── terrain-thumbnail.ts # Valley-map district pictures
    │   │   └── scene/            # Storybook 2.5D, Retro 2D, GPU terrain/atlas, terrain cache,
    │   │                         # terraces, world edge, ground cover, terrain cover, beach
    │   ├── ui/                   # Unified reusable UI components (`dom`, `modal`, `portrait`, `list-row`)
    │   ├── views/                # Feature panels (`intro`, `wardrobe`, `turntable`, `boutique`, `hud`, `story`, `map`, `hub`, `training`, `cloud`, `play-shell`, `view-mode`)
    │   └── styles/               # Extracted CSS (`main.css`, `play.css`)
    └── tests/                    # Bun unit & integration tests (`domain/`, `server/`, `render/`)
```

---

## 4. Rules for Adding & Refactoring Code

- **Track Work in `TODO.md`**: One line per item. Open a GitHub issue (Feature template) only for work that spans several sessions or waits on an owner decision, and keep five or fewer open. Remove the line when the work ships and record it in `docs/`.
- **Incremental, Green-Build Changes**: Run `bun run check` after every slice.
- **No Inline `style.cssText` in TS**: Use CSS classes in `src/client/styles/` and unified `src/client/ui/` builders.
- **No Top-Level DOM Queries**: Views and components must accept a root container `HTMLElement` (or mount into one) rather than querying global `#ids` at module import time.
- **Author Terrain as Data**: Change a district by editing its rows in `src/domain/regions/`, never with coordinate predicates. Keep levels equal on both sides of a border gap, and put higher ground north or west of lower ground when its cliff face should be visible.
- **Append to Bitmask Lists**: `regionLandmarks`, `FORAGE_SPOTS`, and `Zone` are stored in saves by index or bit position. Add entries only at the end; never reorder or remove one.
- **Gates Use Existing Progress**: A gated ground kind reads its ability from state that already exists (story, creatures, market, ferry) through `valleyAccess`. Do not add a save field for a gate.
- **Read Scenery After the Registry**: Region files define terrain only. Trees, features, and walkability grow in `src/domain/regions/index.ts` after every district exists; never read them at import time inside a region file.
- **Stage Only Your Own Files**: Other sessions may edit the tree at the same time. Commit with explicit paths, never `git add -A` over files you did not change.
- **Keep Domain Pure & Tested**: New mechanics (quests, shortcuts/easter-egg state machines, progression) belong in `src/domain/` with unit tests in `src/tests/` before wiring DOM/server bindings.
