# Contributing to Mythmeadow

Mythmeadow's code is under the [MPL-2.0](LICENSE) and its art under [CC BY-NC-SA 4.0](LICENSE-ART.md). By contributing, you agree to license your contribution under the license of the files you change. You keep your copyright; no CLA is needed. Read [AGENTS.md](AGENTS.md) before you change code. It holds the layer boundaries, the clean-code rules, and the verification each kind of change needs. This file covers the workflow around them.

## Set up

Install [Bun](https://bun.com/docs/installation) at the version in `package.json` (`packageManager`), then:

```sh
bun install --frozen-lockfile
bun x --bun --no-install playwright install --only-shell chromium
bun run dev
```

## Pick up work

- Run `bun run status` before picking up work. It lists the open [issues](https://github.com/larsboes/mythmeadow/issues); those labeled `now` come first. Accepted work sits in the [Next milestone](https://github.com/larsboes/mythmeadow/milestone/1). Check other sessions’ changes before choosing files.
- Small known gaps go to the standing issue [#8](https://github.com/larsboes/mythmeadow/issues/8). Open a new issue only for work that spans several sessions or waits on a decision. Use the **Feature** template. The **Bug** template is for players and outside reporters; fix a bug you find yourself, or add it to #8.

## Make a change

1. Branch from `main`. Never push to `main` directly.
2. Keep each commit green: run `bun run check` before you commit.
3. Run `bun run status --for` with your file paths. Follow the [verification table](AGENTS.md#verification) for each affected behavior. `bun run doctor --plan` lists the automated health checks.
4. Stage only your own files. Other sessions can edit the same tree.
5. Write commit subjects in the imperative, as one sentence about the change ("Keep keyboard focus through companion training"). No prefixes.
6. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md) for each change players notice.
7. Close the issue from the pull request (`Closes #N`) and record the result in [docs/](docs/README.md).

## Open a pull request

- Describe what changed for players and how you verified it. Name the command, and give measurements with their date and setup.
- The workflows that start for your change must pass: **Checks** (types, Bun tests, dependency audit), **Secret scan**, and the **Deployment smoke test** when you change an image input. A change to notes alone starts only the secret scan.
- The Chromium suites run locally only. Run `bun run doctor --plan` before you push. Check the comparison base and run `bun run doctor` for the affected behavior.
- Pull requests merge with a merge commit. Delete the branch and any worktree after the merge.

## Write documentation

Docs hold the current state. Everything in `docs/` ships with the public repository.

- State the rule or the state directly. Do not record who set it or when. Git history is the record, so replace stale text instead of adding a dated log.
- Keep each fact in one place and link to it. The [docs index](docs/README.md) routes to the guides. The [project notes](docs/project/README.md) hold direction, design and release readiness. Open work goes in an issue.
- Date each measurement and name the command behind it. Write "unverified" when you did not check a cause.
- Cite a source for each claim: a repository path with a line or heading, or an upstream URL.
- Name local-only evidence (`avatar-review/`, `/tmp`) as plain text, not as a link. The [repository rules test](src/tests/repo-rules.test.ts) checks every link in `docs/`.
- Keep personal data, local paths, real player saves and screenshots of them out of the repository.
- Keep the names of other games and their characters out of every file. The [release name check](docs/releases.md#publish-the-public-repository) enforces it.

## Security and conduct

Report vulnerabilities privately as [SECURITY.md](SECURITY.md) describes. The [code of conduct](CODE_OF_CONDUCT.md) applies in every project space.

## Saves and data

Never commit local databases, `.env` files, save keys, or screenshots of real saves. Save formats must stay readable by the current release. See the [save and co-op check](docs/checks/save-and-coop-check.md) before you change `Zone`, `regionLandmarks`, `FORAGE_SPOTS`, or the homestead save.
