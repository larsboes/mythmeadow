# Development

## Run the game

Follow the [quick start](../README.md#quick-start). `bun run dev` starts Vite on <http://127.0.0.1:3010> with a room server on port 3012. Vite uses native file events and ignores generated review galleries, test reports and builds. Browser source edits still reload the page. Bun watches the server and its imports. To run a second worktree, set both `PORT` and `MYTHMEADOW_DEV_ROOM_PORT` to unused, distinct ports. Use **Continue** after a room server restart, and copy a new invite for the new room.

Add `?solo=1` to host the room in the browser tab instead of on the room server. The game also falls back to this when `/rooms` cannot reserve a room. A solo room runs the same `src/game/` code through Shallot's `local()` and keeps the owner checkpoint in localStorage under `mythmeadow:solo-homestead:<owner>`. It pauses while the tab is hidden. **Menu → Go online** opens an owned solo homestead on the room server; see [opening to friends](room-architecture.md#opening-to-friends).

To serve the production browser bundle without Vite's dev UI, run `bun run start --port 3011` and open the URL printed by Bun. Both commands use `mythmeadow.sqlite` in the repository when run from there. Stop the dev instance before opening the same homestead on the production server. For an isolated preview, set `MYTHMEADOW_DB` to a scratch path.

### Run a standalone bundle

`bun run bundle` writes `dist/mythmeadow` for the build machine’s OS and architecture. `--target` cross-compiles, for example `bun run bundle --target bun-windows-x64 dist/mythmeadow-windows`; Windows outputs get `.exe`. The executable contains Bun, the room server, and the same production browser and worker files as `bun run start`. Start it from the directory where you want saves written, or set `MYTHMEADOW_DB` to an absolute database path. The default is loopback on port 3010; `--port` and `--lan` work as with the source server. Stop the old host first and keep the same origin and database to continue the existing farm. Running the executable does not need a repository checkout, Bun installation, Vite watcher, or `.env` file. Treat it as a local build; use the [release process](releases.md) for anything shared off this machine.

On macOS, leave `Mythmeadow.command` in the project root. It starts the local executable from that directory and opens the browser only after the server announces its address. Use the same browser profile and the printed loopback address to resume your farm. Stop other servers on port 3010 first. Closing the browser tab does not stop the server. Press **Control-C** in its Terminal window. The launcher does not build, update, publish or enable LAN access.

To test that executable on a disposable farm, run `MYTHMEADOW_TEST_EXECUTABLE="$PWD/dist/mythmeadow" bun run test:e2e`. The harness uses a temporary database and never runs the executable against your play save.

### Play on your local network

1. Stop `bun run dev` and run `bun run lan`. This opens the game server on all IPv4 interfaces. It prints a local URL for you and the LAN address.
2. Open the local URL and choose **Create farm** or **Continue**. Keep using the same local URL and port to keep your browser save. **Menu → Copy invite** uses the LAN address, even when you play through `127.0.0.1`.
3. Guests can’t play from the LAN address. Browsers offer WebGPU only on HTTPS or localhost, so a plain-HTTP guest sees the unsupported-browser screen. Invite guests through an [HTTPS server](hosting.md#https-for-remote-players), for example one they reach over Tailscale.

LAN mode never picks a VPN tunnel by itself: it skips interfaces with a host-only `/32` address and `utun`, `tun`, `wg`, `ppp` and `ipsec` interfaces. If the wrong network adapter is selected, run `bun run lan --lan-address <your LAN IPv4 address>`.

## Deploy to a server

See the [hosting guide](hosting.md) for Docker Compose, the Linux installer, HTTPS, and backups. Use [a tagged release](releases.md) rather than the development branch for a friends server.

## Project status

Start with `bun run status` after switching branches or picking up another session’s work. It reads local Git refs, the worktree, the game registries and the open issues through `gh`, with issues labeled `now` first. It does not fetch, start a server, check CI or run tests. Use `bun run` to list the commands. [Run the checks](#tests) before handing off.

The table reports the mesh selected for each [outfit card](../src/client/views/lookbook.ts) on a fresh draft. **Other Studio looks** lists fitted looks not selected by those cards. **Collections** counts the collections the dressing room offers, which are those with a fitted look. A haircut or accessory can change the result. For a particular saved combination, [capture the actual look](avatar-pipeline.md#review-a-character-look).

```sh
bun run status
bun run status --for src/domain/map.ts src/client/world3d/scene.ts
bun run status --json          # collection mesh IDs and paths matched by each check
```

Keep priorities in the roadmap and configuration in the code. Do not copy the command’s counts into a separate progress table. [Repository checks](../src/tests/repo-rules.test.ts) catch stale command names and broken links. [Selection checks](../src/tests/status.test.ts) exercise each Studio preset against its registered mesh.

[Status](../scripts/status.ts) matches staged, unstaged and untracked files against the [verification guides](checks). It checks both paths of a rename. Pass repository-relative filenames to `--for` to check a different set of paths. The `checks` array in `--json` lists each guide and its matching files. The command does not run the checks. It also lists every worktree with its branch and number of local changes, and the build, review and browser checks running on this machine.

Each Markdown file in `docs/checks/` owns its space-separated [Bun glob patterns](https://bun.sh/docs/api/glob) in a YAML `paths` header and the `bun run` commands that verify those paths in a `gates` list. Use `**` for subtrees. Link new guides from the [verification table](../AGENTS.md#verification) and test [overlapping matches](../src/tests/status.test.ts). Check the behavior even if no path matches.

## Project health

Run `bun run doctor --plan` to see the checks for your diff. Run `bun run doctor` before handoff or push. Both commands use `main` as the base. On `main` itself they use the local `origin/main` ref if available, so they include unpushed commits. They do not fetch. Use `--since <ref>` to select another base. Keep the original branch base for final verification.

[Doctor](../scripts/doctor.ts) includes staged, unstaged and untracked paths and both sides of renames. No changes means no checks. Prose edits run repository rules. Changes to the [field guide inputs](checks/site.md) also run `bun run site check`, even for Markdown and screenshots. Code changes run `bun run check` and the gates from matching [guides](checks). Doctor combines browser filters into one run. A single unclaimed browser spec selects itself. Shared browser fixtures or a save and co-op gate select both browser projects. Other unclaimed source changes trigger the portrait check and focused browser tests. Changes to avatar scoring also run the Python scoring tests.

Doctor skips a gate that already passed on the same inputs and reports it as reused. A [receipt](../scripts/receipts.ts) keys the gate's command to the content of every tracked and untracked file, the Bun version and platform, the commit behind `--since`, and the Blender version for mesh checks. Notes (`docs/`, root Markdown, `LICENSE`, `NOTICE`) count only for the gates that read them: `check`, `quick` and `site`. A commit or push of the same content keeps a receipt valid. An edit during a gate leaves no receipt. Worktrees of this repository share the receipts in the Git common directory. `--plan` names the gates that would be reused, and `--fresh` runs every gate again. Use `--fresh` after a change that the files do not show, such as a system or browser update outside the lockfile.

Doctor runs cheaper gates first, by the last recorded duration of the same command, reports failures and continues. It exits nonzero if any gate fails. The report shows elapsed time, CPU time and peak RSS where the host provides them. Peak RSS is not the sum across workers. Doctor uses the default build, not a local avatar override or prebuilt executable. Inspect the [cast gallery](avatar-pipeline.md#cast-gallery), scene and physical devices separately.

`bun run build:avatar --check` skips a look that passed on the same inputs. A [look receipt](../scripts/look-checks.ts) keys the look to its recorded Blender inputs and runtime files in `inputs.json`, the TypeScript modules that `build-avatar.ts` imports, the clearance scripts, `bun.lock`, and the Bun and Blender versions. A stale look is always checked. `doctor --plan` shows how many looks it would reuse. Pass `--fresh` to `build:avatar --check` or to doctor to check every look again.

`bun run bake:portraits --check` reuses a successful byte comparison only when the source, art, output sheets, build inputs and browser fingerprint match. It still tests recovery from a failed sheet request in Chromium. Pass `--check --fresh` to force a new comparison. Wait for asset writers to finish. A check never rewrites a sheet.

## Stage parallel work

Give each session its own worktree, so that no session stages, overwrites or checks another session’s files:

```sh
git worktree add ../mythmeadow-wt/<branch> -b <branch> main
cd ../mythmeadow-wt/<branch> && bun install --frozen-lockfile
```

Keep the main checkout on `main` for integration. Each worktree has its own index, `avatar-review/` and `test-results/`, so builds and galleries do not collide. Coordinate only the shared generated files: [inputs.json](../art/characters/meshes/inputs.json), the chooser and card sheets in [art/characters/ui](../art/characters/ui) and `CHANGELOG.md`. Leave the sheets to the integration on `main`: after merging, run `bun run bake:portraits` and `bun run build:avatar --changed` once, then `bun run doctor`. Remove a merged worktree with `git worktree remove`.

Keep one parent session responsible for the roadmap, review and integration. Run workers in sessions a person can watch. Give each implementation a worktree, a base commit, a scoped brief with a pass condition and no overlapping file ownership. Use read-only reviews for planning branches. Worktree isolation is not permission isolation: workers do not need live saves, production credentials or personal integrations. Pause for a maintainer decision instead of granting access or approving an unattended retry.

Measure performance in one pane at a time on product defaults. Repeat the baseline, show the path ran and report the effect against run-to-run variation. Review the diff and re-run a key check in the parent before integrating. Run the full checks on the integrated result and wait for CI before stacking another merge. Do not merge, push, publish or deploy on a worker’s behalf without approval.

Record the worker name, branch, next action and unresolved decisions at handoff. Prune old review output with `bun run clean:review`. It keeps the two newest runs of each kind and every run changed in the last hour, which may belong to another session.

## Update dependencies

Use Bun’s own commands rather than a project updater. Run `bun outdated` for a report or `bun update --interactive --latest --exact` to pick individual registry upgrades and retain exact pins. Review the chosen versions before accepting; `--latest` makes newer major versions available in the picker, it doesn’t require selecting them.

Mythmeadow installs the [Shallot fork](https://github.com/larsboes/shallot) directly from a full commit ID in [package.json](../package.json). Its `maxRooms` limit counts open rooms and unclaimed invitations together while letting guests join rooms that already exist. The fork applies the app's request policy before reservations or WebSocket upgrades, passes through Bun's request body limit, and redacts creator tokens from browser error URLs. For the [3D world](project/design/world-3d.md) it also exports `attachCanvas`, so the 3D camera binds to its own canvas, and it removes Shallot's global `ImportMeta` augmentation, which made the game's `import.meta` values optional. The fork adds the optional `runApp` callback `shouldStep`. The [3D frame policy](../src/client/world3d/frame-policy.ts) uses it to pace idle frames without changing the room clock. The renderer skips unchanged gaps in transform uploads. When updating Shallot, test frame changes alongside fixed-step interpolation in the fork. Adjacent draws can share material checks for one pass. Test texture replacement in the fork. The orbit camera alone reads the sun atlas, so [the scene](../src/client/world3d/scene.ts) enables `cullToMainView`. Disable it if another view needs shadows outside the main camera. Keep the shadow grid and compare pixels at the same camera pose with reduced motion.

Push the tested fork commit first. Replace the SHA in `github:larsboes/shallot#<sha>` and run `bun install`. Do not add a local patch or link. Run the [3D checks](checks/world-3d.md) and [profile idle and active play](checks/world-3d-profile.md). For a Bun runtime change, keep `packageManager`, `engines.bun` (the supported minimum), and the version and digest in the [Dockerfile](../Dockerfile) consistent with the intended support.

Review both `package.json` and `bun.lock`, then run `bun install --frozen-lockfile && bun run check && bun run test:e2e`. If Playwright changed, reinstall its matching Chromium shell first (see below). Also run `sh deploy/smoke-compose.sh` when the runtime or production dependencies change; it uses a disposable Compose project and an ephemeral port. Hosts install from the release lockfile; they don’t run dependency upgrades.

## Tests

Use `bun run quick` while editing. It selects unit tests through relative TypeScript imports and adds repository, layer and guide checks for files those tests read from disk. It uses one worker. A removal, a file outside the import graph or a change with no importing test gets an explicit deferral instead of an automatic full run. If every test matches, quick stops. Review `bun run doctor --plan` for integration. A successful quick run does not certify deferred work, dynamic file reads, types, lint or browser flows.

Use `bun run scan:changed` for local Gitleaks checks. It scans one added or edited working file at a time with redaction, not the entire directory. It excludes links, deletions and files restored to the base. It reads current bytes, not a separate staged version. The history check in CI still applies.

Both commands start from [doctor’s base](#project-health), including untracked files that Git does not ignore. Each keeps its own last successful content hashes in the worktree’s Git directory. Use `--since <ref>` to change the base, `--plan` to preview without saving or `--fresh` to recheck the whole diff. A changed base tree or tool configuration invalidates the checkpoint. A failed run or a change during the run cannot advance it. Integration checks never rely on these checkpoints.

The default `auto` profile limits local workers by core count and recent load. On a Mac running on battery, `auto` runs as `quiet`. Use `MYTHMEADOW_TEST_PROFILE=quiet bun run doctor` to leave more CPU for other work. Choose `unrestricted` to restore the previous worker limits. All profiles run the same tests. See `testResources` for the limits.

Each browser page and Blender process uses several cores, and a cast review with video adds an encoder per page. So `review:cast` and `build:avatar` cap an explicit `--jobs` to the profile's browser budget (`jobBudget`) and print the cap. Only `unrestricted` keeps a larger request. Do not chain heavy commands in the background to get around the [shared slots](#tests). Run them one after another.

On macOS, worktrees of the same repository share `maxSlots` verification slots ([test-job.ts](../scripts/test-job.ts)). Quick, scan:changed, check, browser runs, bundles, portrait bakes, avatar builds and reviews, the field guide, scene shots and `verify:live` are background jobs: each holds one slot. With the `auto` profile on an unloaded host, two background jobs run at once, so a short scene shot no longer waits behind a long mesh check. `quiet` and a loaded host (`backgroundSlots`) allow one. Timing jobs hold every slot, so nothing else heavy shares the machine with a sample: the crowd and first-play phases of `test:e2e`, `bench:first-play`, and shots with `--walk`, `--cpu`, `--profile3d` or `--perf`. The functional browser phase takes one slot and releases it before the crowd and first-play phases each take all of them. Doctor holds no slot; each gate takes its own, so another worktree can run between gates.

A command waits for its slot in arrival order, up to `defaultWaitMinutes`, and prints who holds the slots. Only the oldest waiter may take a slot, so later background jobs cannot starve a timing job. Set `MYTHMEADOW_SLOT_WAIT` to the minutes to wait; `0` fails at once. `bun run status` lists each slot's holder and the queue. The OS releases a slot when its holder exits, and the status ignores records of exited processes. Do not delete the lock files. Raw `bun test`, direct Gitleaks or Playwright commands and development servers do not participate.

The Mac defaults reserve CPU for interactive work. The browser tests draw the 3D world on the host GPU with the `gpu` launch in [browser-launch.ts](../e2e/browser-launch.ts). The game refuses a software WebGPU adapter, so a host without a GPU cannot run them. On Linux the Vulkan flags are unverified. Pixel comparisons, the portrait bake and the field guide keep the `software` launch: they use only the title screen and the wardrobe. See the [check cost note](project/design/check-cost.md) for the measurements. Checks, builds and the functional browser phase run at lower scheduling priority. First-play samples and scene captures keep the caller’s priority. The `unrestricted` profile restores normal priority and higher worker limits but still respects the slots.

`bun run check` runs TypeScript, `bun run lint` ([Oxlint](../.oxlintrc.json) with type-aware rules), `bun run lint:py` ([ruff](../ruff.toml) and the [ty](../ty.toml) type checker on `scripts/`, through `uvx`; only Blender's own modules may stay unresolved) and the fast Bun suite, including server rules and save compatibility. Each disabled lint rule carries its reason in the config. `bun run test:e2e` uses Playwright's headless Chromium to check **Continue** across a Bun restart, co-op harvests, touch controls, ability gates, and held sprints across district borders, stairs, and bridges.

`bun run check` runs the Bun test files on parallel workers with a 30 s per-test timeout. Bun records local file durations in `test-results/bun-timings.json` and starts slower files first on subsequent runs. It still runs every file. CI runs the same `bun run check`. Checks, the secret scan and the deployment smoke test default to GitHub-hosted `ubuntu-24.04`. In a private repository, `CI_RUNS_ON` can select a runner by JSON labels, for example `["self-hosted","linux"]`. Fork pull requests and public repositories ignore this variable. Only connect a runner to a repository with trusted writers. The smoke test needs Docker Compose, ShellCheck and Python 3.11 or later. A Nix runner without Python on `PATH` must have `nixpkgs#python3` available offline. With `CI` set, [checks.ts](../scripts/checks.ts) skips the Python lint, which needs `uv`, and runs the tests in one process, because parallel workers were slower on its four-core runner. Heavy avatar tests share the CPU with other workers, and on a four-core GitHub runner several ran past Bun's 5 s default on 2026-12-16. The timeout only stops a hung test; it is not a budget. Use `bun test <file>` for one file. The [browser runner](../scripts/e2e.ts) runs in phases: the functional tests on `functionalWorkers` parallel workers, then the tests tagged `@crowd` alone, then the first-play timing budgets alone. Tag a test `@crowd` if its many game pages starve a test beside it. For filters such as `bun run test:e2e wardrobe`, the runner asks Playwright to list matches before building. It skips empty projects and fails if no project matches. An unfiltered run goes straight to all phases. `--output <dir>` gets one subfolder per project. Pass `--project` or `--workers` to run one Playwright invocation as given. Then `--workers 2` also runs crowd tests beside others. Each test owns a disposable server, port and save directory; keep it that way, or the parallel phase breaks.

The servers share one browser build. Before the tests, the runner runs the Vite build once into a temporary folder for all phases; a direct `playwright test` builds in [its setup](../e2e/global-setup.ts). Each disposable [test server](../e2e/prebuilt-server.ts) reads the manifest at startup and loads each requested file once. It does not preload the rest of the cast. `MYTHMEADOW_TEST_EXECUTABLE` skips the shared build, and `MYTHMEADOW_FIRST_PLAY_BUILD` still builds its own app root. `bun run start` and deployed hosts still build at startup. The build needs disk space in the temporary folder for one copy of the browser files.

Install the matching headless shell with `bun x --bun --no-install playwright install --only-shell chromium`. On Linux, add `--with-deps` if the host lacks browser libraries. The tests use fresh profiles, ephemeral ports, and a temporary SQLite directory per test. Authored dialogue stays local. Failed Playwright runs keep local traces under `test-results/<project>/`. Three GitHub workflows each run when their inputs change. [Checks](../.github/workflows/check.yml) runs `bun run check` and the dependency audit, and skips pushes that change only notes. The [secret scan](../.github/workflows/secrets.yml) covers the commits of every push and pull request. The [deployment smoke test](../.github/workflows/deploy-smoke.yml) runs when an image input changes. All three also run weekly and on `gh workflow run`. The full Chromium suites run locally. Check the [doctor plan](#project-health) before a push. The LAN invite test starts real LAN mode and needs a local IPv4 interface.

To check a runner, start the [browser probe](../.github/workflows/browser-probe.yml) with `gh workflow run browser-probe.yml`. It uses the same runner selection as Checks. The [probe](../scripts/browser-probe.ts) prints Chromium’s WebGPU adapter before the [farm join tests](../e2e/join-held-key.e2e.ts) run. Check for `isFallbackAdapter: false` and passing tests. On failure, download the Playwright report from the run if the tests produced one. This manual probe does not replace the local suites.

Run `bun audit` for registry advisories against the locked package versions. The pinned Shallot revision and the Bun base image need separate review. Run `gitleaks git --log-opts='--all --full-history --diff-merges=first-parent' --redact=100 --no-banner .` to scan textual changes in the history reachable from local refs and the triggering checkout. Use the Gitleaks version pinned by the workflow. Review any findings privately. CI scans the pushed commits and, once a week, all history. It displays the scan result and keeps the finding details local to the job.

Run `typos` from the repository root to check spelling. [_typos.toml](../_typos.toml) lists the short identifiers it must accept. Add a word there only when it is intentional.

Use the Playwright suite for repeatable browser behavior and co-op. Read a failed trace with
`bun x --bun --no-install playwright show-trace <trace.zip>` locally; don't share save or invite
data from traces. The live dev preview is for hands-on checks; it does not replace the suite's
disposable room server. Use `bun run shot` for visual changes and the performance marks below
for lag. Headless browsers and phone emulation do not replace performance checks on real devices.

The two LAN tests let the server choose its address the same way `bun run lan` does. Automatic
selection skips VPN tunnels, so a VPN that owns the default route does not break them while Wi-Fi
or Ethernet is up. Without a usable LAN interface, or with several and no default route through
one, the test server exits at startup with the resolver's message. Then choose a reachable local
interface with `E2E_LAN_ADDRESS=<local IPv4> bun run test:e2e`. This passes the same
`--lan-address` option as manual hosting. The test checks the advertised address and still opens
the copied invite in a second browser context. On Linux, the browser reaches the machine's own LAN
addresses through `127.0.0.2`, so the tests also run in a sandbox that blocks private networks. The
page keeps its LAN origin. See `ownLanArgs` in [browser-launch.ts](../e2e/browser-launch.ts). A
same-machine guest does not verify access from a second device.

To reproduce renderer CPU pressure locally, run `CI=1 E2E_CPU_THROTTLE=2.5 bun run test:e2e`. `E2E_CPU_THROTTLE` is a Chromium renderer slowdown multiplier; unset it to run at normal speed. It does not throttle the Bun room server or reproduce the runner's shared CPU and graphics environment. Run it before pushing movement, room-tick or renderer-scheduling changes. CI does not run the throttled suite. On 2026-12-15 the full suite passed at 2.5× (59 tests, 8.1 min), and the coast-stairs sprint-reversal test passed at 3× and 4×.

### Check room lifecycles with tla-ts

The [Bun tests](../src/tests/models/lifecycle.test.ts) replay selected action sequences without invoking tla-ts. The optional [delivery](../src/tests/models/delivery.tla.ts) and [showcase](../src/tests/models/showcase.tla.ts) models explore action orders within their bounds. Neither CI nor Doctor runs the model checker.

Run one model at a time:

```sh
MYTHMEADOW_TEST_PROFILE=quiet nice -n 19 npx tla@0.0.22 src/tests/models/delivery.tla.ts -workers 1 -noTE -frame
MYTHMEADOW_TEST_PROFILE=quiet nice -n 19 npx tla@0.0.22 src/tests/models/showcase.tla.ts -workers 1 -noTE -frame
```

Check the frame for the expected actions and invariants. The models copy the rules that exceed the checker’s heap on import. Compare those copies with the source lines in each model before interpreting a result. Replay any violation in a disposable room. The showcase model checks `goneAtDeadline` both with a live connection and with [every seat held for reconnect](room-architecture.md#replication).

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

The avatar preview creates its WebGL programs with [gpu-program.ts](../src/client/render/gpu-program.ts) and keeps a Canvas fallback.

## Rendering and assets

The game uses [Shallot](https://github.com/dylanebert/shallot) for simulation, multiplayer and the [3D view](world-architecture.md#3d-view). The 3D world needs hardware WebGPU. [Farm entry](../src/client/farm-session.ts) checks for a hardware adapter before any reservation, guest connection or solo start. The title screen and wardrobe work without WebGPU. If the check or the 3D start fails, [mount.ts](../src/client/world3d/mount.ts) shows the unsupported-browser screen in [index.html](../index.html). See the [supported devices](project/direction.md#supported-devices) and the [device check](project/playtest.md#walking-comparison). A desktop browser with phone quality settings does not test a phone.

The opening film and the companion panels share a [creature sprite cache](../src/client/render/creature-view.ts). The film fills it for the opening cast. Other creatures and shiny variants render on first use. Like fitted players, they use the [depth buffer](../src/client/render/avatar/avatar-projection.ts) to resolve overlapping surfaces before outlining and downsampling. With `?perf=1`, `creature-bake` measures each cache miss by species or story form and palette.

Avatar facings follow the leg of the tile route being drawn ([avatar-tracking.ts](../src/client/world3d/avatar-tracking.ts)). The walk and sprint cycles carry their phase across predicted and confirmed steps. Under load, lower effects before reducing active movement cadence. Evaluate foot contact and input feel at normal zoom on a physical display.

The dressing room uses WebGL 2 with a Canvas fallback. Run `bun scripts/export-avatars.ts` for portable character models to inspect in Blender. It writes the fresh, Autumn and personal looks as GLBs to `dist/characters/`. The game loads its own meshes, so the repository does not track these exports. Run `bun scripts/export-creatures.ts` for the [creature GLBs](../art/creatures). Pass creature keys to export only those models.

Fitted looks load as binary [mesh files](avatar-pipeline.md#fitted-mesh-files). The [server](../src/server/compression.ts) serves Brotli or gzip. Check `startupPayload.largestAssets` in the [first-play benchmark](#measure-first-play) before changing an asset.

## Screenshots and terrain reports

`bun run shot "Frostpeak Pass"` starts a disposable room in full Chromium with WebGPU, waits for each named district's server-confirmed arrival tile and the 3D world, and writes PNGs under `test-results/`. Use `bun run shot --breeding` to lay an egg at Home Farm and capture the companion panel and hybrid portraits. Add `--keys`, `--zoom`, `--map`, `--map-district`, `--dpr 2` (HiDPI, as for the README image), `--narrow` (an upright touch phone), `--quality phone`, or `--walk`; the options are listed at the top of [scene-shot.ts](../scripts/scene-shot.ts). `bun run terrain` summarizes every district's levels, waterfalls, and border crossings; `bun run terrain <district>` prints its grid with pins and lists authoring problems. See the [visual checks](checks/visual-check.md) and [terrain checks](checks/terrain-authoring.md) for what to inspect.

## Fitted avatars

The [avatar pipeline](avatar-pipeline.md) covers trials, incremental builds, fit diagnostics, the cast gallery and per-character review.

## Benchmark the valley

Use `bun run bench:first-play` for startup and the first held walk, and the [3D profile](checks/world-3d-profile.md) for longer tours.

For a manual Chrome recording, add `?perf=1` and look for the `mythmeadow:` timing marks. Add `prediction=0` to compare confirmed movement with the default local prediction. First draw is not physical presentation; narrow viewports and CPU slowdown approximate device constraints, not real-device behavior. Keep raw captures outside Git and record the result and limits with the change being measured.

With `?perf=1`, [residency.ts](../src/client/world3d/residency.ts) records `district-mesh` from a district's terrain mesh request to its arrival from the worker, and `district-dress` when the district's detail is placed.

### Measure first play

Run `bun run bench:first-play` for two runs each of **Enter the Valley** during playback, **Skip intro**, and waiting for the film to finish. Each run starts a disposable production server and a fresh headless Chromium with the `gpu` launch from [browser-launch.ts](../e2e/browser-launch.ts), at the device pixel ratio in [`first-play-display.ts`](../e2e/first-play-display.ts). Set another ratio with `--dpr 1`. Each sample names its `devicePixelRatio` and the WebGPU adapter in `gpu`. Narrow the comparison with `--mode skip`, set the run count with `--runs N`, or add `--compare-warm` to repeat each run with a fresh browser on the same exercised server. Run the benchmark alone when comparing changes.

For a Safari comparison, install Playwright's matching WebKit build with `bun x --bun --no-install playwright install webkit`, then run `bun run bench:first-play --browser webkit --mode skip --compare-solo`. This is a fresh Playwright WebKit context, not the normal Safari app. Whether it offers WebGPU is unverified. Recheck a Safari-only hitch on the bundled server, with Safari Web Inspector's Timelines recording JavaScript & Events and Layout & Rendering. Capture the hitch itself: note whether it occurred on the opening film, while entering a farm, on the first input, or after the route warmed. Compare a repeat without recording to check for recording overhead.

For repeated walks, run `bun run bench:first-play --mode skip --returns 8`. Add `--sprint-returns` to run the return legs. Increase `--returns` for a sustained run. Keep the viewport, route and flags identical between comparisons.

Each [return sample](../scripts/benchmark-returns.ts) ends at a confirmed tile. The first entry in `crossings` includes startup. Compare later legs by direction.

- Compare `keyToSendMs` with `keyMs` (press to drawn movement). The first includes any remaining step cooldown.
- `jobs` lists each `district-mesh` and `district-dress` that finished during the leg. A warmed leg lists no `district-mesh`. A district that re-enters the walking reach lists a `district-dress`, because the residency releases the entities of a district that leaves it. `gaps` marks each frame gap over 25 ms that overlapped one of them.
- `corrections` counts `movement-preview-correction` marks.

The opening card fades in at a fixed position. The first-play benchmark uses a normal Playwright click, which waits for a stable target.

Each JSON line records Chromium's version and the browser timeline for `intro-ready`, the trusted opening clicks, picker focus, room join, confirmed spawn, key press and first drawn move. Each click also reports the elapsed time of its Playwright call, including its wait for a stable target. `opening.awaitClock` reports whether the runner used a monotonic clock or its wall clock. Compare the durations separately from the browser timestamps since navigation. The held **Down** key takes the player from the confirmed Home Farm spawn across the Willowbank seam. Compare the reported animation-frame intervals before and around `district-crossing` with the full held sample. `district-paint` runs from the confirmed crossing to the end of the first 3D sync step after it, not from the input that caused it. The watch run's navigation time includes the film. Use its room join and input timings when comparing loading and movement. For a trace, use the manual recording above. These runs cover fresh desktop rooms on loopback. Continue, remote peers and physical displays need their own checks.

Run `bun run bench:first-play --mode skip --compare-solo` to compare the first load of a browser-hosted farm with an online room. The command runs online and explicit solo in each of two repetitions, starting a fresh server and browser per run. Compare room join time, confirmed spawn and encoded startup bytes at the same first move. Solo must reach the same tiles with zero room reservations and game sockets. The default benchmark and the budget test use online rooms.

The first-play project runs the **Skip intro** route twice. The [budget test](../e2e/first-play-budget.e2e.ts) runs without Playwright tracing. It checks the first drawn move, the draw at the confirmed district seam, and the encoded startup payload. The [smoke test](../e2e/first-play-smoke.e2e.ts) checks the same route and keeps a trace on failure. Playwright's DOM snapshots can slow the draw, so the smoke test does not enforce the budget.

Run `bun run test:e2e` for all projects. Run `bun run test:e2e --project=first-play` for just the budget and smoke tests. Both first-play tests check that the device pixel ratio matches the benchmark. The [scene performance guide](checks/scene-perf-check.md) selects the budget and smoke tests for changes to the measured paths.

The budget test logs frame intervals and blank-page cadence without setting a limit on either. Use the standalone benchmark for frame cadence.

For a before/after timing comparison, run the budget test with `MYTHMEADOW_FIRST_PLAY_BUILD` pointing at a checkout of the baseline, then at the current tree, and repeat in that order twice. The variable only chooses the app root; run each build separately instead of relying on a shared runner.

### Diagnose walking lag

Reproduce the slowdown on the affected device at its normal viewport and pixel ratio. Record the route, save, input and room mode. Use the same walk and crossing twice to measure run-to-run variation, then compare the phone and desktop quality tiers in the same scene. In Chrome, read the Frames track alongside Main, raster, GPU and `mythmeadow:` timings. Count dropped and partially presented frames during motion and record the longest gap. Check process memory after the same district tour and CPU use during a clear-weather idle period. The short Mac first-play baseline covers the Home Farm–Willowbank walk. Repeat the affected route on the target phone or browser before changing a rendering default. [Chrome Performance reference](https://developer.chrome.com/docs/devtools/performance/reference#analyze-frames-per-second-fps)

If the stalls line up with `district-mesh`, `district-dress` or creature bakes, compare warm and cold passes. If frame callbacks finish quickly and the Frames track still drops frames, compare the quality tiers at the same camera zoom. If co-op movement responds more slowly, compare `send-to-confirm` on a loopback room and the affected host. Explicit solo is also a useful control and runs its authoritative simulation in the tab.

With `?perf=1`, compare `mythmeadow:route-plan` (time to find a path), `mythmeadow:send-to-movement` (time to the first 3D frame that shows the movement), and actual animation-frame intervals. `send-to-movement` includes held steps and click routes; its `predicted` detail distinguishes motion started before a room confirmation. `key-to-movement` uses the original press time for the first step of a held key, even if a stalled frame delays the send past the released-tap buffer. The room still decides the tile, and the route only advances on confirmation. A `movement-preview-correction` mark records why its preview ended: `elsewhere` (the room confirmed another tile), `expired` (no confirmation within `previewWindowMs`), or `reset`. A confirmation further along the preview's own line is recorded as `movement-preview-overtaken` because held input can land two steps between frames. The visual catch-up preserves known landing heights along that route, and the supporting heel samples the same height path as the body. CI ignores `expired` marks, because its shared vCPUs can confirm correct steps after the window.

### Review district seams and crops

For close-ups, run `bun run shot --keys 'ArrowLeft*11,ArrowDown*3,ArrowLeft' 'Saltmarrow Coast'` and `bun run shot --keys 'ArrowUp*2,ArrowLeft*18' 'Clover Hollow'` separately. The sprint E2E checks confirmed tiles and prediction corrections at the Saltmarrow–Clover Hollow border, on the coast and Highland Pines stairs, and across Clover Hollow's bridge. The [sprint room test](../src/tests/game/sprint-routes.test.ts) replays the same holds without a browser. The garden E2E loads four mature crops and captures their silhouettes. These browser checks are not measurements of physical iPhone frame cadence.

### Compare two captures

`bun scripts/pixel-diff.ts <first.png> <second.png>` reports the difference share and flags thick connected regions; use `--allow-thick` to inspect or report moving actors without a failing exit status.
