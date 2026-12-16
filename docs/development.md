# Development

## Run the game

Follow the [quick start](../README.md#quick-start). `bun run dev` starts Vite on <http://127.0.0.1:3010> with a room server on port 3012. Vite uses native file events and ignores generated review galleries, test reports and builds. Browser source edits still reload the page. Bun watches the server and its imports. To run a second worktree, set both `PORT` and `MYTHMEADOW_DEV_ROOM_PORT` to unused, distinct ports. Use **Continue** after a room server restart, and copy a new invite for the new room.

Add `?solo=1` to host the room in the browser tab instead of on the room server. The game also falls back to this when `/rooms` cannot reserve a room. A solo room runs the same `src/game/` code through Shallot's `local()` and keeps the owner checkpoint in localStorage under `mythmeadow:solo-homestead:<owner>`. It pauses while the tab is hidden. **Menu → Go online** opens an owned solo homestead on the room server; see [opening to friends](room-architecture.md#opening-to-friends).

To serve the production browser bundle without Vite's dev UI, run `bun run start --port 3011` and open the URL printed by Bun. Both commands use `mythmeadow.sqlite` in the repository when run from there. Stop the dev instance before opening the same homestead on the production server. For an isolated preview, set `MYTHMEADOW_DB` to a scratch path.

### Run a standalone bundle

`bun run bundle` writes `dist/mythmeadow` for the build machine’s OS and architecture. `--target` cross-compiles, for example `bun run bundle --target bun-windows-x64 dist/mythmeadow-windows`; Windows outputs get `.exe`. The executable contains Bun, the room server, and the same production browser and worker files as `bun run start`. Start it from the directory where you want saves written, or set `MYTHMEADOW_DB` to an absolute database path. The default is loopback on port 3010; `--port` and `--lan` work as with the source server. Stop the old host first and keep the same origin and database to continue the existing farm. Running the executable does not need a repository checkout, Bun installation, Vite watcher, or `.env` file. Treat it as a local build; use the [release process](releases.md) for anything shared off this machine.

To verify that exact executable with the disposable server harness, run `MYTHMEADOW_TEST_EXECUTABLE="$PWD/dist/mythmeadow" bun run test:e2e`. The harness uses a temporary database and never runs the executable against your play save.

### Play on your local network

1. On a trusted Wi-Fi or Ethernet network, stop `bun run dev` and run `bun run lan`. This opens the game server on all IPv4 interfaces and prints both a local URL for you and a LAN URL for friends.
2. Open the local URL and choose **Create farm** or **Continue**. Keep using the same local URL and port to keep your browser save. **Menu → Copy invite** now uses the LAN address, even when you play through `127.0.0.1`.
3. Friends can open the invite link and choose **Join farm**, or open the printed LAN URL and use **Join by code**. Plain HTTP works for guests; host via the local URL for persistent saves. Don’t send save keys over LAN HTTP.

If the wrong network adapter is selected, run `bun run lan --lan-address <your LAN IPv4 address>`. If friends can’t load the LAN URL, check the host firewall and make sure the network allows devices to talk to each other (guest Wi-Fi often doesn’t). No router port forwarding is needed.

## Deploy to a server

See the [hosting guide](hosting.md) for Docker Compose, the Linux installer, HTTPS, and backups. Use [a tagged release](releases.md) rather than the development branch for a friends server.

## Project status

Start with `bun run status` after switching branches or picking up another session’s work. It reads local Git refs, the worktree, the game registries and the open issues through `gh`, with issues labeled `now` first. It does not fetch, start a server, check CI or run tests. Use `bun run` to list the commands. [Run the checks](#tests) before handing off.

The table reports the mesh selected for each [outfit card](../src/client/views/lookbook.ts) on a fresh draft. **Other Studio looks** lists fitted looks not selected by those cards. An illustrated result is a supported fallback, not a missing file. A haircut or accessory can change the result. For a particular saved combination, [capture the actual look](#review-a-character-look).

```sh
bun run status
bun run status --for src/domain/map.ts src/client/render/scene/storybook.ts
bun run status --json          # collection mesh IDs and paths matched by each check
VITE_AVATAR_STUDY=off bun run status  # compare the illustrated selection
```

Keep priorities in the roadmap and configuration in the code. Do not copy the command’s counts into a separate progress table. [Repository checks](../src/tests/repo-rules.test.ts) catch stale command names and broken links. [Selection checks](../src/tests/status.test.ts) exercise each Studio preset against its registered mesh.

[Status](../scripts/status.ts) matches staged, unstaged and untracked files against the [verification guides](checks). It checks both paths of a rename. Pass repository-relative filenames to `--for` to check a different set of paths. The `checks` array in `--json` lists each guide and its matching files. The command does not run the checks.

Each Markdown file in `docs/checks/` owns its space-separated [Bun glob patterns](https://bun.sh/docs/api/glob) in a YAML `paths` header. Use `**` for subtrees. Link new guides from the [verification table](../AGENTS.md#verification) and test [overlapping matches](../src/tests/status.test.ts). Check the behavior even if no path matches.

## Project health

Run `bun run doctor --plan` to list the checks or `bun run doctor` to execute them. The [plan](../scripts/doctor.ts) checks the default build, not an avatar override or a prebuilt executable. It runs the code checks, compares the portrait and wardrobe sheets with a fresh Chromium bake and exercises the editor, accessibility and first-play budget. Install [headless Chromium](#tests) first.

`bun run doctor --full --plan` previews the extended checks. `bun run doctor --full` needs uv, Blender and a working LAN interface. It runs the offline scoring tests, checks generated assets byte for byte and runs the complete browser suite. Both modes keep failures visible, continue with the other checks and exit nonzero if any command fails. Neither mode repairs files. Wait for parallel asset writers to finish before checking freshness. Inspect the [cast gallery](#cast-gallery), default renderer and physical devices separately.

## Stage parallel work

Keep one parent session responsible for the roadmap, review, and integration. Use visible workers: give each implementation a worktree, a base commit,
a scoped brief with a pass condition, and no overlapping file ownership. Use read-only reviews
for planning branches. Worktree isolation is not permission isolation: workers do not need live
saves, production credentials, or personal integrations. Pause for an owner decision instead of
granting access or approving an unattended retry.

Measure performance in one pane at a time on product defaults. Repeat the baseline, show the
path ran, and report the effect against run-to-run variation. Review the diff and re-run a key
check in the parent before integrating; run the full checks on the integrated result and wait for
CI before stacking another merge. Do not merge, push, publish, or deploy on a worker’s behalf
without approval.

Keep scope and acceptance criteria in the roadmap or owning document, and record the worker
name, branch, next action, and unresolved decisions at handoff. Use Pi’s normal saved sessions
to resume work; keep the session open for manual steering and unanswered prompts.

## Update dependencies

Use Bun’s own commands rather than a project updater. Run `bun outdated` for a report or `bun update --interactive --latest --exact` to pick individual registry upgrades and retain exact pins. Review the chosen versions before accepting; `--latest` makes newer major versions available in the picker, it doesn’t require selecting them.

Mythmeadow pins the published [Shallot prerelease](https://www.npmjs.com/package/@dylanebert/shallot?activeTab=versions). The [room host patch](../patches/shallot-room-host.patch) carries the fork's `maxRooms` limit forward. It counts open rooms and unclaimed invitations together while letting guests join rooms that already exist. The patch also applies the app's request policy before reservations or WebSocket upgrades, passes through Bun's request body limit, and redacts creator tokens from browser error URLs. Check those contracts when updating the exact version in [`package.json`](../package.json), and refresh the lockfile and patch with Bun. For a Bun runtime change, keep `packageManager`, `engines.bun` (the supported minimum), and the version and digest in the [Dockerfile](../Dockerfile) consistent with the intended support.

Review both `package.json` and `bun.lock`, then run `bun install --frozen-lockfile && bun run check && bun run test:e2e`. If Playwright changed, reinstall its matching Chromium shell first (see below). Also run `sh deploy/smoke-compose.sh` when the runtime or production dependencies change; it uses a disposable Compose project and an ephemeral port. Hosts install from the release lockfile; they don’t run dependency upgrades.

## Tests

`bun run check` runs TypeScript and the fast Bun suite, including server rules and save compatibility. `bun run test:e2e` uses Playwright's headless Chromium to check **Continue** across a Bun restart, co-op harvests, touch controls, ability gates, and held sprints across district borders, stairs, and bridges.

Install the matching headless shell with `bun x --bun --no-install playwright install --only-shell chromium`. On Linux, add `--with-deps` if the host lacks browser libraries. The tests use fresh profiles, ephemeral ports, and a temporary SQLite directory per test. Authored dialogue stays local. Failed Playwright runs keep local traces under `test-results/`. The [GitHub workflow](../.github/workflows/check.yml) runs the Bun, Compose, and security checks in separate jobs. Chromium runs locally only: `bun run doctor` covers the focused browser tests and `bun run doctor --full` the whole suite. Run it before a push; nothing on the runner repeats it. The LAN invite test starts real LAN mode and needs a reachable local IPv4 interface.

Run `bun audit` for registry advisories against the locked package versions. The pinned Shallot revision and the Bun base image need separate review. Run `gitleaks git --log-opts='--all --full-history --diff-merges=first-parent' --redact=100 --no-banner .` to scan textual changes in the history reachable from local refs and the triggering checkout. Use the Gitleaks version pinned by the workflow. Review any findings privately. CI displays the scan result and keeps the finding details local to the job.

Run `typos` from the repository root to check spelling. [_typos.toml](../_typos.toml) lists the short identifiers it must accept. Add a word there only when it is intentional.

Use the Playwright suite for repeatable browser behavior and co-op. Read a failed trace with
`bun x --bun --no-install playwright show-trace <trace.zip>` locally; don't share save or invite
data from traces. The live dev preview is for hands-on checks; it does not replace the suite's
disposable room server. Use `bun run shot` for visual changes and the performance marks below
for lag. Headless browsers and phone emulation do not replace performance checks on real devices.

If a VPN default route advertises an unreachable LAN address, choose a reachable local interface
with `E2E_LAN_ADDRESS=<local IPv4> bun run test:e2e`. This passes the same `--lan-address` option
as manual hosting. The test checks the advertised address and still opens the copied invite in
a second browser context. Omit the override to check automatic selection; a same-machine guest
does not verify access from a second device.

To reproduce renderer CPU pressure locally, run `CI=1 E2E_CPU_THROTTLE=2.5 bun run test:e2e`. `E2E_CPU_THROTTLE` is a Chromium renderer slowdown multiplier; unset it to run at normal speed. It does not throttle the Bun room server or reproduce the runner's shared CPU and graphics environment. Run it before pushing movement, room-tick or renderer-scheduling changes. CI does not run it, because the Chromium suites run locally only. On 2026-12-15 the full suite passed at 2.5× (59 tests, 8.1 min), and the coast-stairs sprint-reversal test passed at 3× and 4×.

## Rooms and saves

See [Room architecture](room-architecture.md) for intents, replication, solo hosting, and save rules.

## Optional generated dialogue

The chapter uses authored dialogue by default. Set `MYTHMEADOW_GEMINI_API_KEY` and `MYTHMEADOW_GEMINI_MODEL` in the server environment and restart Bun to enable short shared Iona asides at dawn, evolution, and the chapter ending. Choose a [Gemini model](https://ai.google.dev/gemini-api/docs/models) with structured-output support. The room sends the current scene and journal facts; game rules still determine outcomes. The authored line shows immediately and remains if the optional request fails or arrives late.

## UI components

- Use [`btn`](../src/client/ui/dom.ts) for standalone native buttons. Use [`buttonList`, `textList`, or `keyedList`](../src/client/ui/keyed-list.ts) for live collections. Key items by identity, not current label or display order. Mount item markup once, then update it in place. If the focused item becomes unavailable, focus moves to an available control in the same row or a neighbouring row; supply a panel fallback for an empty list.
- Use [`rowList`](../src/client/ui/list-row.ts) for labelled rows with optional actions. Both the rows and their buttons have their own keys. Use [`setSelectOptions`](../src/client/ui/dom.ts) for native select options: it retains the current value while available, otherwise uses the supplied default index.
- Use [`retainFocus`](../src/client/ui/focus.ts) around synchronous updates to fixed controls that may become unavailable. Pass a fallback that still makes sense in the updated panel; the helper does not take focus from outside its scope.
- Use [`mountDialog`](../src/client/ui/modal.ts) for native dialogs. Bind opener and close buttons or pass the activating control to `open`, with optional preparation before native focus. The browser handles initial focus (including `autofocus`) and Escape for the top dialog. On close, the component returns focus to the opener if it is still usable. Use `isDialogOpen` for document-wide input gating, not a list of IDs; the HUD context mask only identifies the dialogs whose contents depend on snapshots.
- Use [`setDisclosureOpen`](../src/client/ui/disclosure.ts) to change a HUD disclosure from code. It focuses the summary by default; opt out for passive updates or actions that deliberately leave focus in place. HUD panels use native `<details name="farm-hud">` for exclusivity and share outside-click and Escape handling in the play shell. Escape closes a panel only when no dialog is open.
- Use [`statusText`](../src/client/ui/status.ts) for a mounted, text-only polite status. It updates the whole message without writing unchanged text. Keep formatted or interactive content out of these regions.

The avatar preview, GPU terrain, and sprite atlas share [WebGL program creation](../src/client/render/gpu-program.ts). Each renderer owns its shader sources and its Canvas fallback.

## Rendering and assets

The game targets iPhone 16 and Android phones at most two years old (owner, 2026-11-28). Measure performance and memory on those devices.

The game uses [Shallot](https://github.com/dylanebert/shallot) for simulation and multiplayer. Storybook uses Mythmeadow's own renderer. **GPU terrain** and **GPU sprites** are the default since 2026-12-14. They use WebGL 2 and fall back to Canvas without WebGL 2 or after context loss. Add `?renderer=canvas` to start with Canvas 2D. Canvas needs one draw call per sprite, and Safari pays a fixed cost for each. In Safari 27.2 on a Mac, GPU mode halved the median scene draw on a held walk into Willowbank (13 to 7 ms). An earlier iPhone 14 Pro tour found the opposite tradeoff: GPU mode used more memory (609 versus 379 MiB peak WebContent footprint) and had more long frames (16 versus 2 frame intervals over 34 ms on a six-district tour). Recheck that tour on an iPhone 17 Pro, the oldest [supported iPhone](project/owner-decisions.md#supported-phones--2026-12-14), with the GPU default. Storybook caches terrain and sprites and rests when idle in clear weather. See [World & terrain architecture](world-architecture.md) for layout, depth, and caching rules.

GPU terrain uploads textures at the size of each district's current raster and evicts the least recently used district at its residency limit. GPU sprites rasterize small staging canvases in CPU memory to avoid synchronous GPU readback on upload. Turning off sprites or terrain, or falling back to Canvas, releases the corresponding textures and staging canvases.

The opening film bakes its cast. Storybook and companion panels reuse those sprites and bake other creatures the first time they draw them. The silhouette outline and downsampling share the same supersampled pixel buffer. With `?perf=1`, `creature-bake` measures each cache miss by species or story form and palette.

Avatar facings follow the leg of the tile route being drawn. The walk and sprint cycles carry their phase across predicted and confirmed steps. The raster cache stores heel positions from the faces it draws. Storybook uses heel position and elevation at first contact to adjust the lower sprite while the upper sprite stays upright. The elevation correction eases out as support transfers to the next foot. Starts, changes of heading and stops ease the placement correction. Under load, lower effects and backing resolution before reducing active movement cadence. Keep the scene context's `imageSmoothingQuality` at `medium`. `high` filters every scaled blit with a cubic filter and dropped frames at a 2x backing on the Mac GPU ([`frame-resolution.ts`](../src/client/render/scene/frame-resolution.ts)). Evaluate foot contact and input feel at normal zoom on a physical display.

The dressing room uses WebGL 2 with a Canvas fallback. The character chooser sharpens only the illustrated fallback portraits with Canvas 2D; this does not change the turntable or world canvas. In-game characters use cached projections of the same models. Regenerate the [avatar GLBs](../art/characters) with `bun scripts/export-avatars.ts` or the [creature GLBs](../art/creatures) with `bun scripts/export-creatures.ts`. Pass creature keys to export only those models. To rebuild an illustrated mesh and its projection texture from a turnaround sheet, run `uv run scripts/reconstruct-avatars.py <character>`.

The [browser build](../src/server/build-browser.ts) applies the same [lossless byte filter](../src/mesh-delta.ts) to the page and worker. [The bundler](../src/server/mesh-bundle.ts) stores differences between matching byte positions in successive mesh records. [The decoder](../src/client/render/avatar/avatar-mesh-codec.ts) restores those bytes before reading the header. The [source modules](../art/characters/meshes) and Blender comparisons use the original bytes. The [server](../src/server/compression.ts) serves Brotli or gzip. Check `startupPayload.largestAssets` in the [first-play benchmark](#measure-first-play-separately-from-the-terrain-tour) before changing an asset.

Try `?fireflies=webgpu` or `?fireflies=canvas` to compare the optional night-firefly renderers in Storybook. WebGPU requires hardware support and falls back to Canvas. The effect is hidden in Retro and with reduced motion.

## Screenshots and terrain reports

`bun run shot "Frostpeak Pass"` starts a disposable room in headless Chromium, waits for each named district's server-confirmed arrival tile, and writes PNGs under `test-results/`. Use `bun run shot --breeding` to lay an egg at Home Farm and capture the companion panel and hybrid portraits. Add `--keys`, `--zoom`, `--map`, `--map-district`, `--dpr 2` (HiDPI, as for the README image), or `--perf`; the options are listed at the top of [scene-shot.ts](../scripts/scene-shot.ts). `bun run terrain` summarizes every district's levels, waterfalls, and border crossings; `bun run terrain <district>` prints its grid with pins and lists authoring problems. See the [visual checks](checks/visual-check.md) and [terrain checks](checks/terrain-authoring.md) for what to inspect.

### Trial a fitted look

**Start from the reference, not a copy of the last character.** Compare the [original sheets](../art/characters/archive/illustrated/README.md) at the same angles. Identify what must stay recognizable: proportions, hairline, expression and garment outline. Save a [baseline gallery](#cast-gallery) before editing a live look.

1. Choose the saved outfit and its compatible edits. Register the [Studio preset](../src/client/views/studio.ts), [cast row](../src/client/render/avatar/avatar-cast.ts), recipe and [generator](../scripts/character/generate.py). Select the character’s face explicitly. Keep unsupported combinations on the illustration. Use separate panels for independently dyed or moving parts. Keep the waistband and hair roots attached. Leave skirt hems and lining open around the legs.
2. With Blender on `PATH`, run `bun run build:avatar --help` for current IDs. Substitute your ID in `bun run build:avatar --trial --only mei-faire`. Repeat `--only` for several looks. Omit it for a shared generator. For independent looks, use `bun run build:avatar --trial --jobs 2 --only kit-poppy --only mei-camellia`. The [builder](../scripts/build-avatar.ts) keeps each look in its own directory. Each job runs generation, export and the requested checks in order. The default is serial. Do not edit the inputs during a batch, start another writer for the same assets or benchmark the game alongside Blender. **Without a mode flag, the build replaces runtime assets.**
3. A trial builds under `avatar-review/` only. It checks the newly exported mesh against the Studio selection and panel list, decodes its geometry, normals and UVs, then tests [motion pairs](#diagnose-a-fit-failure) where available. Inspect the printed `look.blend` and fix the source, not the generated file. If the trial reports no motion pair or sleeve attachment, inspect the outfit in motion. A skipped check is not a pass.
4. After the trial passes, coordinate with other asset writers. Run `bun run build:avatar --only mei-faire` to regenerate the runtime files, then `bun run bake:portraits`. Inspect the sheet. Use `bun run build:avatar --check` for reproducibility and [the health checks](#project-health) for the shipped build.
5. The [gallery](#cast-gallery) reads the runtime files, **not** a trial. Compare both profiles, face, back, walk and sprint against the baseline. Verify the fresh card as well as the Studio preset. Test the default renderer and illustrated fallback. A passing intersection test says nothing about likeness, fabric detail or whether a curl looks natural.

### Compare candidate fits

Start with `bun run optimize:avatar --help`. Choose a fitted cut with a matching [registered sheet](../scripts/turnarounds.py). The [gallery plan](../scripts/cast-review.ts) tracks the original cut independently of the card. Mira’s illustrated sheet matches Creek Guide, not Wayfarer. Her old closed coat is not a reference for the new open coat. Use the [trial](#trial-a-fitted-look) and [gallery](#cast-gallery) for those.

```sh
bun run optimize:avatar mei-faire
```

This needs Blender and uv. The first run may download Python packages. Images and training stay local. The [search](../scripts/optimize-avatar.ts) generates separate Blender files, textures and quantized exports under `avatar-review/`. It does not replace runtime assets. It tests the current controls, the base recipe when different, and each applicable control at both bounds. It changes one control at a time, not every combination. See [controlLimits](../scripts/build-avatar.ts) for the ranges.

- `jaw` scales the recipe’s jaw width. `width` and `depth` scale the lower skirt, including its stitches. Values are fractional changes. `sweep` moves the loose hair ends in model units, positive toward the back. The [adjuster](../scripts/character/fit_controls.py) pins the top of each moving group.
- Open `index.html` in the printed directory. Compare front, profile and back. The game raster shows vertex colors without the detail texture. Rust marks the reference outside the model. Blue marks the model outside the reference. The [score](../scripts/score-avatars.py) combines silhouette overlap, torso and lower garment outlines, hair overlap and visible face width. Hair and face estimates use the painted palette and material masks, not facial landmarks. A hat, lighting or a different pose can change the score.
- Read the limits and measurements in `scores.json` and the linked clearance reports. Failed variants cannot win. A near tie retains the original. With no independent motion pair, the tool shows alternatives but does not recommend a change. If every candidate fails, inspect the [diagnostic](#diagnose-a-fit-failure) and correct the generator.
- Only a change produces a settings file. To adopt a reviewed change, put the contents of `recommended.fit.json` in `art/characters/<look>.fit.json` for that look only. An empty object restores the base recipe. Review the diff, rerun the trial and follow the runtime and portrait checks above. The score does not approve an edit.

Use [the garment templates](../scripts/character/garment_templates.py) for new cuts. `open_hem_skirt` leaves the hem open and returns the sampled rings for trim. `section_surface` seats details on a centered loft. `tapered_lock` and `hair_sheen` share strand construction and highlighting. Keep the actual sections, curls and colors in the outfit generator.

For a belted coat, use the [trench generator](../scripts/character/autumn_coat.py) as a reference. Use `open_hem=True` on the shell loft and turn the lining back inside the opening. Bind the wool and its fasteners to `coat`, not `body`. The [rig](../src/client/render/avatar/avatar-rig.ts) lifts the front over the rising thigh and keeps the upper coat with the torso. Check both legs with `bun run build:avatar --fit --only kit-chic`. Inspect the underside in profile as well as the front during a sprint.

### Evaluate the reference matcher

`bun run optimize:avatar --evaluate` compares the fitted cards with the archive and writes `retrieval.json`. The [ridge model](../scripts/avatar_rank.py) learns from shape and color measurements. For each query it excludes that character’s renders and sheets from training, then ranks all sheets. Compare the correct first matches with both simple baselines. Ties count against the matcher. Finding an outfit is not judging its quality: this experiment does not select variants or load a model in the game. Run `bun run test:avatar-tools` for scoring, holdout and anchor tests.

### Diagnose a fit failure

Run `bun run build:avatar --fit` on existing meshes, or add `--only mei-faire` to isolate a look. The [game rig](../scripts/build-avatar.ts) samples the Studio preset and boundary fits at rest, in dressing poses, walking and sprinting. The [checker](../scripts/character/check_fit.py) compares independent hair against arms, coats and their hardware against legs, skirts against legs, boots, arms and hair, and moving bags against skirts and arms. The `sleeveAnchors` table also requires both sleeve caps to touch their garment throughout the motion. Wayfarer, Creekside and Seed Faire use the blouse panel, Mira’s Chic look the open coat, Jun the tunic, Ren the jacket and Rowan the work shirt in the body mesh. These checks detect a detached sleeve, not an awkward fold.

Open `clearance.json` in the printed look directory. `errors` lists every failed check. Each contact names the panels, affected sample count and pose with the most triangle pairs. `restBounds` locates those triangles on the moving piece in the original rest pose (X across, Y up, Z forward). The triangle count is not penetration depth or a measure of visible damage.

- If long triangles span the skirt or coat, inspect the hem and lining for closed caps before widening it.
- A `probe` is the smallest **tested** offset that cleared that pair across all samples. The checker holds the upper quarter fixed and tapers the displacement toward the free end. It moves copies of posed vertices, not generator controls. Offsets use model units. A missing solution means the tested moves did not work or the pair has no probe.
- Apply the idea in the source only if it preserves the design. Regenerate and test again. A suggestion never changes a failed verdict. It cannot certify other contacts, seams, silhouette or untested poses. The [diagnostic tests](../scripts/character/test_fit.py) run under `bun run build:avatar --check`.

### Cast gallery

Run `bun run review:cast` for the roster or `bun run review:cast kit mei` to focus on named characters. Open `index.html` in the printed directory. Each run gets a new directory under `avatar-review/`. Keep the whole directory together and local. Compare the same angle in two runs before accepting a change.

The [gallery command](../scripts/cast-review.ts) clicks each fresh card and any additional enabled Studio looks. It shows the original sheet, front, portrait, profiles and back. Expand a look for video, side views, gameplay stills and the draw trace. An extra Studio look uses the signature sheet as a character reference, not a matching outfit. Check `summary.json` for failures. A partial book is not a pass. Missing sheets or failed captures make the command exit nonzero.

The [capture code](../scripts/avatar-capture.ts) shares the custom-look command’s disposable server, isolated browser contexts and [bitmap trace](../scripts/avatar-trace.ts). Review the default renderer separately with `bun run shot "Frostpeak Pass"`. Do not run a performance benchmark during capture.

### Review a character look

Run `bun run review:avatar mira` for Mira’s signature look or `bun run review:avatar kit polka-evening` for a named outfit. Use `--catalog` instead of a character to capture all presets. Add `--set field=index ...` to apply saved indices from [the wardrobe](../src/domain/characters.ts). Add `--motion` before the character for close-ups and video.

The [review command](../scripts/avatar-review.ts) uses Playwright Chromium with a disposable farm. It stops camera easing for the stills, then restores motion. It selects `?renderer=canvas` for Storybook so the draw trace can match each worker bitmap to an actual scene draw. Check `evidence.json` in the printed directory under `avatar-review/` for the selected mesh and the rest, walk and sprint frames. This trace does not verify the GPU atlas. Use `bun run shot "Frostpeak Pass"` and play the default build for that comparison.

#### Guided wardrobe

Run `bun run dev` and open <http://127.0.0.1:3010/?character=mei&solo=1>. To include the opening film in a development check, add `&intro=1`. The [dressing room](playing.md) works without a build flag. The [lookbook](../src/client/views/lookbook.ts) pairs the main cards with sleeve and ease settings. Kit’s fitted Field Survey combines the waistcoat and slim trousers in one card. The cap switches between fitted crowns without replacing the moving curls. The [generator](../scripts/character/generate.py) uses the same recipe for old Archive Evening saves, which retain their pinned hair. It adds the other fitted cuts from the cast table. The [rack](../src/client/views/outfit-rack.ts) and [outfit rail](../src/client/views/outfit-rail.ts) share the lookbook’s outfit actions. Use `offeredCast` for new selections and sheet order. Keep the full `cast` for decoding old Kit wardrobes, including Nordic styles now offered on Linnea. Only character creation and the home wardrobe allow whole outfits. Keep manual zoom separate from face framing when the model changes. Fitted cards use the Studio garment colors on a fresh draft and retain compatible dyes and shoes on an edited draft. The illustrated build uses the original cards. The editor keeps character drafts in memory. Saved looks still use the existing item and fitting slots.

```sh
bun run test:e2e wardrobe.e2e
bun run review:avatar --motion mei personal --set ease=2 sleeve=6 hair=5 skin=2 ornament=3
bun run review:avatar --motion kit autumn --set ease=6 sleeve=1 hair=6 skin=1 ornament=2
```

[Illustrated fittings](../src/client/render/avatar/avatar-illustration-fit.ts) move the mesh and rig together. The projection still samples the original coordinates. [Clips](../src/client/render/avatar/avatar-clip-fit.ts) attach after fitting. When changing dyes or profile blending, compare the [WebGL preview](../src/client/render/avatar/avatar-webgl.ts) with the [software rasterizer](../src/client/render/avatar/avatar-projection.ts). Check the hairline, cap, ear, cheeks and ends of long locks in each view.

The [illustration archive](../art/characters/archive/illustrated/README.md) holds the original sheets for each look. Use `uv run scripts/reconstruct-avatars.py mei mei-autumn mei-personal` to rebuild Mei’s meshes, projections and dye masks. For the [outfit thumbnails](../art/characters/ui/wardrobe.webp), keep the rows in character order and the columns in lookbook order. Run this in Bash or Zsh from the repo root:

```sh
magick montage art/characters/archive/illustrated/{rowan,jun,mira,kit,ren,mei,linnea}{,-autumn,-personal}-turnaround.png \
    -crop 444x520+105+0 +repage -tile 3x7 -geometry '198x232+0+0' -quality 76 art/characters/ui/wardrobe.webp
```

The side drawing includes an arm across the hip. Never project that strip onto the trousers or skirt. Keep the exclusion in the preview, software rasterizer and [fallback pigment bake](../scripts/reconstruct-avatars.py) together. Run `uv run scripts/reconstruct-avatars.py` for the whole cast after changing the bake.

Linnea’s [turnarounds](../art/characters/archive/illustrated/README.md) are projections from her fitted models. Use them for fallback reconstruction, never as independent optimizer targets. Run `uv run scripts/reconstruct-avatars.py linnea linnea-autumn linnea-personal` for those meshes. The [travel table](../src/client/render/avatar/avatar-travel.ts) maps extra tops to illustrated layers.

#### Fit a shared outfit

The [sharing table](../src/client/render/avatar/avatar-shared.ts) combines a wearer’s proportions, face, joints and framing with the garment’s pigments, neckline and pleats. Add each pattern once. List equivalent cuts there instead of exporting recolors. Leave Linnea’s exclusive trio out. Keep the original tops for saves. When a top means different things on different people, append a new name to [the wardrobe](../src/domain/characters.ts) and register its illustrated substitute in [borrowed](../src/client/render/avatar/avatar-travel.ts).

Run `bun run build:avatar --trial --only kit-in-mira-wayfarer` with the new key. The build writes the combined recipe to the trial directory. [Blender](../scripts/character/generate.py) calls the coastal generator or [the shared garment builders](../scripts/character/shared.py) and adds the wearer’s hair. Inspect the new cut from both sides and behind. Check the garment against the wearer’s hair, sleeves and shoes, not just the original model.

The [coastal generator](../scripts/character/coastal.py) fits garments to each character’s recipe. For warm-weather outfits, choose the neckline, trousers or skirt, embroidery and hair in `SummerCut`. An unknown design fails instead of producing a generic dress.

- [shirt_front](../scripts/character/travel_basics.py) fits a collar, pressed placket and shell buttons to the supplied surface. Use it for Poppy Picnic. [Wayfarer](../scripts/character/satin.py) instead shares a waist ring between its two dye regions so the satin folds continue to the hem.
- [Camellia Tweed](../scripts/character/kit_nordic.py) uses the same skirt construction as Rose Tweed, with a higher waistband under the shorter jacket. Keep the original Nordic cut for old saves. Check waist overlap at both fit limits as well as leg clearance in motion.
- Pass `skirt_ease` and `flare_start` to [Mei’s hair generator](../scripts/character/archivist.py) for a flared skirt. A smooth skirt needs clearance too. Check the neck opening from behind and above. Long hair can hide a gap in the lining.

#### Review the Blender cast

The [normal build](project/owner-decisions.md#character-art-direction--2026-12-13) uses fitted Blender models for signature looks and compatible outfits. [Run the status command](#project-status) for the current selection. Unsupported combinations still use illustrated meshes. `VITE_AVATAR_STUDY=off` forces the illustrated cast. A lowercase character name such as `mira` enables just that character’s fitted looks. These overrides change rendering, not saved wardrobe choices. Compare each look with its [archived turnaround](../art/characters/archive/illustrated/README.md).

The [cast table](../src/client/render/avatar/avatar-cast.ts) lists every fitted look once: its character, recipe, optional pieces, the wardrobe it accepts, and its mesh. To add a look, add a row there, give it a label in [Studio](../src/client/views/studio.ts), and register its generator in [the offline build](../scripts/character/generate.py). Studio reads the selected row’s panels to show the matching garment controls. Pass that same row to [tailoring](../src/client/render/avatar/avatar-tailoring.ts). Never infer a recipe from visible pieces: a clip can replace pins, and different figures can share one coat pattern. [Cast tests](../src/tests/render/avatar-cast.test.ts) compare each row with its exported panels and check sleeve fit and dye after a clip change.

The [dressing room](../src/client/views/wardrobe-view.ts) moves between the entry page and the in-game dialog. It edits a draft. The bedroom mirror uses the home wardrobe action but edits only Face and Hair. Town shops use [shopFields](../src/domain/characters.ts) for the controls, catalog, purchase total and permitted changes. Keep the room’s own validation in place.

[Bake the pictures](../scripts/outfit-cards.ts) with `bun run bake:portraits` after changing meshes, recipes, presets or ordering. Review the sheets and run `bun run bake:portraits --check`. The client loads the [portraits](../art/characters/ui/fitted-portraits.webp) and [pictures](../src/client/views/outfit-art.ts) without loading the entire cast. [Saved looks](../src/client/views/named-looks.ts) use the same [renderer](../src/client/render/avatar/avatar-card.ts) on demand, with the selected character’s proportions and the saved measurements and dyes.

- The [Studio sheet layout](../src/client/views/outfit-art.ts) groups the shared outfits by wearer. Smaller wardrobes and `extraCards` use the [common sheet](../art/characters/ui/studio-cards.webp). Keep the baker and the card crop on the same layout. [More outfits](../art/characters/ui/collection-cards.webp) uses character rows and `styleCollections` columns unless a fitted card matches.
- [Hairstyles](../art/characters/ui/hair-cards.webp) use character rows. [Item pictures](../art/characters/ui/item-cards.webp) follow `detailCells` across each row. These are samples. Check the live preview for the exact outfit, dye and accessories.

```sh
bun test src/tests/render/avatar-*.test.ts
VITE_AVATAR_STUDY=off bun test src/tests/render/avatar-*.test.ts
bun run test:e2e wardrobe mira-studio dressing-room outfit-links
```

#### Review generated Mei

Run `bun run dev` and open [Seed Faire](http://127.0.0.1:3010/?character=mei&look=personal&solo=1). Or choose Mei, then **Légère**. **Studio → Seed Faire** restores the fitted outfit without changing compatible dyes or measurements. The character, outfit and hairstyle use existing saved choices. A different haircut, collar or unsupported accessory returns to the illustration. With `VITE_AVATAR_STUDY=off`, the same save shows the illustrated personal outfit.

The [recipe](../art/characters/mei-faire.json) controls Mei’s proportions and pigments. The [portrait and hair](../scripts/character/archivist.py) share the face rig with Mira but use their own eye and facial paint. The [cardigan and skirt](../scripts/character/seed_faire.py) have separate sleeves, pleats and embroidery. The game moves the cheek locks and the free hair below the knot. The long hem follows the trailing calf and lifts over the bent knee.

```sh
VITE_AVATAR_STUDY=mei bun run review:avatar --motion mei personal
VITE_AVATAR_STUDY=mei bun run review:avatar --motion mei personal --set ease=2 sleeve=6 hair=5 skin=2 ornament=3
VITE_AVATAR_STUDY=mei bun run test:e2e wardrobe
```

Compare the [profile and sprint](project/playtest.md#wardrobe-review) with **Signature** and **Chic**.

Keep the cardigan and linen on opposite sides of `OPENING`. They share the same neckline edge, not two overlapping chest panels. Put the lace on the arm binding so it follows the cuff without taking the sweater dye. The sleeve buttons and the wheat embroidery have their own paint groups. Check [the bib and dyes](../src/tests/render/avatar-faire.test.ts) at the fit limits.

#### Review generated Mira

Use the [Mira study](project/owner-decisions.md#character-art-direction--2026-12-13) to compare silhouettes. Players do not need Blender.

```sh
VITE_AVATAR_STUDY=off bun run review:avatar --motion mira   # illustrated reference
bun run review:study                  # Wayfarer with white sneakers
bun run review:study --set footwear=8 # Wayfarer with pumps
bun run review:study --set top=0      # Creek Guide
bun run review:study --set top=6 hairStyle=2  # Summer Promenade
bun run review:study --set top=6 hairStyle=2 headwear=2 bag=1
bun run review:study market-promenade # saved rose outfit and tall boots
bun run review:study --set top=6 hairStyle=2 ornament=1 ornamentDye=2 hem=2
VITE_AVATAR_STUDY=mira bun run dev     # interactive review
```

Open <http://127.0.0.1:3010/?character=mira&solo=1> for the interactive review. Use a fresh browser profile. Follow the [playtest checks](project/playtest.md#avatar-profile-finding). Each capture command prints its own directory under `avatar-review/` with stills, a draw trace and `motion.webm`.

For the close-ups, start with `portrait.png`. Compare it with the left and right three-quarter views and profiles (`portrait-*.png`). The zoom stays fixed through the turn.

[Fresh wardrobes](../src/client/render/avatar/avatar-cast.ts) use Wayfarer for fitted Mira. The Signature card, chooser portrait and **Reset all** use the same selection. Do not change the default saved slots: a zero top still means Creek Guide. With the fitted cast disabled, Mira starts in the original illustration. Keep the archived illustrations for fallback builds.

[Gallery Day and Harbour Walk](../scripts/character/rail.py) and the [men’s travel outfits](../scripts/character/weekend.py) use the original characters’ proportions and joints. The [travel table](../src/client/render/avatar/avatar-travel.ts) maps each saved top to an illustrated substitute. Do not select a new default when adding a top.

Rebuild the [shared shoe kit](../scripts/character/mira_shoes.py) with `bun run build:avatar --only mira-wayfarer`. It reads the field trousers, Chic and Camellia tights and Festival calves from their respective recipes. The exporter writes UVs without a second texture. [Shoe fitting](../src/client/render/avatar/avatar-shoes.ts) replaces the rigid pair and adds the exposed instep or cuff. Festival and Camellia need calves baked without the original boots’ shadow. Replace Gallery Day’s built-in instep when changing shoes. The original preset stays in its own mesh.

Select Mira and open **Studio** in the character creator or farm wardrobe. The salon and tailor still change only their own items. Switching between **Creek Guide** and **Summer Promenade** keeps compatible accessories, dyes and measurements. The usual Boutique prices apply when you equip the look.

- **Body** changes the proportions. The center of each slider is the original fit.
- **Hair & clips** adjusts highlights and the clip’s type, side and color. Choose **Bouncy waves** under **Hair** with Summer Promenade to change the length and volume.
- **Outfit** changes the fit, fabric and shoes. A choice under **Shoes** follows Mira across Studio cuts. **Outfit shoes** restores the preset. Creek Guide has adjustable rolled sleeves. Summer Promenade has separate blouse, skirt, embroidery and button controls. Under **Clothing**, use **Top dye** for the skirt and **Shoe dye** for the shoes. The original skirt is terracotta.

**Save look** records the entire fit. Loading a named look restores its measurements too. **Reset fit** clears the Studio adjustments without removing wardrobe items. **Reset all** resets both. The **Signature** card only changes the outfit, its cut and the matching hairstyle.

The capture command takes saved indices from [the fitting options](../src/domain/tailoring.ts), not signed slider values. Set the outfit and hairstyle before dependent controls. Run `VITE_AVATAR_STUDY=mira bun run test:e2e mira-studio` to check the editor and named looks.

New presets, accessory lists and Boutique offers exclude [deferred jewelry](../src/domain/characters.ts). Keep the original slots, prices and [fittings](../src/client/render/avatar/avatar-study.ts) for existing looks. Check saved outfits separately from new previews.

You can still dye the coat, hair and skin. Try `bun run review:study --set coat=1 hair=2 skin=1`. Unsupported choices such as the neckerchief select the illustrated fallback. Reset the wardrobe to return to the fitted signature.

To change the study, edit the [recipe](../art/characters/mira-study.json) or the [Blender geometry](../scripts/character/generate.py). The recipe sets pigments, facial proportions, stance, braid weave, joint heights and framing.

Mira’s [travel cuts](../scripts/character/travel.py) use the [knits and trainers](../scripts/character/travel_basics.py). Each has its own saved top. The [travel table](../src/client/render/avatar/avatar-travel.ts) maps the top to a Studio label and an illustrated substitute for incompatible combinations. The crossbody bag belongs to the walking sets. The boater is optional. Choosing a cut never grants a Boutique item. Chic uses an open coat over a knee-length dress. Keep the coat dye separate from the dress.

Creek Guide and Summer Promenade use the same [torso and arm sections](../scripts/character/figure.py) and [shoe construction](../scripts/character/heels.py). Keep the heel and forefoot on the ground, leave the arch open and bind the shoe to `boot`. The [lugged work boots](../scripts/character/footwear.py) use a separate pattern. Creek Guide uses the [trouser wash](../scripts/character/illustration.py) instead of sampling knee patches from the old drawing. Keep the shaft pigment local to each boot. Blender vectors mutate in place with `*=`. Fit the [field sleeves](../scripts/character/fieldwear.py) to the arm before shaping the cuffs. The [summer skirt](../scripts/character/promenade.py) turns back under the hem. Keep it open so a cap cannot bridge the legs. The [loose waves](../scripts/character/waves.py) share the crown with the braid.

To adjust the [eyes](../scripts/character/portrait.py), set the half-width of each eye with `eye_width`. Use `eye_spacing` for the distance from the midline to each eye’s center. Adjust `smile` to raise or lower the corners of the mouth along the skin.

Edit the [face drawing](../art/characters/concepts/mira-study-face.svg) to change the brows, irises, highlights or smile. Keep the bare skin color and the SVG `viewBox`. Blender reads the [PNG export](../art/characters/concepts/mira-study-face.png), so you need `rsvg-convert` only when you edit the drawing. Export it before you rebuild:

```sh
face=art/characters/concepts/mira-study-face
rsvg-convert "$face.svg" -o "$face.png"
bun run build:avatar
```

If you move a lid, update its trace in `LIDS`. Enter `(x, upper_y, lower_y)` in SVG coordinates from nose to temple. Put the third point on the pupil. The trace shapes the eye opening, guides the lashes and bounds the color sample. Check the gaze from the front, then turn both ways to make sure the fringe clears the near eye.

The upper lash follows the full lid. On the lower lid, ink only the outer edge to avoid a dark line under the iris. Use `shape.smile` in the recipe to lift the corners of the mouth. The dimples follow. Use `eye_opening` for the lid height and `neck_width` for the taper below the jaw. Keep these separate from the head scale. The chin shadow in `figure.neckline` and the earrings from `headPoint` follow `head_scale`. The recipe's `portrait` crop does not: when you change the head scale, scale `zoom` and `center` with it so the face keeps its place in the chooser. `feminine_face` softens the chin, fills the lips, strengthens the lashes, lightens the face shadows and warms the cheeks; 0 keeps the base face. `smirk` lifts only the mouth corner on the face's left (+x) side, and `brow_lift` lifts that brow. Both default to 0, a mirrored face. `fringe_shadow` picks the hair shadows painted on the forehead. Match it to the hair geometry: `side` (the default) for a side fringe with a wisp, `center` for a center part, and `clear` when the hair parts away and leaves the forehead bare. A painted shadow with no hair above it reads as a crease.

Recipe settings shape the figure in [shape_figure](../scripts/character/figure.py): `hourglass` narrows the waist and widens the hips, `bust` fills the chest with two forms and `seat` rounds the seat. Mira and Mei’s `soft_contours` spreads the shaping over the ribs and upper thighs. Use [`contour_rows`](../scripts/character/garment_templates.py) on the shell and its facing before shaping them. It adds support between the authored rows without moving seams. For the men, `build` broadens the ribcage, rounds the outside of the sleeve caps and fills the forearm between wrist and cuff. It narrows the waist and hips. `chest` fills the chest as one plate. `masculine_face` in [portrait.py](../scripts/character/portrait.py) adds a brow ridge, a straight nose bridge, a square jaw and a forward chin, and cools the cheek warmth; it is the counterpart of `feminine_face`. Each torso layer moves by the same field, so garments keep their stacking. The shoulder and elbow pivots stay fixed. Hair and boots keep their line. A higher value moves garments toward hair and legs, so rerun the fit checks for every look that uses it. The renderer lights the figure softly, so the bust shows only in profile unless a garment paints it. A fitted top multiplies its vertex color by `bust_light` from the same file, which darkens the underside and lights the upper slope. Build the garment from close rows; the field cannot round a surface that has only two rows across the chest.

The masks in `face_ink` isolate each brow, the cheeks and nose, and the smile. The skin dye tints these marks. The eyes and lashes have their own geometry. The recipe’s `iris` pigment changes the hazel ring but leaves the highlights alone.

For River Festival, use `open_collar` to extend the neck down between the [linen fronts](../scripts/character/festival_bolero.py). Keep that surface on the skin mask. The [ponytail](../scripts/character/festival_hair.py) moves separately from the crown. Test the loose tips in a sprint.

Match [paint](../scripts/character/illustration.py) to the garment’s UV seam. A closed loft wraps at the back. An open jacket starts at the front edge. Register panel overrides in `_PAINT` in the [generator](../scripts/character/generate.py). The [portrait checks](../scripts/character/check_portrait.py) compare the edges of wrapped paint and test that the men’s [short cuts](../scripts/character/short_hair.py) form one connected mass before export.

Compare the jaw in profile before you adjust the shading. `PROFILE` sets the shape from chin to crown. `face_light` paints the cheekbones and shadows in head coordinates so they turn with Mira. The skin uses finer color steps than the cloth to avoid visible bands. Adjust the shadow under the chin on the neck mesh.

`split_ink` puts a soft copy of the expression in the mesh. It divides the painted color by the mesh color so the renderer applies the ink once.

Shape the [hair](../scripts/character/hair.py) with the guides in `lock`. Each width belongs to one point on a guide. Keep the cap inside the outer locks. From the back, check that the locks cross at the nape and lead into the braid. From each side, check that the loose curls leave the near eye visible.

The generator bakes soft shadows into vertex colors. It shades each optional piece separately so removing the boater leaves no shadow on the hair. The [paint script](../scripts/character/detail.py) adds fine lines along each lock and short highlights across the bend. It takes fabric folds from isolated strips of [Mira’s turnaround](../art/characters/archive/illustrated/mira-turnaround.png) and adds stitching to the leather. The trousers never sample the side view.

Each part has its own texture coordinates (UVs). The sprite renderer and dressing room multiply the dyed vertex colors by the detail image for [Creek Guide](../art/characters/meshes/mira-study-detail.webp) or [Summer Promenade](../art/characters/meshes/mira-promenade-detail.webp). This keeps the folds in place as the limbs bend. If the image fails to load, the model keeps its base colors and shadows.

Use the [trial workflow](#trial-a-fitted-look) before replacing the runtime mesh. Keep the recipe and generator as the source. Commit the reviewed mesh once, not every iteration.

Run `bun run build:avatar --check` with the same Blender version. It rebuilds in a fresh directory and compares each asset byte for byte. It checks iris colors and the seam behind the head with alternate recipes. It does not export the SVG.

[Check garment clearance](#diagnose-a-fit-failure) and judge the drape and movement by eye.

Run `bun test src/tests/render/avatar-study.test.ts` to test selection in the default build, and again with `VITE_AVATAR_STUDY=off` to test the illustrated fallback.

Use [Blender’s offline command line](https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html). The [MCP bridge](https://github.com/ahujasid/mcp-for-blender) adds a Python execution listener and is unnecessary for these exports. Consider [MPFB](https://extensions.blender.org/add-ons/mpfb/) only if fitting a shared body becomes the bottleneck.

#### Export one authored look offline

Export from a packed Blender master and a JSON manifest. Use an ignored output directory to keep the export separate from the current assets. The exporter does not save to the master or register the look in the game.

```sh
blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
  --python scripts/export-avatar-mesh.py -- "$PACKED_BLEND" "$MANIFEST" avatar-review/authored-look
```

A manifest lists mesh rules in `parts` and shared settings in `roles`. Each rule picks its Blender meshes with `match` and names a `role`. For a projection atlas, use a packed `atlas` image and set `projection` on the parts that sample it. For UV paint, use a packed `detail` image instead of `atlas`. Each mesh needs an active UV layer. The exporter splits vertices at UV seams and converts Blender’s bottom-left origin to the browser’s top-left origin. It appends the `UV01` coordinates after the projection weights. The [decoder](../src/client/render/avatar/avatar-mesh-codec.ts) also reads older meshes without this section.

For a bound look, give every rule a `piece`. Include all [base motion groups](../src/client/render/avatar/avatar-rig.ts). The summer mesh also needs the skirt and all [independently painted and optional pieces](../src/client/render/avatar/avatar-study.ts). The wardrobe selects which pieces to draw. A boot moves as one rigid piece, while a sleeve bends with its arm. Omit `piece` on all rules for a single mesh with spatial weights.

Run the synthetic fixture before changing production art:

```sh
(
  set -e
  mkdir -p avatar-review
  fixture=$(mktemp -d avatar-review/export-fixture-XXXXXX)
  blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
    --python scripts/avatar-export-fixture.py -- create "$fixture"
  for run in a b; do
    for look in fixture tailored; do
      blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
        --python scripts/export-avatar-mesh.py -- "$fixture/fixture.blend" "$fixture/$look.json" "$fixture/$run"
    done
  done
  blender -b --factory-startup --offline-mode --disable-autoexec --python-exit-code 1 \
    --python scripts/avatar-export-fixture.py -- verify "$fixture" "$fixture/a" "$fixture/b"
)
```

## Benchmark the valley

Use `bun run bench:first-play` for startup and the first held walk and `bun run shot --perf` for longer terrain tours. For the [four-seat benchmark](../scripts/benchmark-valley.ts), point `CHROME_DEBUG_URL` at a disposable Chromium's local debugging endpoint and `MYTHMEADOW_URL` at a disposable game server. Run `bun scripts/benchmark-valley.ts`. Set `MYTHMEADOW_BENCH_GPU=1` to include both WebGL modes, `MYTHMEADOW_BENCH_UPLOADS=1` to count texture uploads, or `MYTHMEADOW_BENCH_TRACE=1` for the single-seat walk to Lantern Reach. Use a browser recording when comparing presentation and raster work.

For a manual Chrome recording, add `?perf=1` and look for the `mythmeadow:` timing marks. Add `prediction=0` to compare confirmed movement with the default local prediction. First draw is not physical presentation; narrow viewports and CPU slowdown approximate device constraints, not real-device behavior. Keep raw captures outside Git and record the result and limits with the change being measured.

`terrain-unit` times each resumable ground or cliff-cut step with its district, tier and phase. A slice can't stop partway through a unit, so the longest unit sets the worst hitch. If units take tens of milliseconds in your everyday browser but stay within the slice budget in a fresh profile, a browser extension is slowing Canvas 2D. Extensions that wrap `CanvasRenderingContext2D` in every page, such as Interceptor's canvas capture, make each call many times slower. Compare with a fresh profile, or turn off the extension's site access for the game, before you change the renderer.

### Measure first play separately from the terrain tour

Run the same `bun run shot --perf` route twice, in order, with only `--out` changed. Each run starts a fresh loopback room server and browser profile. The route uses the valley map and confirms destination tiles, but does not time the first input or isolate a held walk. Its `scene-frame` samples time draw work, not frame cadence, and include preview frames from before room entry. `district-paint` starts at the confirmed crossing, not at the input that caused it.

Run `bun run bench:first-play` for two runs each of **Enter the Valley** during playback, **Skip intro**, and waiting for the film to finish. Each run starts a disposable production server and a fresh headless Chromium with default Storybook rendering, at the device pixel ratio in [`first-play-display.ts`](../e2e/first-play-display.ts). Set another ratio with `--dpr 1`. On macOS the benchmark draws with the Metal GPU. Headless Chromium otherwise uses SwiftShader, a software GPU that is many times slower at a ratio of 2. Pass `--gpu software` to measure that path. Each sample names its `devicePixelRatio` and `gpu`. Narrow the comparison with `--mode skip`, or add `--compare-warm` to repeat each run with a fresh browser on the same exercised server. Run the benchmark alone when comparing changes.

For a Safari comparison, install Playwright's matching WebKit build with `bun x --bun --no-install playwright install webkit`, then run `bun run bench:first-play --browser webkit --mode skip --compare-solo`. This is a fresh Playwright WebKit context, not the normal Safari app. Recheck a Safari-only hitch on the bundled server, with Safari Web Inspector's Timelines recording JavaScript & Events and Layout & Rendering. Capture the hitch itself: note whether it occurred on the opening film, while entering a farm, on the first input, or after the route warmed. Compare a repeat without recording to check for recording overhead.

For repeated walks, run `bun run bench:first-play --mode skip --returns 8`. Repeat with `--browser webkit` or `--browser firefox`. Install the corresponding Playwright browser first. Add `--zoom-returns` for three zoom steps after the first crossing, `--sprint-returns` to run the return legs or `--worker-terrain` to test neighbor preparation. Increase `--returns` for a sustained run. Keep the viewport, route and flags identical between comparisons.

Each [return sample](../scripts/benchmark-returns.ts) ends at a confirmed tile. The first entry in `crossings` includes startup. Compare later legs by direction.

- Check `camera` on the return legs. The probe samples the horizontal camera position sent to WebGL and divides each change by elapsed frame time. It excludes the first 200 ms and last 80 ms. `irregular` counts speeds more than 15% above or below the leg’s median. `p95DeviationPct` measures the 95th percentile of absolute percentage differences from that median. A null result means the probe saw no measurable held motion.
- Compare `keyToSendMs` with `keyMs` (press to painted movement). The first includes any remaining step cooldown. A gap over 25 ms can overlap a terrain slice without that slice causing the gap.
- `jobs` records the first district, tier and last district per slice, or a coverage scan. `bakeMs` sums slice durations. `worker` counts completed bakes that used worker bitmaps.
- `draws` counts WebGL instanced draws. `textures` counts 2D uploads, including `updates` to existing textures. `uploadedBytes` estimates RGBA traffic from 2D image sources. `sprites` counts atlas writes and `atlasBytes` totals array allocations since navigation.
- `peakRasterBytes` covers the cache’s terrain canvases, transferred bitmaps and completed full-resolution cliff cuts. It excludes GPU storage, zoom patches and other process memory.

The opening card fades in at a fixed position. The first-play benchmark uses a normal Playwright click, which waits for a stable target.

Each JSON line records Chromium's version and the browser timeline for `intro-ready`, the trusted opening clicks, picker focus, room join, confirmed spawn, key press and first painted move. Each click also reports the elapsed time of its Playwright call, including its wait for a stable target. `opening.awaitClock` reports whether the runner used a monotonic clock or its wall clock. Compare the durations separately from the browser timestamps since navigation. The held **Down** key takes the player from the confirmed Home Farm spawn across the Willowbank seam. Compare the reported animation-frame intervals before and around `district-crossing` with the full held sample. The watch run's navigation time includes the film. Use its room join and input timings when comparing loading and movement. For a trace, use the manual recording above. These runs cover fresh desktop rooms on loopback. Continue, remote peers and physical displays need their own checks.

Run `bun run bench:first-play --mode skip --compare-solo` to compare the first load of a browser-hosted farm with an online room. The command runs online and explicit solo in each of two repetitions, starting a fresh server and browser per run. Compare room join time, confirmed spawn and encoded startup bytes at the same first move. Solo must reach the same tiles with zero room reservations and game sockets. The default benchmark and the budget test use online rooms.

The first-play project runs the **Skip intro** route twice. The [budget test](../e2e/first-play-budget.e2e.ts) runs without Playwright tracing. It checks the first painted move, the p95 scene draw and terrain slice while walking, the paint at the confirmed district seam, and the encoded startup payload. The [smoke test](../e2e/first-play-smoke.e2e.ts) checks the same route and keeps a trace on failure. Playwright's DOM snapshots can slow the draw, so the smoke test does not enforce the budget.

Run `bun run test:e2e` for both the functional and first-play projects. Run `bun run test:e2e --project=first-play` for just the budget and smoke tests. Both first-play tests check that the device pixel ratio matches the benchmark. `bun run doctor` runs the budget test with the focused suite.

Headless Chromium uses software rasterization unless the host has a GPU. The budget test logs frame intervals and blank-page cadence without setting a limit on either. Use the standalone Mac benchmark for frame cadence. Compare the game’s draw time with the frame intervals: the draw measure ends before browser presentation.

For a before/after timing comparison, run the budget test with `MYTHMEADOW_FIRST_PLAY_BUILD` pointing at a checkout of the baseline, then at the current tree, and repeat in that order twice. The variable only chooses the app root; run each build separately instead of relying on a shared runner.

### Diagnose walking lag

Reproduce the slowdown on the affected device at its normal viewport and pixel ratio. Record the route, save, input and room mode. Use the same walk and crossing twice to measure run-to-run variation, then compare Canvas, GPU terrain and GPU sprites in the same scene. In Chrome, read the Frames track alongside Main, raster, GPU and `mythmeadow:` timings. Count dropped and partially presented frames during motion and record the longest gap. Check process memory after the same district tour and CPU use during a clear-weather idle period. The short Mac first-play baseline covers the Home Farm–Willowbank walk. Repeat the affected route on the target phone or browser before changing a rendering default. [Chrome Performance reference](https://developer.chrome.com/docs/devtools/performance/reference#analyze-frames-per-second-fps)

If the stalls line up with terrain slices or creature bakes, compare warm and cold passes. If frame callbacks finish quickly and the Frames track still drops frames, compare backing resolution and renderers at the same camera zoom. If co-op movement responds more slowly, compare `send-to-confirm` on a loopback room and the affected host. Explicit solo is also a useful control and runs its authoritative simulation in the tab.

With `?perf=1`, compare `mythmeadow:route-plan` (time to find a path), `mythmeadow:send-to-movement` (time to first painted movement), and actual animation-frame intervals. `send-to-movement` includes held steps and click routes; its `predicted` detail distinguishes motion started before a room confirmation. `key-to-movement` uses the original press time for the first step of a held key, even if a stalled frame delays the send past the released-tap buffer. The room still decides the tile, and the route only advances on confirmation. A `movement-preview-correction` mark records why its preview ended: `elsewhere` (the room confirmed another tile), `expired` (no confirmation within `previewWindowMs`), or `reset`. A confirmation further along the preview's own line is recorded as `movement-preview-overtaken` because held input can land two steps between frames. The visual catch-up preserves known landing heights along that route, and the supporting heel samples the same height path as the body. CI ignores `expired` marks, because its shared vCPUs can confirm correct steps after the window.

### Review district seams and crops

In Storybook, Saltmarrow's exposed water fades into fog without a foam bank along the map edge. Landings draw over both trail ends, and Clover Hollow's single bridge at `(8, 9)` follows the road across the channel. Adjacent districts share a road tint and deep-water color at matching edge tiles; Home Farm's sculpted creek meets these outlets at water level. Mature garden crops and district stone use distinct silhouettes without changing their saved IDs, collision, or authored terrain.

For close-ups, run `bun run shot --keys 'ArrowLeft*11,ArrowDown*3,ArrowLeft' 'Saltmarrow Coast'` and `bun run shot --keys 'ArrowUp*2,ArrowLeft*18' 'Clover Hollow'` separately. The sprint E2E checks confirmed tiles and prediction corrections at the Saltmarrow–Clover Hollow border, on the coast and Highland Pines stairs, and across Clover Hollow's bridge. The garden E2E loads four mature crops and captures their silhouettes. These browser checks are not measurements of physical iPhone frame cadence.

### Check terrain warming and memory

`bun run shot` waits for the active district's full bake by default; add `--reduced-terrain` for its resident fallback, or `--worker-terrain` for the opt-in worker. Repeat a default and reduced shot with the same `--keys` and `--zoom` to compare the terrain tiers. `bun scripts/pixel-diff.ts <first.png> <second.png>` reports the difference share and flags thick connected regions; use `--allow-thick` to inspect or report moving actors without a failing exit status.

`bun run shot --perf` uses the live scheduler without waiting for a particular tier. It reports the worker-backed count, peak nominal terrain RGBA bytes (including completed full-resolution cliff cuts but excluding other sprites), and p95 over the entire tour. The `scene-frame` groups separate frames that actually drew a reduced raster from the other Storybook frames. Slow `terrain-slice` samples name the districts and tiers advanced in the slice. Add `--worker-terrain` to profile the opt-in worker, or `--memory` for a ledger of live pixel memory by owner ([shot-memory.ts](../scripts/shot-memory.ts)). The sprite atlas line reports packed cells, transient layers and batches per frame. A longer route with two returns to the farm:

```sh
bun run shot --perf --settle 600 --out /tmp/mythmeadow-efficiency --dewfin \
  Willowbank "Clover Hollow" "Saltmarrow Coast" Shellbank "Home Farm" \
  "Highland Pines" "Frostpeak Pass" "Home Farm"
```

Nominal storage comes from raster dimensions. It does not measure memory the browser frees.

### Check the terrain cache on iPhone

Run a disposable server on a trusted network the phone can reach. Open its URL with `?perf=1` in Chrome and choose **Fresh chapter (temporary)** when testing over plain HTTP; persistent farm creation needs a secure context. Record the browser, device and route. Walk through several districts and return to the farm. Collect the game’s frame timings and, where available, the browser process’s physical memory footprint. Repeat with `?renderer=canvas` on the same route to compare against Canvas 2D. `performance.getEntriesByName("mythmeadow:terrain-residency").map(({ detail }) => detail)` gives district counts, fallback frames, and nominal bytes for `terrainBudget` and `reducedTerrainBudget`, not the browser’s process memory. In GPU mode, `mythmeadow:terrain-gpu-residency` gives one entry per district texture upload (`event: "upload"`) and per crop to bands (`event: "band"`), with the resident texture bytes. Add `?gpuTerrainMiB=<n>` to compare district texture budgets against the `textureBudget` default in [gpu-terrain.ts](../src/client/render/scene/gpu-terrain.ts). `bun run shot --perf` prints the upload count and peak.
