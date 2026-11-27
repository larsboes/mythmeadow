# Development

## Run the game

Follow the [quick start](../README.md#quick-start). `bun run dev` starts Vite on <http://127.0.0.1:3010> with a room server on port 3012. Browser edits reload the page; Bun watches the server and its imports. Use **Continue** after a room server restart, and copy a new invite for the new room.

To serve the production browser bundle without Vite's dev UI, run `bun run dev:prod --port 3011` and open the URL printed by Bun. Both commands use `fablefurrow.sqlite` in the repository when run from there. Stop the dev instance before opening the same homestead on the production server. For an isolated preview, start `bun /absolute/path/to/fablefurrow/src/server/server.ts --port 3011` from an empty working directory.

For deployment behind an HTTPS proxy, bind the Bun server to an address reachable by the proxy with `--host`, forward same-origin WebSocket upgrades, and keep the working directory on a persistent volume. The localhost invite URL is not a public demo.

## Tests

`bun run check` runs TypeScript and the fast Bun suite, including server rules and save compatibility. `bun run test:e2e` uses Playwright's headless Chromium to check **Continue** across a Bun restart and shared harvests across two browser profiles.

Install the matching headless shell with `bun x --bun --no-install playwright install --only-shell chromium`. On Linux, add `--with-deps` if the host lacks browser libraries. The tests use fresh profiles, ephemeral ports, and a temporary SQLite directory per test; authored dialogue stays local. Failed Playwright runs keep local traces under `test-results/`. The [GitHub workflow](../.github/workflows/check.yml) runs Bun and browser checks in separate jobs.

## Optional generated dialogue

The chapter uses authored dialogue by default. Set `FABLEFURROW_GEMINI_API_KEY` and `FABLEFURROW_GEMINI_MODEL` in the server environment and restart Bun to enable short shared Iona asides at dawn, evolution, and the chapter ending. Choose a [Gemini model](https://ai.google.dev/gemini-api/docs/models) with structured-output support. The room sends the current scene and journal facts; game rules still determine outcomes. The authored line shows immediately and remains if the optional request fails or arrives late.

## Rendering and assets

The game uses [Shallot](https://github.com/dylanebert/shallot) for simulation and multiplayer, pinned to commit `24f52e6f` in the [engine fork](https://github.com/larsboes/shallot). Canvas 2D is the default; opt-in **GPU terrain** and **GPU sprites** use WebGL 2 and fall back to Canvas after context loss. Storybook caches terrain and sprites and rests when idle in clear weather. See the [Storybook overhaul](storybook-overhaul.md) and [valley foundations](valley-foundations.md) for the rendering decisions.

The dressing room uses WebGL 2 with a Canvas fallback. In-game characters use cached projections of the same models. Regenerate the [avatar GLBs](../art/characters) with `bun scripts/export-avatars.ts` or the [creature GLBs](../art/creatures) with `bun scripts/export-creatures.ts`.

Try `?fireflies=webgpu` or `?fireflies=canvas` to compare the optional night-firefly renderers in Storybook. WebGPU requires hardware support and falls back to Canvas. The effect is hidden in Retro and with reduced motion.

## Screenshots and terrain reports

`bun run shot "Frostpeak Pass"` starts a disposable room in headless Chromium, walks to each named district, and writes PNGs under `test-results/`. Add `--keys`, `--zoom`, `--map`, `--main-terrain` to check the worker fallback, or `--perf` for timings; the options are listed at the top of [scene-shot.ts](../scripts/scene-shot.ts). `bun run terrain` summarizes every district's levels, waterfalls, and border crossings; `bun run terrain <district>` prints its grid with pins and lists authoring problems. Agents use the same tools through the `visual-check` and `terrain-authoring` skills in `.claude/skills/`.

## Check terrain warming and memory

Static ground uses the same painter in the worker and on the main thread. Only the active district can force a synchronous bake; visible neighbors and the approaching route warm ahead of movement. Completed Canvas terrain targets 48 MiB of nominal RGBA, protecting visible and upcoming districts from eviction. There is at most one queued transferred bitmap and one main-thread partial canvas. This budget does not cover sprites, in-flight worker surfaces, WebGL textures, or browser process memory.

Reproduce the longer check, including two returns to the farm:

```sh
bun run shot --perf --settle 600 --out /tmp/fablefurrow-efficiency --dewfin \
  Willowbank "Clover Hollow" "Saltmarrow Coast" Shellbank "Home Farm" \
  "Highland Pines" "Frostpeak Pass" "Home Farm"
```

In headless Chromium, the shorter Home Farm → Willowbank → Clover Hollow → Saltmarrow → Shellbank route went from nine on-demand bakes to one at startup. On the longer route above, completed terrain retained 46.4 MiB instead of 63.8 MiB without adding a crossing bake. The measured peak of completed canvases plus transferred and partial rasters was 52.2 MiB. Verify Safari process memory and frame intervals separately before claiming a mobile improvement.

The `save-progress` mark is separate from `hud-update`. On the Home Farm → Mistwood walk it was at or below 0.1 ms p95 in the walking districts. Keep the existing save deduplication unless a hardware trace shows it becoming a bottleneck.

## Benchmark the valley

Start a disposable Chromium with remote debugging enabled. Set `CHROME_DEBUG_URL` to its local debugging endpoint and `FABLEFURROW_URL` to the game, then run `bun scripts/benchmark-valley.ts`. It walks four seats to Willowbank in a temporary room and measures frame intervals in Storybook and Retro.

| Option | Workload |
| --- | --- |
| `FABLEFURROW_BENCH_GPU=1` | Include GPU terrain and sprites. |
| `FABLEFURROW_BENCH_UPLOADS=1` | Count texture uploads and submitted bytes by dimensions. |
| `FABLEFURROW_BENCH_SPRITES=main` | Exercise the main-thread sprite fallback. |
| `FABLEFURROW_BENCH_TRACE=1` | Trace a single-client walk from Home Farm to Lantern Reach. |

For a manual Chrome recording, add `?perf=1` and look for the `fablefurrow:` timing marks. Add `prediction=0` to compare confirmed movement with the default local prediction. First draw is not physical presentation; narrow viewports and CPU slowdown approximate device constraints, not real-device behavior. Keep raw captures outside Git and record the result and limits in the relevant milestone note.
