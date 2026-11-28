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

## Save boundaries

The server restores a checkpoint only from the owner's revision-guarded SQLite record. It validates reachability after restoring world progress and falls back to Home Farm for missing or inadmissible checkpoints. Guests and temporary **Fresh chapter** rooms do not write the owner's durable checkpoint. Personal encounter notes and world-event perks belong to the individual profile; the room shares the chapter and homestead. Append optional save fields so old readers' positions and bit indices do not move.

## Optional generated dialogue

The chapter uses authored dialogue by default. Set `FABLEFURROW_GEMINI_API_KEY` and `FABLEFURROW_GEMINI_MODEL` in the server environment and restart Bun to enable short shared Iona asides at dawn, evolution, and the chapter ending. Choose a [Gemini model](https://ai.google.dev/gemini-api/docs/models) with structured-output support. The room sends the current scene and journal facts; game rules still determine outcomes. The authored line shows immediately and remains if the optional request fails or arrives late.

## Rendering and assets

The game uses [Shallot](https://github.com/dylanebert/shallot) for simulation and multiplayer, pinned to commit `24f52e6f` in the [engine fork](https://github.com/larsboes/shallot). Canvas 2D is the default; opt-in **GPU terrain** and **GPU sprites** use WebGL 2 and fall back to Canvas after context loss. Storybook caches terrain and sprites and rests when idle in clear weather. See [World & terrain architecture](world-architecture.md) for layout, depth, and caching rules.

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

### Diagnose walking lag

With `?perf=1`, compare `fablefurrow:route-plan` (time to find a path), `fablefurrow:send-to-movement` (time to first painted movement), and actual animation-frame intervals. `send-to-movement` includes held steps and click routes; its `predicted` detail distinguishes motion started before a room confirmation. The room still decides the tile, and the route only advances on confirmation. A `movement-preview-correction` mark records why its preview ended: `elsewhere` (the room confirmed another tile), `expired` (no confirmation within `previewWindowMs`, 400 ms), or `reset`. A confirmation further along the preview's own line is recorded as `movement-preview-overtaken` instead, because held input can land two steps between frames. CI ignores `expired` marks, because its shared vCPUs can confirm correct steps after the window.

On a matched headless Chromium Home Farm → Mistwood walk (78 steps), guiding the search toward the destination cut the initial plan from 5.7 to 0.6 ms. Previewing continuous route steps cut p95 send-to-paint from 67 to 21 ms, with no prediction corrections. Animation-frame p95 remained 16.8 ms. Shortcuts and ferries still wait for confirmation. These timings do not replace a physical Safari retest.

### Review district seams and crops

In Storybook, Saltmarrow's exposed water fades into fog without a foam bank along the map edge. Landings draw over both trail ends, and Clover Hollow's single bridge at `(8, 9)` follows the road across the channel. Adjacent districts share a road tint and deep-water color at matching edge tiles; Home Farm's sculpted creek meets these outlets at water level. Mature garden crops and district stone use distinct silhouettes without changing their saved IDs, collision, or authored terrain.

For close-ups, run `bun run shot --keys 'ArrowLeft*11,ArrowDown*3,ArrowLeft' 'Saltmarrow Coast'` and `bun run shot --keys 'ArrowUp*2,ArrowLeft*18' 'Clover Hollow'` separately. The sprint E2E checks confirmed tiles and prediction corrections at the Saltmarrow–Clover Hollow border, on the coast and Highland Pines stairs, and across Clover Hollow's bridge. The garden E2E loads four mature crops and captures their silhouettes. These browser checks are not measurements of physical iPhone frame cadence.

### Check terrain warming and memory

`bun run shot --perf` prints the peak nominal RGBA of finished terrain and p95 times per mark. Add `--worker-terrain` to test the opt-in ground worker. A longer route with two returns to the farm:

```sh
bun run shot --perf --settle 600 --out /tmp/fablefurrow-efficiency --dewfin \
  Willowbank "Clover Hollow" "Saltmarrow Coast" Shellbank "Home Farm" \
  "Highland Pines" "Frostpeak Pass" "Home Farm"
```

These figures come from the former `efficiency/terrain-and-scene` branch (2026-11-27, headless Chromium). Its renderer differs from today's, so treat them as a guide for lowering the budget, not as a result for `main`:

- With a 48 MiB budget that protects visible and upcoming districts, finished terrain on the route above held 46.4 MiB instead of 63.8 MiB, and no crossing added a bake.
- A fixed limit of 8 districts had 11 frame intervals over 34 ms on a six-district tour. A limit of 12 had 1.
- The `save-progress` mark stayed at or below 0.1 ms p95 on the Home Farm → Mistwood walk.

Nominal storage comes from raster dimensions. It is not the memory Safari frees.

### Check the terrain cache on iPhone

Run a disposable server on a trusted network the phone can reach. Open its URL with `?perf=1` in iPhone Safari and choose **Fresh chapter (temporary)** when testing over plain HTTP; persistent farm creation needs a secure context. Attach Safari Web Inspector from the Mac and record Memory and Rendering Frames while walking through several districts and returning to the farm. If Inspector cannot attach, collect the game's performance measures and use iOS Activity Monitor to sample the active Safari WebContent process's physical footprint. Repeat with GPU terrain on if supported, using the same route. `performance.getEntriesByName("fablefurrow:terrain-residency").map(({ detail }) => detail)` gives the retained district count and nominal RGBA bytes, not Safari's process memory.

On an iPhone 14 Pro (iOS 27.2.1), matched runs through six districts and back to Home Farm retained all 12 canvases (79.5 MiB nominal RGBA). Neither run rebaked terrain at a crossing, reloaded, or lost its rendering context. Canvas and GPU both had a 17 ms p95 animation-frame interval; Canvas had 2 intervals over 34 ms, GPU had 16. The active WebContent process peaked at 379 MiB (Canvas) versus 609 MiB (GPU) at roughly one sample per second. Keep Canvas as the default. Process footprint includes more than pixel storage, and this short run does not establish a safe memory budget for older phones or longer sessions.

On the same phone, a Home Farm → Mistwood map walk used 78 route searches before the client began reusing its plan and 1 afterward. Intervals over 34 ms fell from 29 to 1; the remaining spike was the initial 52 ms search, measured before guided search. The follow-up also exercised 16 D-pad and 12 canvas-target crossings with no interval over 34 ms, plus native press-and-hold in both directions across the Home Farm–Willowbank edge.

A six-district Canvas tour with a trial limit of 8 had 11 intervals over 34 ms versus 1 with 12, and still held 24.4 MiB of nominal worker bitmaps on top of its district canvases. Keep the 12-district cache. Releasing an unused worker bitmap and the hidden welcome canvas removed 9.7 MiB of instrumented nominal raster storage on the matched tour, without adding a terrain bake at any crossing. Nominal storage is calculated from raster dimensions; it is not an estimate of bytes freed from Safari’s process.
