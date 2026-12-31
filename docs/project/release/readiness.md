# Release readiness

This note holds what is still open for distribution beyond the public source: the name, the container image and the field guide. [What may ship](../../releases.md#what-may-ship) owns the licences and the rules.

The public tree keeps the developer tooling: scripts, tests, the e2e suite, avatar tooling, the [verification guides](../../checks) and all of `docs/`. Build artifacts stay out of the repository. A public game URL distributes the browser assets too.

## Name

Mythmeadow is published as a working title, not a cleared mark. A later rename stays possible. Professional clearance in Nice classes 9 (game software) and 41 (online game services) is open, and so is a domain.

- A TMview "contains" search on 2026-12-15, all offices and classes, found no record for MYTHMEADOW, MYTHMEAD or MEADOWMYTH. The near mark MYTHIC MEADOW MATCH (USPTO, class 9) is terminated. TMview is not an official register and has no legal effect. Phonetic and similar-mark searches and WIPO Madrid Monitor are not checked. [TMview](https://www.tmdn.org/tmview/) · [USPTO clearance guidance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks)
- A `whois` check on 2026-12-15 showed `mythmeadow.game`, `mythmeadow.io` and `mythmeadow.de` free. `mythmeadow.com` belongs to another party. No domain is registered for the project.

## Art

A review of the generation logs on 2026-12-03 settled the inputs of the generated art:

- **Mira's Autumn outfit.** The only reference image was a screenshot of the game's own dressing-room preview of Mira.
- **Base turnarounds and dialogue portraits.** Text-only prompts, no reference image.
- **Contributors.** All files come from the copyright holder.

[Prompts.md](../../../art/characters/archive/illustrated/Prompts.md) keeps the prompts. The source turnarounds carry C2PA manifests that name the image generator. [NOTICE.md](../../../NOTICE.md) records how the art was made.

## Container image

Decide these before a release includes a prebuilt server image. The source and an image that a host builds do not need them. Preparing the corresponding source and any relinking materials for Bun is still open.

**Optional peers.** The image installs Playwright through Shallot's optional peer. It brings dashboard logos with separate rights and a Codicons font without its attribution. Two Shallot fixtures reference Cesium trademark terms that the package does not include. Shallot's AgX source and a few sample images also need clearance. [Dependency files in the assembled image](dependency-notices.md#dependency-files-in-the-assembled-image--2026-12-03)

| Option | Consequence |
| --- | --- |
| Omit peers from the production image | Recommended. A frozen install with `--production --omit peer` removed Playwright, Playwright Core, `@typegpu/color` and `@typegpu/noise`, kept both Linux native bindings and served identical browser artifacts. Keep Playwright in the development toolchain and verify the assembled Linux image. |
| Keep the current package set | The image inputs stay as they are. Clear the dashboard logos and add the Codicons attribution before you share the image. |

**Debian base.** The Linux amd64 image contains Debian packages below published fixes. Debian has not assigned an urgency. Game reachability is unverified. The `shadow` match concerns `uidmap` helpers, which the image does not contain. [Debian archive keys](https://ftp-master.debian.org/keys.html) · [uidmap contents](https://packages.debian.org/trixie/amd64/uidmap/filelist)

| Debian source | Installed | Published fix | Advisory |
| --- | --- | --- | --- |
| glibc | `2.41-12+deb13u4` | `2.41-12+deb13u5` | [tracker](https://security-tracker.debian.org/tracker/source-package/glibc) |
| libzstd | `1.5.7+dfsg-1` | `1.5.7+dfsg-1+deb13u1` | [DSA-6657-1](https://security-tracker.debian.org/tracker/DSA-6657-1) |
| zlib | `1:1.3.dfsg+really1.3.1-1` | `1:1.3.dfsg+really1.3.1-1+deb13u1` | [DSA-6613-1](https://security-tracker.debian.org/tracker/DSA-6613-1) |
| shadow | `1:4.17.4-2` | `1:4.17.4-2+deb13u1` | [DSA-6661-1](https://security-tracker.debian.org/tracker/DSA-6661-1) |

| Option | Consequence |
| --- | --- |
| Pin the Debian fixes on the current Bun base | Recommended for a friends image. Patch glibc, zlib and zstd and verify Linux Compose. The inherited layers still carry the older files. |
| Rebase on patched Debian and pin the same Bun executable | The image no longer ships the older Debian files. Verify the new base, the exact Bun archive and startup, then inventory the layers. The current `debian:trixie-slim` already has the glibc and zlib fixes but not the zstd fix. |
| Wait for a refreshed official Bun image | Keep the current image for local tests. Check the new digest and its installed packages when it arrives. |

**Bun's own libraries.** Bun bundles its own zstd and zlib-ng, so a Debian update leaves them in place. [Compression libraries bundled into Bun](dependency-notices.md#compression-libraries-bundled-into-bun--2026-12-03)

## Executables

Do not attach executables to a public release yet. `bun run bundle` compiles the game into Bun, which statically links LGPL libraries (JavaScriptCore/WebKit and TinyCC) and about 25 others ([Bun's list](https://github.com/oven-sh/bun/blob/bun-v1.4.5/LICENSE.md)). A downloaded file must come with their licence texts, a source link and a way to relink. The [release bundles workflow](../../../.github/workflows/release-bundles.yml) uploads none of that. Add a notice file to `bun run bundle` and the workflow first. An executable that a player builds from the source stays on their own machine and needs nothing.

## Field guide

The [field guide](../../checks/site.md) builds locally. [#3](https://github.com/larsboes/mythmeadow/issues/3) tracks publication on [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Publication needs maintainer approval.

- Keep the game and site builds independent.
- Test deep links and images under the [project base path](https://svelte.dev/docs/kit/adapter-static), `/mythmeadow`.
- Check narrow layouts, keyboard navigation and network requests against the built site.
- Pages serves static files only. The [room server](../../hosting.md) needs its own host. Offer **Play together** only when a working host exists.

## Friends hosting

Follow [HTTPS for remote players](../../hosting.md#https-for-remote-players) and [Verify before sharing](../../hosting.md#verify-before-sharing). Still open: a rehearsal of the chosen host's TLS, access control, and backup and restore, with a farm owner and a guest on separate networks. If the optional Gemini writer is on, also check its quota and spending limit.

## Licences

The code licence, the art licence and the name reservation are in [What may ship](../../releases.md#what-may-ship). [Dependency notices](dependency-notices.md) records the licence of every locked package. The game server publishes the third-party notices for the browser build ([NOTICE.md](../../../NOTICE.md)).
