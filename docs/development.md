# Development

## Run the game

Follow the [quick start](../README.md#quick-start). `bun run dev` starts Vite on <http://127.0.0.1:3010> with a room server on port 3012. Browser edits reload the page; Bun watches the server and its imports. Use **Continue** after a room server restart, and copy a new invite for the new room.

Add `?solo=1` to host the room in the browser tab instead of on the room server. The game also falls back to this when `/rooms` cannot reserve a room. A solo room runs the same `src/game/` code through Shallot's `local()` and keeps the owner checkpoint in localStorage under `fablefurrow:solo-homestead:<owner>`. It pauses while the tab is hidden, and friends cannot join it.

To serve the production browser bundle without Vite's dev UI, run `bun run start --port 3011` and open the URL printed by Bun. Both commands use `fablefurrow.sqlite` in the repository when run from there. Stop the dev instance before opening the same homestead on the production server. For an isolated preview, set `FABLEFURROW_DB` to a scratch path.

## Deploy to a server

One Bun process serves the browser bundle, the room WebSockets on `/game`, and the cloud-save API. It builds the bundle in memory at startup, so the server needs the repository and its dependencies. Caddy in front terminates HTTPS, which persistent homesteads need. The files are in `deploy/`. They are not yet tested on a real host.

1. On a Linux host, install Bun 1.4.5 and Caddy. Point a domain at the host.
2. Create a `fablefurrow` user. Clone the repository to `/opt/fablefurrow` and run `bun install --frozen-lockfile`.
3. Optional: put `FABLEFURROW_GEMINI_API_KEY` and `FABLEFURROW_GEMINI_MODEL` in `/etc/fablefurrow.env` (mode 600).
4. Install `deploy/fablefurrow.service` in `/etc/systemd/system/` and run `systemctl enable --now fablefurrow`.
5. Copy `deploy/Caddyfile` to `/etc/caddy/Caddyfile`, replace the domain, and reload Caddy.
6. Check `https://<domain>/healthz` for `ok`, then create a homestead and invite a second browser.

To update, pull, run `bun install --frozen-lockfile`, and restart the service. Rooms save every 15 ticks, so a restart loses less than a second of play, but connected players must press **Continue**. Saves live in `FABLEFURROW_DB` (`/var/lib/fablefurrow/fablefurrow.sqlite` in the unit) in WAL mode. Back them up with `sqlite3 <db> ".backup <file>"`, not `cp`. The server has no limit on open rooms, so share the URL only with people you trust.

## Tests

`bun run check` runs TypeScript and the fast Bun suite, including server rules and save compatibility. `bun run test:e2e` uses Playwright's headless Chromium to check **Continue** across a Bun restart, co-op harvests, touch controls, ability gates, and held sprints across district borders, stairs, and bridges.

Install the matching headless shell with `bun x --bun --no-install playwright install --only-shell chromium`. On Linux, add `--with-deps` if the host lacks browser libraries. The tests use fresh profiles, ephemeral ports, and a temporary SQLite directory per test; authored dialogue stays local. Failed Playwright runs keep local traces under `test-results/`. The [GitHub workflow](../.github/workflows/check.yml) runs Bun and browser checks in separate jobs.

## Rooms and saves

See [Room architecture](room-architecture.md) for intents, replication, solo hosting, and save rules.

## Optional generated dialogue

The chapter uses authored dialogue by default. Set `FABLEFURROW_GEMINI_API_KEY` and `FABLEFURROW_GEMINI_MODEL` in the server environment and restart Bun to enable short shared Iona asides at dawn, evolution, and the chapter ending. Choose a [Gemini model](https://ai.google.dev/gemini-api/docs/models) with structured-output support. The room sends the current scene and journal facts; game rules still determine outcomes. The authored line shows immediately and remains if the optional request fails or arrives late.

## Rendering and assets

The game targets iPhone 16 and Android phones at most two years old (owner, 2026-11-28). Measure performance and memory on those devices.

The game uses [Shallot](https://github.com/dylanebert/shallot) for simulation and multiplayer, pinned to commit `24f52e6f` in the [engine fork](https://github.com/larsboes/shallot). Canvas 2D is the default, because GPU mode used more memory on an iPhone 14 Pro (609 versus 379 MiB peak WebContent footprint and 16 versus 2 frame intervals over 34 ms on a six-district tour). Opt-in **GPU terrain** and **GPU sprites** use WebGL 2 and fall back to Canvas after context loss. Storybook caches terrain and sprites and rests when idle in clear weather. See [World & terrain architecture](world-architecture.md) for layout, depth, and caching rules.

Avatar facings follow projected tile travel; the walk and run cycles advance by rendered distance. Under load, lower effects and backing resolution rather than throttling active movement. Evaluate foot contact and input feel at normal zoom on a physical display.

The dressing room uses WebGL 2 with a Canvas fallback. In-game characters use cached projections of the same models. Regenerate the [avatar GLBs](../art/characters) with `bun scripts/export-avatars.ts` or the [creature GLBs](../art/creatures) with `bun scripts/export-creatures.ts`. To rebuild an illustrated mesh and its projection texture from a turnaround sheet, run `uv run scripts/reconstruct-avatars.py <character>`.

Illustrated meshes in `art/characters/meshes/` stay base64 strings in JS modules. Raw binary files would save only 2% over gzip (8.08 versus 8.25 MiB for all 18, measured 2026-11-28), because the quantized vertex data barely compresses. The server sends Brotli at quality 5 when the browser accepts it, and gzip otherwise (`src/server/compression.ts`). Over the whole bundle that is 8.75 MiB instead of 9.54 MiB.

Try `?fireflies=webgpu` or `?fireflies=canvas` to compare the optional night-firefly renderers in Storybook. WebGPU requires hardware support and falls back to Canvas. The effect is hidden in Retro and with reduced motion.

## Screenshots and terrain reports

`bun run shot "Frostpeak Pass"` starts a disposable room in headless Chromium, waits for each named district's server-confirmed arrival tile, and writes PNGs under `test-results/`. Add `--keys`, `--zoom`, `--map`, `--map-district`, or `--perf`; the options are listed at the top of [scene-shot.ts](../scripts/scene-shot.ts). `bun run terrain` summarizes every district's levels, waterfalls, and border crossings; `bun run terrain <district>` prints its grid with pins and lists authoring problems. Agents use the same tools through the skills in `.claude/skills/`; `.agents/skills/` links to the same folder for Codex.

## Benchmark the valley

Start a disposable Chromium with remote debugging enabled. Set `CHROME_DEBUG_URL` to its local debugging endpoint and `FABLEFURROW_URL` to the game, then run `bun scripts/benchmark-valley.ts`. It walks four seats to Willowbank in a temporary room and measures frame intervals in Storybook and Retro.

| Option | Workload |
| --- | --- |
| `FABLEFURROW_BENCH_GPU=1` | Include GPU terrain and sprites. |
| `FABLEFURROW_BENCH_UPLOADS=1` | Count texture uploads and submitted bytes by dimensions. |
| `FABLEFURROW_BENCH_SPRITES=main` | Exercise the main-thread sprite fallback. |
| `FABLEFURROW_BENCH_TRACE=1` | Trace a single-client walk from Home Farm to Lantern Reach. |

For a manual Chrome recording, add `?perf=1` and look for the `fablefurrow:` timing marks. Add `prediction=0` to compare confirmed movement with the default local prediction. First draw is not physical presentation; narrow viewports and CPU slowdown approximate device constraints, not real-device behavior. Keep raw captures outside Git and record the result and limits with the change being measured.

### Storybook frame profile

Measured on 2026-11-28 in headless Chromium at 1280×800, using temporary `performance.measure` instrumentation behind `?perf=1`. The `bun scripts/profile-storybook.ts` diagnostic in the instrumented baseline drove the map's Home Farm → Lantern Reach route, sampling painted frames after initial warmup until confirmed arrival (512 and 511 frames, both runs sampled Home Farm and Willowbank). Draw calls come from a separate 512-frame run that counted image, fill, stroke, text and clear operations on the scene canvas.

| Storybook work | Run 1 p50 / p95 (ms) | Run 2 p50 / p95 (ms) | Draw calls p50 / p95 | `drawImage` p50 / p95 |
| --- | ---: | ---: | ---: | ---: |
| District compositing (`paintVisibleTerrain`) | 0.0 / 5.7 | 0.1 / 5.8 | 5 / 6 | 5 / 6 |
| Sprite/layer painting (merged drawables) | 0.2 / 5.8 | 0.2 / 5.7 | 312 / 378 | 244 / 275 |
| Lighting mark emission and painting | 0.0 / 5.7 | 0.0 / 5.6 | 7 / 10 | 0 / 0 |
| Rest (including layer selection/merge, backdrop and atmosphere) | 0.1 / 0.3 | 0.1 / 0.3 | 13 / 51 | 1 / 1 |
| Whole frame | 4.7 / 6.2 | 4.7 / 6.2 | 337 / 444 | 250 / 281 |

**Decision for [#6](https://github.com/larsboes/fablefurrow/issues/6):** Don't target a paint loop based on its p95 alone. The three paint phases each exceeded 2 ms, but on different frames: in the first run, compositing did so on 238 frames, lighting on 87 and sprites on 65, with no overlap. The p95s do not add up to a frame. The timing is time spent in Canvas calls and surrounding JS, not display time; whether deferred raster work accounts for the moving tail is unverified. The measurement changed no rendering code.

### Diagnose walking lag

With `?perf=1`, compare `fablefurrow:route-plan` (time to find a path), `fablefurrow:send-to-movement` (time to first painted movement), and actual animation-frame intervals. `send-to-movement` includes held steps and click routes; its `predicted` detail distinguishes motion started before a room confirmation. The room still decides the tile, and the route only advances on confirmation. A `movement-preview-correction` mark records why its preview ended: `elsewhere` (the room confirmed another tile), `expired` (no confirmation within `previewWindowMs`), or `reset`. A confirmation further along the preview's own line is recorded as `movement-preview-overtaken` instead, because held input can land two steps between frames. CI ignores `expired` marks, because its shared vCPUs can confirm correct steps after the window.

### Review district seams and crops

In Storybook, Saltmarrow's exposed water fades into fog without a foam bank along the map edge. Landings draw over both trail ends, and Clover Hollow's single bridge at `(8, 9)` follows the road across the channel. Adjacent districts share a road tint and deep-water color at matching edge tiles; Home Farm's sculpted creek meets these outlets at water level. Mature garden crops and district stone use distinct silhouettes without changing their saved IDs, collision, or authored terrain.

For close-ups, run `bun run shot --keys 'ArrowLeft*11,ArrowDown*3,ArrowLeft' 'Saltmarrow Coast'` and `bun run shot --keys 'ArrowUp*2,ArrowLeft*18' 'Clover Hollow'` separately. The sprint E2E checks confirmed tiles and prediction corrections at the Saltmarrow–Clover Hollow border, on the coast and Highland Pines stairs, and across Clover Hollow's bridge. The garden E2E loads four mature crops and captures their silhouettes. These browser checks are not measurements of physical iPhone frame cadence.

### Check terrain warming and memory

`bun run shot` bakes terrain on the main thread by default; add `--worker-terrain` to wait for a worker bake at arrival. `bun scripts/pixel-diff.ts <first.png> <second.png>` reports the difference share and flags thick connected regions; use `--allow-thick` to inspect or report moving actors without a failing exit status. `bun run shot --perf` uses the live scheduler without waiting and reports the worker-backed district count, peak nominal terrain RGBA, and p95 per mark. Add `--worker-terrain` to profile the opt-in worker. A longer route with two returns to the farm:

```sh
bun run shot --perf --settle 600 --out /tmp/fablefurrow-efficiency --dewfin \
  Willowbank "Clover Hollow" "Saltmarrow Coast" Shellbank "Home Farm" \
  "Highland Pines" "Frostpeak Pass" "Home Farm"
```

Nominal storage comes from raster dimensions. It is not the memory Safari frees.

### Check the terrain cache on iPhone

Run a disposable server on a trusted network the phone can reach. Open its URL with `?perf=1` in iPhone Safari and choose **Fresh chapter (temporary)** when testing over plain HTTP; persistent farm creation needs a secure context. Attach Safari Web Inspector from the Mac and record Memory and Rendering Frames while walking through several districts and returning to the farm. If Inspector cannot attach, collect the game's performance measures and use iOS Activity Monitor to sample the active Safari WebContent process's physical footprint. Repeat with GPU terrain on if supported, using the same route. `performance.getEntriesByName("fablefurrow:terrain-residency").map(({ detail }) => detail)` gives the retained district count and nominal RGBA bytes, not Safari's process memory.
