# Contributing to Fablefurrow

Fablefurrow's code is under the [MPL-2.0](LICENSE) and its art under [CC BY-NC-SA 4.0](LICENSE-ART.md). By contributing, you agree to license your contribution under the license of the files you change. You keep your copyright; no CLA is needed. Read [AGENTS.md](AGENTS.md) before you change code. It holds the layer boundaries, the clean-code rules, and the verification each kind of change needs. This file covers the workflow around them.

## Set up

Install [Bun](https://bun.com/docs/installation) at the version in `package.json` (`packageManager`), then:

```sh
bun install --frozen-lockfile
bun x --bun --no-install playwright install --only-shell chromium
bun run dev
```

## Pick up work

- Take the next item from [TODO.md](TODO.md). Each line is one item and usually fits one session.
- Owner decisions and physical-device checks go to the standing issues ([#7](https://github.com/larsboes/fablefurrow/issues/7), [#8](https://github.com/larsboes/fablefurrow/issues/8)). Open a new issue only for work that spans several sessions or waits on a decision. Use the **Feature** template. The **Bug** template is for players and outside reporters; fix a bug you find yourself, or add a TODO line.

## Make a change

1. Branch from `main`. Never push to `main` directly.
2. Keep each commit green: run `bun run check` before you commit.
3. Run the extra checks for the area you touched (AGENTS.md, section 1). For example, run `bun run shot "<district>"` for rendering and `bun run test:e2e` for movement, saves, and co-op. Run `bun run bench:first-play` for performance.
4. Stage only your own files. Other sessions can edit the same tree.
5. Write commit subjects in the imperative, as one sentence about the change ("Keep keyboard focus through companion training"). No prefixes.
6. When the work ships, remove its `TODO.md` line and record the result in [docs/](docs/README.md).

## Open a pull request

- Describe what changed for players and how you verified it. Name the command, and give measurements with their date and setup.
- The **Checks** workflow must pass: types, Bun tests, both Chromium suites, the dependency and history scans, and the deployment smoke test.
- Pull requests merge with a merge commit. Delete the branch and any worktree after the merge.

## Security and conduct

Report vulnerabilities privately as [SECURITY.md](SECURITY.md) describes. The [code of conduct](CODE_OF_CONDUCT.md) applies in every project space.

## Saves and data

Never commit local databases, `.env` files, save keys, or screenshots of real saves. Save formats must stay readable by the current release. See the [save and co-op check](.claude/skills/save-and-coop-check/SKILL.md) before you change `Zone`, `regionLandmarks`, `FORAGE_SPOTS`, or the homestead save.
