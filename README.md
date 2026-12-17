# Mythmeadow

A browser co-op game about tending a shared farm, befriending creatures, and shaping what happens in the valley. Play solo or open your farm to friends.

![Home Farm in 3D: the player in a gold ring beside Iona, the cottage, raised beds and the stream](docs/images/home-farm.webp)

## Everyday commands

Run these from the project folder after [setup](#quick-start). Stop the current server with **Control-C** before starting another one.

| I want to… | Run |
| --- | --- |
| Play the existing Mac build | Double-click [Mythmeadow.command](Mythmeadow.command) in Finder or run `./Mythmeadow.command` |
| Build or refresh the [standalone game](docs/development.md#run-a-standalone-bundle) | `bun run bundle` |
| Invite friends on [trusted Wi-Fi](docs/development.md#play-on-your-local-network) | `./dist/mythmeadow --lan` after a local build, or `bun run lan` from source |
| Edit with live reload | `bun run dev` |
| Play from source without a watcher | `bun run start` |
| Check my changes | `bun run quick` while editing, then [`bun run doctor`](#verify) |
| Build and test the [Svelte field guide](docs/checks/site.md) | After the [one-time setup](docs/checks/site.md#build-and-preview), run `bun run site check` |
| Preview the website without the game | `bun run site:preview` then open <http://127.0.0.1:4173/mythmeadow/> |
| Find every script | `bun run` or browse [package.json](package.json) |

For a shared farm, keep the same [server address and save location](docs/development.md#run-a-standalone-bundle) when you switch builds.

## Views

The game starts in 3D on browsers with a hardware WebGPU adapter. Right-drag to orbit and scroll to zoom. If 3D cannot start, the game keeps the Storybook view. Add `?world=2d` to the game URL to choose Storybook directly.

In Storybook, use the mouse wheel, trackpad pinch or **+** and **−** to zoom. Press **0** to reset the view. At close range the game redraws the ground around your character in finer detail.

Press **V** to switch between the current view and Retro 2D. Retro is a beta view: it stays playable, but it is not developed further, so new features may appear in it plainly or not at all.

## Quick start

You need repository access, Git and [Bun](https://bun.com/docs/installation). Use the version in [package.json](package.json).

```sh
git clone https://github.com/larsboes/mythmeadow.git
cd mythmeadow
bun install --frozen-lockfile
bun run dev
```

Open <http://127.0.0.1:3010>. If the opening film appears, select **Enter the Valley**. Pick a character and select **Create farm**. Next time, **Continue** resumes your own farm. No API keys are needed for local play.

In 3D, the gold ring marks your feet. Walk with **WASD** or the **arrow keys**, or click a tile. Use **E** to interact, **M** for the valley map, and **?** for all shortcuts.

To play with friends on the same network, stop `bun run dev` and run `bun run lan` instead. Open your farm at the local URL as usual, then use **Menu → Copy invite**. See [Play on your local network](docs/development.md#play-on-your-local-network) for setup and troubleshooting.

For friends on other networks, see [Host Mythmeadow](docs/hosting.md). Use Docker Compose or the Linux installer, then serve the game over HTTPS. **Players only need a browser and a farm invite.** To deploy a tested version rather than the development branch, see [Releases](docs/releases.md).

### Play on Mac without the dev server

Run `bun run bundle` once. Stop the dev server, then double-click **Mythmeadow.command** in the project folder. Keep the Terminal window open while you play. Press **Control-C** there to stop the server. The launcher uses the [same address and database](docs/development.md#run-a-standalone-bundle) as local development. Rebuild when you want to play newer code.

### Play a release build

Each [release](https://github.com/larsboes/mythmeadow/releases) has one executable per platform: Linux x64 and arm64, macOS on Apple silicon and Windows x64. It holds the game, the room server and the browser files, so you need no Bun, Git or checkout. While the repository is private, only people with access can download it. Download the one for your computer, check it against `SHA256SUMS`, and start it from the folder where your saves should go:

```sh
chmod +x mythmeadow-vX.Y.Z-darwin-arm64       # macOS and Linux only
./mythmeadow-vX.Y.Z-darwin-arm64              # add --lan to invite friends on your network
```

Open <http://127.0.0.1:3010>. The executables are not signed: macOS asks you to allow the app in **System Settings → Privacy & Security**, and Windows SmartScreen asks you to confirm. To build the executable from a checkout instead, run `bun run bundle` and start `./dist/mythmeadow` ([standalone bundle](docs/development.md#run-a-standalone-bundle)).

## Project status

Start with `bun run status` to see what changed, which outfits use Blender and the open issues. It lists the [verification guides](AGENTS.md#verification) for the changed files. For planned work, pass your own paths.

| Question | Command |
| --- | --- |
| What should I read before editing? | [`bun run status --for src/domain/map.ts`](docs/development.md#project-status) |
| How do I capture Home Farm and Willowbank? | [`bun run shot --world 3d --out test-results/framing Willowbank`](docs/checks/world-3d.md) with full Chromium and WebGPU. Omit `--world 3d` for Storybook. |
| How do I test the wardrobe in Chromium? | [`bun run test:e2e outfit-links`](docs/development.md#tests) |
| Does memory grow during co-op? | [Repeat a two-player walk](docs/checks/world-3d-profile.md#co-op-memory) with `bun run soak` |
| How much CPU and GPU time does 3D use? | [Compare idle and walking](docs/checks/world-3d-profile.md) with `bun run shot --world 3d --profile3d --walk ArrowDown:1000` |
| How do I measure startup and the first walk? | [`bun run bench:first-play`](docs/development.md#measure-first-play-separately-from-the-terrain-tour) |
| Which mesh does a collection select? | `bun run status --json` |
| How do I test a new model without replacing assets? | [`bun run build:avatar --trial --only mei-faire`](docs/avatar-pipeline.md#trial-a-fitted-look) |
| Which changes fit the original sheet? | [`bun run optimize:avatar mei-faire`](docs/avatar-pipeline.md#compare-candidate-fits) |
| How do I compare outfits and movement? | [`bun run review:cast kit mei`](docs/avatar-pipeline.md#cast-gallery) or omit the names for everyone |
| Which symbols can I use in a map? | `bun run terrain --legend` |

Read [AGENTS.md](AGENTS.md) before changing code.

## Verify

Use `bun run quick` for affected tests and `bun run scan:changed` for local Gitleaks scans. Both [skip unchanged inputs](docs/development.md#tests) after a successful run. Before handing off a change, preview the integration checks and run them:

```sh
bun run doctor --plan
bun run doctor
```

[Doctor](docs/development.md#project-health) selects checks from the Git diff, including uncommitted changes. A clean checkout with no differences from the base runs nothing. Use `bun run check` to run types, lint and all unit tests independently of the diff. To leave more CPU for other work, use `MYTHMEADOW_TEST_PROFILE=quiet bun run doctor`.

If the plan lists `site check`, install the [site dependencies](docs/checks/site.md#build-and-preview) first. If the plan needs a browser, install Chromium once with `bun x --bun --no-install playwright install --only-shell chromium`. Browser tests use disposable farms and run locally, outside [CI](.github/workflows/check.yml). See [Tests](docs/development.md#tests) for individual browser flows.

## Guides

- [Playing guide](docs/playing.md): Chapters, co-op, outfits, and saves.
- [Development](docs/development.md): Running the server, test setup, rendering, and benchmarks.
- [Architecture](docs/README.md): Room and world design notes.
- [Issues](https://github.com/larsboes/mythmeadow/issues) and the [Next milestone](https://github.com/larsboes/mythmeadow/milestone/1): What's next.
- [CHANGELOG.md](CHANGELOG.md): What changed in each release.
- [CONTRIBUTING.md](CONTRIBUTING.md): Branches, checks, and pull requests.
- [Project notes](docs/project/README.md): Current focus, design direction, the dated log, playtest plan, and release clearance.
- [SECURITY.md](SECURITY.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): Reporting vulnerabilities and conduct problems.

## License

Code: [Mozilla Public License 2.0](LICENSE). Changes to Mythmeadow's files stay open; new files, mods, and extensions can use any license. Art under `art/` and `docs/images/`: [CC BY-NC-SA 4.0](LICENSE-ART.md), for non-commercial use with credit. The name "Mythmeadow" is reserved ([TRADEMARKS.md](TRADEMARKS.md)). See [NOTICE.md](NOTICE.md) for how the art was made and for third-party notices.
