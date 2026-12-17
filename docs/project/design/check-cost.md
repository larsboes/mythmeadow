# Check cost

The functional browser suite now uses 447 CPU seconds on two workers instead of 1,177 on one, doctor skips a gate that passed on the same file contents, and each CI job runs only when its inputs change. This note records the measurements of 2026-12-17, what changed and what is still open.

**Status:** steps 1, 2, 3 and 5 are implemented. Step 1 is not tested on GitHub: no job has started since 2026-12-17, and the owner leaves the billing until January 2027 ([owner decisions](../owner-decisions.md#check-cost--2026-12-17)). Step 4 was reviewed and not changed. Two [owner choices](../owner-decisions.md) are open.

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

The browser figure repeats the [one-worker run in the log](../log.md#local-mac-play-and-verification-scheduling-2026-12-17) (446 s, 1,177.62 CPU seconds). The [two-worker run](../log.md#verification-of-the-combined-diff-2026-12-17) took 258 s and 1,104.61 CPU seconds, an average of 4.3 cores.

**The browser gate was the cost.** One doctor run with the browser gate spent about 1,180 CPU seconds there and about 85 in `bun run check`. A Blender check of all looks takes longer (about 55 minutes in [doctor's cost table](../../../scripts/doctor.ts)), but it holds 1.3 cores, not all of them.

### Chromium drew in software

I sampled `ps` every 500 ms during three slow specs (`willowbank-guidance`, `return-walk`, `hidden-join`) and summed CPU time by process role. With the default launch, Chromium's GPU process used 290.7 of about 340 CPU seconds. The headless shell has no GPU by default, so that process rasterizes WebGL on the CPU. With `--use-angle=metal --enable-gpu` it used 25.0 s. The sampler is local evidence in test-results/tooling-probe/sample.ts.

### The Metal flags alone change which world the tests run

With only the two Metal flags, three tests failed in both of two runs (`farm` tap and hold, `go-online` five friends, `return-walk`). The cause: those flags also give headless Chromium a hardware WebGPU adapter. The game then [starts in 3D](../../../src/client/render/scene/world-view.ts) instead of Storybook, and the three tests assert Storybook behavior. A probe page reported `ANGLE Metal Renderer` for WebGL and an `apple` `metal-3` WebGPU adapter. With `--disable-features=WebGPUService` added, WebGL stays on Metal and `requestAdapter()` returns no adapter, as it does under software.

The same cause had broken `bun run bench:first-play` on macOS since the 3D default of 2026-12-16. Its hardware mode failed with "Incomplete first play" because the 3D world does not write the Storybook marks. It uses the Storybook launch now and passes two `--mode skip` runs.

So the other 79 tests passed in the 3D world. No one has reviewed what they assert there.

### Functional suite after the change

82 tests, `playwright test --project functional`, two runs each:

| Launch | Workers | Wall | CPU seconds | Average cores | Passed |
| --- | ---: | ---: | ---: | ---: | --- |
| Software (before) | 1 | 429 s | 1,177 | 2.7 | 82 |
| Software (before, from the log) | 2 | 258 s | 1,105 | 4.3 | all |
| Storybook on Metal | 1 | 384, 387 s | 452, 455 | 1.2 | 82, 82 |
| Storybook on Metal | 2 | 219, 218 s | 448, 445 | 2.0 | 82, 82 |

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

- The repository is private, so each job bills whole minutes.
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

Kept apart on purpose: the `quick` and `scan:changed` checkpoints of commit `e1f48df`. They select work from the last local pass, and the owner decided that [integration checks never rely on them](../log.md#local-verification-budget-2026-12-17). A receipt records a full gate that doctor itself ran. The portrait check keeps its own stamp, because it must also work when someone runs it directly.

### 3. The functional tests draw Storybook on the GPU on macOS

[browser-launch.ts](../../../e2e/browser-launch.ts) is the one table of Chromium launch options: `software`, `storybook` (Metal for WebGL, WebGPU service off) and `world3d`. The functional project uses `storybook`. `E2E_GPU=software` restores the software rasterizer for a comparison. The first-play project, the portrait bake, the field guide, `pixel-diff`, the avatar captures and the 2D scene shots stay on software, because they compare pixels or timing budgets that were set there. Linux has no GPU path in this table and stays on software.

[test-resources.ts](../../../scripts/test-resources.ts) now gives the Mac two browser workers when four units are free. `quiet` and a loaded host keep one.

### 5. Duplicated tooling code removed

- `runStage` in [test-resources.ts](../../../scripts/test-resources.ts) replaces three copies of "spawn, time, report CPU and peak RSS" in `checks.ts`, `doctor.ts` and `site.ts`.
- `gitIn` in [changes.ts](../../../scripts/changes.ts) replaces the Git wrappers of `status.ts` and `receipts.ts`.
- Doctor's `--changed` flag is removed. It was accepted and ignored.

## Reviewed and not changed

- **The five slowest browser tests (step 4).** They are slow because they assert behavior in real time: the Rainmantle test walks the authored routes of a whole chapter with a guest and a server restart, and `hidden-join` waits out the 10.5 s admission deadline. A seeded save would skip the routes they exist to check. The second worker is the lever instead. A faster game clock for tests would need a product change and an owner decision.
- **A Blender thread limit.** One look check uses 1.3 cores.
- **macOS background scheduling.** `taskpolicy -b` confines a job to the efficiency cores. The unit suite then took 122.7 s and 417 CPU seconds instead of 18 s and 80, and one Blender look 42.2 s instead of 7.4 s. `taskpolicy -c utility` changed nothing (21.0 s, 88 CPU seconds).
- **Fewer unit workers.** Serial costs about 48 CPU seconds against 80 with four workers, but takes 30 s longer.
- **A cached Vite build.** The shared build takes 1 s.

## Not measured

- CI after the change. GitHub must start jobs first.
- Why the Mac reached load averages of 34 to 79 on 2026-12-16 ([mesh storage study](mesh-storage.md)). That was before the job lock of commit `b537155`. Raw `bun test`, direct Playwright commands, development servers and agent sessions still run outside the lock.
- CPU of `bun run dev` while idle, and of the game in a browser tab. Issue [#70](https://github.com/larsboes/mythmeadow/issues/70) owns the 3D idle cost.
- First-play budgets on Metal.
- Three or more functional workers.
- Linux. All local numbers are from one Mac.
