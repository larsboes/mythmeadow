# Check cost

The functional browser suite now uses 447 CPU seconds on two workers instead of 1,177 on one, doctor skips a gate that passed on the same file contents, and each CI job runs only when its inputs change. This note records the measurements of 2026-12-17, what changed and what is still open.

**Direction:** story and quest flows move to room-level Bun tests, and about 15 browser smoke flows stay ([#2](https://github.com/larsboes/mythmeadow/issues/2)).

**Status:** steps 1, 2, 3, 5, 6, 7, 8 and 9 are implemented. Step 6 has unit tests. Its effect on wall time is not measured yet (see [Not measured](#not-measured)). Step 1 is not tested on GitHub: no job has started since 2026-12-17. Until CI runs again, `bun run doctor` is the only gate. Step 4 was reviewed and not changed. Two [open questions](../direction.md#open-questions) remain: the functional tests in the 3D world and the first-play budgets on the GPU.

## Where the CPU went

Measured on a 12-core Apple Silicon Mac (8 performance cores, 4 efficiency cores) with a 1-minute load average of 1.6 to 3.5 and no other check running. CPU seconds are user plus system time from `/usr/bin/time -l` or from the `bun run check` stage lines.

| Job | Wall | CPU seconds | Average cores | Command |
| --- | ---: | ---: | ---: | --- |
| Types, lint, Python lint | 1.9 s | 5.6 | n/a | `bun run check`, second of two runs |
| Unit suite, 4 workers | 18.2–19.4 s | 79–81 | 4.3 | `bun run check`, two runs |
| Unit suite, 2 workers | 35.4–35.7 s | not measured | n/a | `hyperfine -N --runs 2 'bun test --parallel=2 --timeout 30000'` |
| Unit suite, serial | 48.1–48.4 s | about 48 (one process) | 1.0 | `hyperfine -N --runs 2 'bun test --timeout 30000'` |
| Shared browser build | 1.0 s | 2.8 | n/a | `bun e2e/shared-build.ts <dir>` |
| Functional browser suite, software, 1 worker | 429 s | 1,177 | 2.7 | `playwright test --project functional --workers 1`, 82 tests |
| One Blender look check | 7.3–7.6 s | 9.8–9.9 | 1.3 | `bun run build:avatar --check --only kit-survey --jobs 1`, two runs |
| `bun run status` | 1.0 s | 0.8 | n/a | |

The browser figure repeats an earlier one-worker run (446 s, 1,177.62 CPU seconds). The two-worker run took 258 s and 1,104.61 CPU seconds, an average of 4.3 cores.

**The browser gate was the cost.** One doctor run with the browser gate spent about 1,180 CPU seconds there and about 85 in `bun run check`. A Blender check of all looks takes longer (about 55 minutes in [doctor's cost table](../../../scripts/doctor.ts)), but it holds 1.3 cores, not all of them.

### Local gates over one day

Doctor keeps a receipt with wall time and CPU seconds for each gate that passes ([receipts.ts](../../../scripts/receipts.ts)). The receipts of 2026-12-17, from all worktrees, summed by gate script with `jq` over `mythmeadow-receipts-v1.json` in the Git common directory. Failed runs leave no receipt, so these are lower bounds.

| Gate | Passes | Wall | CPU seconds | Average cores | Longest |
| --- | ---: | ---: | ---: | ---: | ---: |
| `build:avatar --check --since <base>` | 9 | 3,180 s | 4,642 | 1.5 | 774 s |
| `test:e2e` (full or filtered) | 13 | 1,854 s | 4,483 | 2.4 | 374 s |
| `bake:portraits --check` | 11 | 512 s | 1,062 | 2.1 | 48 s |
| `check` | 15 | 376 s | 1,498 | 4.0 | 50 s |
| `shot` | 14 | 117 s | 156 | 1.3 | 11 s |
| `site check` | 11 | 82 s | 88 | 1.1 | 8 s |

- **Blender mesh checks held the slot longest:** 52 % of gate wall time at 1.5 cores. Each pass re-checked every look rebuilt since the base, although most of those looks had passed in the previous run and had not changed since. A doctor receipt covers the whole tree, so any edit elsewhere re-ran all of them.
- **Browser runs used about as much CPU** in 58 % of that wall time.
- **The unit suite is not the cost.** Bun's file timings (`test-results/bun-timings.json`, three worktrees) sum to 80–84 s over 119 files. The slowest file, `src/tests/game/farm.test.ts`, takes 7.6 s, 9 % of the total.
- **Any two gates fit the host.** The largest average, `check` at 4.0 cores, plus the browser suite at 2.4 uses about half of 12 cores.

### Chromium drew in software

I sampled `ps` every 500 ms during three slow specs (`willowbank-guidance`, `return-walk`, `hidden-join`) and summed CPU time by process role. With the default launch, Chromium's GPU process used 290.7 of about 340 CPU seconds. The headless shell has no GPU by default, so that process rasterizes WebGL on the CPU. With `--use-angle=metal --enable-gpu` it used 25.0 s.

### The Metal flags also expose WebGPU

The two Metal flags also give headless Chromium a hardware WebGPU adapter. A probe page reported `ANGLE Metal Renderer` for WebGL and an `apple` `metal-3` WebGPU adapter. The browser tests and the first-play benchmark rely on that adapter, because the 3D world is the only world view.

### Functional suite after the change

82 tests, `playwright test --project functional`, two runs each:

| Launch | Workers | Wall | CPU seconds | Average cores | Passed |
| --- | ---: | ---: | ---: | ---: | --- |
| Software (before) | 1 | 429 s | 1,177 | 2.7 | 82 |
| Software (before) | 2 | 258 s | 1,105 | 4.3 | all |
| Metal, 2D world (since removed) | 1 | 384, 387 s | 452, 455 | 1.2 | 82, 82 |
| Metal, 2D world (since removed) | 2 | 219, 218 s | 448, 445 | 2.0 | 82, 82 |

### Test time follows the game clock

Per-test durations barely moved between software and Metal. The tests wait for walks, films and deadlines at game speed. Five tests take 165 of the 426 s:

| Test | Seconds |
| --- | ---: |
| `willowbank-guidance`: Rainmantle through the market, the Ferry Light and Moss Court | 67.6 |
| `farm`: sprint holds and reversals across the coast border, stairs and bridge | 34.0 |
| `breeding`: breed, Continue with the egg, hatch | 22.6 |
| `farm`: Shellbank needs a water companion | 21.6 |
| `return-walk`: warmed GPU walk | 19.4 |

### CI before the change

Step durations from `gh run view <id> --json jobs` for four successful runs on 2026-12-16:

| Job | Main step | Seconds |
| --- | --- | ---: |
| Dependency audit and Git history secret scan | Gitleaks over all history | 200, 306, 420, 496 |
| Types and Bun tests | `typecheck`, `lint`, `bun test` | 109, 126, 138, 162 |
| Deployment smoke test | `deploy/smoke-compose.sh` | 32, 33, 34, 94 |

- Of 59 pushes to `main` since 2026-12-14, the head commit of 21 changed only notes, and the head commit of 8 changed a deployment input. This counts head commits only, so it is an approximation. All 59 ran all three jobs.

## What changed

### 1. Each CI job runs only when its inputs change

- [check.yml](../../../.github/workflows/check.yml) runs `bun run check` and the dependency audit. It skips pushes that change only notes (`docs/**`, root `*.md`, `LICENSE`, `NOTICE*`). The repository rules for notes then run locally, and in CI with the next code push. It also runs weekly, because advisories appear without a push.
- [secrets.yml](../../../.github/workflows/secrets.yml) scans the pushed commits on every push and pull request, notes included. It scans all history weekly, on a manual run, and when the earlier commit is unknown (new branch, force push). Locally, `gitleaks git` over a three-commit range took 45 ms.
- [deploy-smoke.yml](../../../.github/workflows/deploy-smoke.yml) runs when an image input changes, weekly, and on a manual run before a [release](../../releases.md).
- [checks.ts](../../../scripts/checks.ts) owns the stage list for developers and CI. With `CI` set it skips the Python lint, which needs `uv`, and runs the unit suite in one process. The [release bundles workflow](../../../.github/workflows/release-bundles.yml) already called `bun run check` and would have needed `uv` on the runner.

`actionlint` and `zizmor --offline` report no findings. Estimate, not measured: about 3 billed minutes per push instead of about 10. Proof to collect once jobs start again: step durations from `gh run view` for a notes push, a code push and a deployment push.

Not done: skipping the push run after a merge commit. 3 of the last 25 runs were pull requests, too few to pay for the extra logic.

### 2. Doctor reuses a gate that passed on the same inputs

[receipts.ts](../../../scripts/receipts.ts) computes the content state of the checkout: every tracked and untracked path with its blob ID. The index supplies unchanged files, and `git hash-object` hashes only the paths that `git status` reports, without storing an object. One digest takes about 36 ms here (`hyperfine -N --runs 5`). The state does not depend on a base ref, so a commit or push of the same content keeps it.

A gate's key combines its command, that state, the Bun version and platform, the commit behind a `--since` argument, and the Blender version for mesh checks. Notes are left out of the key unless the gate reads them (`check`, `quick`, `site`). Markdown under `src/` always counts, because the browser build embeds it. After a pass doctor computes the key again and stores a receipt only if it did not change. Receipts live in the Git common directory, so worktrees with identical content share them. `bun run doctor --fresh` runs everything.

Doctor also orders gates by the last recorded duration of the same command. The fixed `stageMinutes` table remains as the estimate for a gate with no recorded pass.

Kept apart on purpose: the `quick` and `scan:changed` checkpoints. They select work from the last local pass, so integration checks never rely on them. A receipt records a full gate that doctor itself ran. The portrait check keeps its own stamp, because it must also work when someone runs it directly.

### 3. The browser tests draw on the host GPU

[browser-launch.ts](../../../e2e/browser-launch.ts) is the one table of Chromium launch options: `software`, `gpu` and `world3d`. The functional and first-play projects use `gpu`: the Metal flags on macOS, and unsafe WebGPU with Vulkan elsewhere (unverified on Linux). The portrait bake, the field guide, `pixel-diff` and the avatar captures stay on `software`, because they compare pixels and use only the title screen and the wardrobe.

[test-resources.ts](../../../scripts/test-resources.ts) now gives the Mac two browser workers when four units are free. `quiet` and a loaded host keep one.

### 5. Duplicated tooling code removed

- `runStage` in [test-resources.ts](../../../scripts/test-resources.ts) replaces three copies of "spawn, time, report CPU and peak RSS" in `checks.ts`, `doctor.ts` and `site.ts`.
- `gitIn` in [changes.ts](../../../scripts/changes.ts) replaces the Git wrappers of `status.ts` and `receipts.ts`.
- Doctor's `--changed` flag is removed. It was accepted and ignored.

### 6. Worktrees share two verification slots and queue for them

Before, one lock file allowed one job across all worktrees, and a second command failed at once. A 30-second scene shot then waited for an 18-minute mesh check, and agents wrote their own wait loops that chained heavy commands.

[test-job.ts](../../../scripts/test-job.ts) now keeps `maxSlots` lock files per repository. A background job holds one, a timing job holds all. The table above shows that any two gates fit the host, while the three largest average 8.5 of 12 cores together, so the `auto` profile on an unloaded host allows two background jobs and `quiet` or a loaded host allows one (`backgroundSlots`). Slot 0 keeps the old file name, so a checkout on an older commit still excludes one slot. A busy command waits in arrival order up to `defaultWaitMinutes` and names the holders. Only the oldest waiter tries to lock, so background jobs cannot starve a timing job. Doctor no longer holds a slot for its whole run, and the browser runner releases its functional slot before the first-play phase takes every slot.

Considered and not chosen: one slot per resource class (Blender, browser, CPU). A class does not bound the total: a unit run, a browser run and a mesh check together average about 8 cores and more with software rendering. A count of slots bounds the total directly, and the queue serves every class.

### 7. No check opens Blender

Doctor used to rebuild every changed look in Blender and compare the bytes: 9 passes took 3,180 s on [2026-12-17](#local-gates-over-one-day). The game now reads [part files](modular-characters.md#part-files), and the unit suite checks their structure instead. The rebuild, its input records and its receipts are gone.

Considered and not cut: the browser bundle per gate. The shared build takes about 1 s.

### 8. Fewer farm entries and no waiting for the clock

Measured on 2027-01-02 on the Linux host with seven cores and a GTX 1060.

- **Entering a farm is the cost.** A fresh browser compiles the JavaScript and about 50 shaders. One farm settles within 2 s, two at once within about 7 s. Three at once still stutter after 14 s, because the threads wait for a core.
- **Two workers stay.** With three workers, at least three tests failed before the run was stopped. With four, 10 of 97 failed, and the run took longer than with two. The average CPU use hides this, because the load comes in bursts.
- **Tests that open the same page share it.** The dialog, focus and Boutique tests make fewer entries and keep their assertions.
- **A test with several farms runs alone** if a neighbor makes it fail. The LAN test takes 8 s alone and passed 20 of 20 runs. Beside another test it took 12 to 27 s, and it failed 2 of 16 runs. Mark such a test `@crowd`.
- **Two tests skip their waiting time.** The petals test moves the clock of a solo room, and the join timeout test moves the clock of the page.
- **The portrait bake paints with up to three browsers.** One browser draws all its pages on one thread. A larger young generation halves the time that garbage collection costs. The sheets keep their bytes.

| Job | Before | After |
| --- | ---: | ---: |
| `test:e2e`, all phases | 438 s | 373 s |
| `bake:portraits --check --fresh` | 97 s | 44 s |

Each row has one run per column. Four more runs of the browser suite took 372 to 387 s, before the LAN test moved.

### 9. The base follows the remote

On a branch, `quick`, `scan:changed` and `doctor` compared with local `main`. Merges on GitHub do not move that branch. On 2027-01-02 it was 7 commits behind, so a change of 12 files counted as 1,626, and doctor selected every gate. [defaultBase](../../../scripts/changes.ts) now takes `origin/main` when local `main` only lags behind it.

Considered and not done:

- **A bundled test server.** It starts about 0.15 s faster.
- **One file per detail image.** The 267 looks have 116 different images. The browser build and Git already store each one once, so only the checkout would shrink, by 58 MB. The file name of an image also tells the tools which look changed.

## Reviewed and not changed

- **The five slowest browser tests (step 4).** They are slow because they assert behavior in real time: the Rainmantle test walks the authored routes of a whole chapter with a guest and a server restart, and `hidden-join` waits out the 10.5 s admission deadline. A seeded save would skip the routes they exist to check. The second worker is the lever instead. A faster game clock for tests would need a product change and a design decision.
- **A Blender thread limit.** One look check uses 1.3 cores.
- **macOS background scheduling.** `taskpolicy -b` confines a job to the efficiency cores. The unit suite then took 122.7 s and 417 CPU seconds instead of 18 s and 80, and one Blender look 42.2 s instead of 7.4 s. `taskpolicy -c utility` changed nothing (21.0 s, 88 CPU seconds).
- **Fewer unit workers.** Serial costs about 48 CPU seconds against 80 with four workers, but takes 30 s longer.
- **A cached Vite build.** The shared build takes 1 s.

## Not measured

- CI after the change. GitHub must start jobs first.
- Why the Mac reached load averages of 34 to 79 on 2026-12-16 ([mesh storage study](mesh-storage.md)). That was before the job lock. Raw `bun test`, direct Playwright commands, development servers and agent sessions still run outside the lock.
- CPU of `bun run dev` while idle, and of the game in a browser tab. The 3D idle cost is not measured either.
- First-play budgets on Metal.
- Three or more functional workers on a Mac.
- Linux, except for [step 8](#8-fewer-farm-entries-and-no-waiting-for-the-clock).
- Step 6 on wall time. The host never had a free slot and a load average below 3 while they were written. Proof to collect, twice each and back to back: a scene shot started during a portrait check (wait before and after).
