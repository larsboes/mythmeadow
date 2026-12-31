# Notices

Mythmeadow, copyright (c) 2026 Lars Boes and the Mythmeadow contributors. Code: [MPL-2.0](LICENSE). Art: [CC BY-NC-SA 4.0](LICENSE-ART.md). Name: [TRADEMARKS.md](TRADEMARKS.md).

These licenses also apply to earlier revisions of this repository that lack a license file, including v0.1.0, to the extent that the copyright holder owns the rights.

## How the art was made

- **Character turnarounds and the dialogue portraits** were generated with OpenAI's image generator from written prompts. [Prompts.md](art/characters/archive/illustrated/Prompts.md) records the prompts, except the one for Mira's base turnaround. The base turnarounds and the dialogue portraits used text only. Later outfit sheets used earlier Mythmeadow sheets, or a screenshot of the game's own 3D dressing-room preview, as the only reference images. Some jurisdictions give weak or no copyright protection to generated images. The art license applies to the extent that rights exist.
- **The [fitted cast](src/client/render/avatar/avatar-cast.ts)** uses procedural geometry and surface patterns from the [Blender scripts](scripts/character/). The [portrait baker](scripts/bake-portraits.ts) renders those models for the [chooser](art/characters/ui/fitted-portraits.webp) and [villagers](art/characters/ui/villagers.webp). The [outfit, hairstyle and item pictures](scripts/outfit-cards.ts) render the fitted models with their wardrobe layers. The [dressing room](art/characters/ui/mirror.svg) and its furniture use original SVG drawings.
- **[Linnea](scripts/character/linnea.py)** has an original face, hairstyle and sea-glass barrette. Linnea’s fallback sheets and chooser picture use renders of her fitted models.
- **The [Mira study](docs/avatar-pipeline.md#review-generated-mira)** uses procedural geometry and vertex colors from [Blender scripts](scripts/character/). The [face drawing](art/characters/concepts/mira-study-face.svg) redraws Mira’s features in vector paths from her [turnaround](art/characters/archive/illustrated/mira-turnaround.png). The generator uses the [PNG export](art/characters/concepts/mira-study-face.png) for the eyes and skin. Fabric folds in the [detail image](art/characters/meshes/mira-study-detail.webp) come from the turnaround. The [garment geometry](scripts/character/promenade.py) and [fabric patterns](scripts/character/detail.py) come from code.
- **[Seed Faire](docs/avatar-pipeline.md#review-generated-mei)** uses the [illustrated Mei sheet](art/characters/archive/illustrated/mei-personal-turnaround.png) as a visual reference. The face, hairstyle, garment meshes and surface patterns come from Blender scripts.
- **[Field guide](site/src/routes/+page.svelte).** The atlas and sprig use original SVG shapes. The [generator](scripts/site.ts) draws the game’s creatures, copies the fitted portrait sheet and crops the [Home Farm screenshot](docs/images/home-farm.webp). The screenshot shows a disposable farm in the 3D game.
- **Creatures, terrain, scenery, the opening film, and the map** are drawn by code in `src/`. The GLB files under `art/creatures/` are exports of those code models.
- **Sound** is synthesized at runtime with Web Audio. Mythmeadow ships no sampled audio, video, or font files.

## Third-party software

Mythmeadow depends on the packages locked in `bun.lock`. Each keeps its own license. Most are MIT, Apache-2.0, BSD or ISC. Lightning CSS and its native bindings are MPL-2.0. Distributions must keep the license and notice files of the components they ship, for example Playwright's `ThirdPartyNotices`, TypeScript's `NOTICE`, and Vite's and Rolldown's bundled licenses.

The game server publishes the notices for third-party code in the browser build at `/third-party-notices.md`. [`build-browser.ts`](src/server/build-browser.ts) assembles them from Vite's licence report and its `supplements` list. The list covers what the report omits: build helpers, and the code, tables, decoders and font inside Shallot. A [unit test](src/tests/server/notices.test.ts) fails when a new font or decoder ships without a notice.

Mythmeadow uses a [fork](https://github.com/larsboes/shallot) of [Shallot](https://github.com/dylanebert/shallot) (MIT). [package.json](package.json) pins the source revision. Shallot embeds work by others, among them Bevy, Box3D, Tony McMapface, Draco, Basis Universal, Zstandard, MikkTSpace and the Inter font. Keep their notices with distributions. The container image adds Bun and Debian packages under their own licenses. [Releases](docs/releases.md#what-may-ship)
