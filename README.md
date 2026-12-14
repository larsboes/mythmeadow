# Fablefurrow

A browser co-op game about tending a shared farm, befriending creatures, and shaping what happens in the valley. Play solo or open your farm to friends.

![Home Farm in Fablefurrow: the farmhouse, crop beds and stream, with the player, a villager and a creature](docs/images/home-farm.webp)

## Views

Storybook (2.5D) is the game's look and gets all new art. Retro 2D is a beta view: it stays playable, but it is not developed further, so new features may appear in it plainly or not at all.

## Quick start

You need access to this private repository, Git, and [Bun 1.4.5 or newer](https://bun.com/docs/installation).

```sh
git clone https://github.com/larsboes/fablefurrow.git
cd fablefurrow
bun install --frozen-lockfile
bun run dev
```

Open <http://127.0.0.1:3010>. If the opening film appears, select **Enter the Valley**. Pick a character and select **Create farm**. Next time, **Continue** resumes your own farm. No API keys are needed for local play.

Walk with **WASD** or the **arrow keys**, or click a tile. Use **E** to interact, **M** for the valley map, and **?** for all shortcuts.

For local play without a development server, run `bun run bundle` once and start `./dist/fablefurrow`. This native executable already contains the game, room server, and browser assets. See [Run a standalone bundle](docs/development.md#run-a-standalone-bundle).

To play with friends on the same network, stop `bun run dev` and run `bun run lan` instead. Open your farm at the local URL as usual, then use **Menu → Copy invite**. See [Play on your local network](docs/development.md#play-on-your-local-network) for setup and troubleshooting.

For friends on other networks, see [Host Fablefurrow](docs/hosting.md). Use Docker Compose or the Linux installer, then serve the game over HTTPS. **Players only need a browser and a farm invite.** To deploy a tested version rather than the development branch, see [Releases](docs/releases.md).

## Project status

Run `bun run status` for the checkout, recent commits, game content, outfit coverage and current [roadmap](TODO.md). Use [`bun run status --json`](docs/development.md#project-status) to inspect individual collection and character combinations.

## Verify

```sh
bun run check
```

For the optional Playwright browser checks, install headless Chromium once and run:

```sh
bun x --bun --no-install playwright install --only-shell chromium
bun run test:e2e
```

The browser checks start their own server and disposable save. They never touch your local homestead. `bun run shot "<district>"` saves screenshots the same way, and `bun run terrain` checks the district maps; see [Development](docs/development.md).

- [Playing guide](docs/playing.md): Chapters, co-op, outfits, and saves.
- [Development](docs/development.md): Running the server, test setup, rendering, and benchmarks.
- [Architecture](docs/): Room and world design notes.
- [TODO.md](TODO.md): What's next.
- [CONTRIBUTING.md](CONTRIBUTING.md): Branches, checks, and pull requests.
- [Project notes](docs/project/README.md): Design direction, playtest plan, and release clearance.
- [SECURITY.md](SECURITY.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): Reporting vulnerabilities and conduct problems.

## License

Code: [Mozilla Public License 2.0](LICENSE). Changes to Fablefurrow's files stay open; new files, mods, and extensions can use any license. Art under `art/` and `docs/images/`: [CC BY-NC-SA 4.0](LICENSE-ART.md), for non-commercial use with credit. The name "Fablefurrow" is reserved ([TRADEMARKS.md](TRADEMARKS.md)). See [NOTICE.md](NOTICE.md) for how the art was made and for third-party notices.
