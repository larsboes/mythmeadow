# Notices

Fablefurrow, copyright (c) 2026 Lars Boes and the Fablefurrow contributors. Code: [MPL-2.0](LICENSE). Art: [CC BY-NC-SA 4.0](LICENSE-ART.md). Name: [TRADEMARKS.md](TRADEMARKS.md).

## How the art was made

- **Character turnarounds and the dialogue portraits** were generated with OpenAI's image generator from written prompts. [Prompts.md](art/characters/concepts/Prompts.md) records the prompts. The base turnarounds and the dialogue portraits used text only. Later outfit sheets used earlier Fablefurrow sheets, or a screenshot of the game's own 3D dressing-room preview, as the only reference images. Some jurisdictions give weak or no copyright protection to generated images. The art license applies to the extent that rights exist.
- **Avatar meshes and projection textures** were made from those turnarounds by the scripts in `scripts/` (`reconstruct-avatars.py`, `export-avatars.ts`).
- **The character chooser portraits** are crops of the projection textures.
- **Creatures, terrain, scenery, the opening film, and the map** are drawn by code in `src/`. The GLB files under `art/creatures/` are exports of those code models.
- **Sound** is synthesized at runtime with Web Audio. Fablefurrow ships no sampled audio, video, or font files.

## Third-party software

Fablefurrow depends on the packages locked in `bun.lock`. Each keeps its own license. Most are MIT, Apache-2.0, BSD or ISC. Lightning CSS and its native bindings are MPL-2.0. Distributions must keep the license and notice files of the components they ship, for example Playwright's `ThirdPartyNotices`, TypeScript's `NOTICE`, and Vite's and Rolldown's bundled licenses.

The engine is a pinned fork of [Shallot](https://github.com/larsboes/shallot) (MIT) with a local patch in `patches/`. Shallot embeds physics kernels derived from Box3D and bundles crate notices for Box3D, Draco, Basis Universal, and zstd; keep its `LICENSE`, `LICENSE-BOX3D`, and those notices with any distribution. The container image adds Bun and Debian packages under their own licenses; see [Releases](docs/releases.md#before-a-public-release).
