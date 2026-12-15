# Notices

Mythmeadow, copyright (c) 2026 Lars Boes and the Mythmeadow contributors. Code: [MPL-2.0](LICENSE). Art: [CC BY-NC-SA 4.0](LICENSE-ART.md). Name: [TRADEMARKS.md](TRADEMARKS.md).

## How the art was made

- **Character turnarounds and the dialogue portraits** were generated with OpenAI's image generator from written prompts. [Prompts.md](art/characters/archive/illustrated/Prompts.md) records the prompts. The base turnarounds and the dialogue portraits used text only. Later outfit sheets used earlier Mythmeadow sheets, or a screenshot of the game's own 3D dressing-room preview, as the only reference images. Some jurisdictions give weak or no copyright protection to generated images. The art license applies to the extent that rights exist.
- **Illustrated avatar meshes and projection textures** were made from those turnarounds by the scripts in `scripts/` (`reconstruct-avatars.py`, `export-avatars.ts`).
- **The [fitted cast](src/client/render/avatar/avatar-cast.ts)** uses procedural geometry and surface patterns from the [Blender scripts](scripts/character/). The [chooser sheet](art/characters/ui/fitted-portraits.webp) contains [renders of those models](scripts/bake-portraits.ts). Illustrated fallback portraits come from the projection textures. The [illustrated outfit cards](art/characters/ui/wardrobe.webp) use crops of the archived turnaround sheets. The [outfit, hairstyle and item pictures](scripts/outfit-cards.ts) render the fitted and illustrated models with their wardrobe layers. The [dressing room](art/characters/ui/mirror.svg) and its furniture use original SVG drawings.
- **[Linnea](scripts/character/linnea.py)** has an original face, hairstyle and camera pin. Linnea’s fallback sheets and chooser picture use renders of her fitted models.
- **The [Mira study](docs/development.md#review-generated-mira)** uses procedural geometry and vertex colors from [Blender scripts](scripts/character/). The [face drawing](art/characters/concepts/mira-study-face.svg) redraws Mira’s features in vector paths from her [turnaround](art/characters/archive/illustrated/mira-turnaround.png). The generator uses the [PNG export](art/characters/concepts/mira-study-face.png) for the eyes and skin. Fabric folds in the [detail image](art/characters/meshes/mira-study-detail.webp) come from the turnaround. The [garment geometry](scripts/character/promenade.py) and [fabric patterns](scripts/character/detail.py) come from code.
- **[Seed Faire](docs/development.md#review-generated-mei)** uses the [illustrated Mei sheet](art/characters/archive/illustrated/mei-personal-turnaround.png) as a visual reference. The face, hairstyle, garment meshes and surface patterns come from Blender scripts.
- **Creatures, terrain, scenery, the opening film, and the map** are drawn by code in `src/`. The GLB files under `art/creatures/` are exports of those code models.
- **Sound** is synthesized at runtime with Web Audio. Mythmeadow ships no sampled audio, video, or font files.

## Third-party software

Mythmeadow depends on the packages locked in `bun.lock`. Each keeps its own license. Most are MIT, Apache-2.0, BSD or ISC. Lightning CSS and its native bindings are MPL-2.0. Distributions must keep the license and notice files of the components they ship, for example Playwright's `ThirdPartyNotices`, TypeScript's `NOTICE`, and Vite's and Rolldown's bundled licenses.

The game server publishes the notices for third-party code in the browser build at `/third-party-notices.md`. [`build-browser.ts`](src/server/build-browser.ts) assembles them from Vite's licence report and the sources that report omits: Vite's preload helpers, Rolldown's runtime, Box3D, and the [Rust libraries](src/server/notices/rust-physics-kernels.md) in Shallot's physics kernels.

Mythmeadow uses the published [Shallot](https://github.com/dylanebert/shallot) prerelease (MIT). Its [room host patch](patches/shallot-room-host.patch) carries forward the [room limit from the former fork](https://github.com/larsboes/shallot/commit/72d11ef83f80e760bb630f30f0a5a57e036871da). Shallot embeds physics kernels derived from Box3D and bundles crate notices for Box3D, Draco, Basis Universal, and zstd. Keep its `LICENSE`, `LICENSE-BOX3D`, and those notices with distributions. The container image adds Bun and Debian packages under their own licenses. [Releases](docs/releases.md#before-a-public-release)
