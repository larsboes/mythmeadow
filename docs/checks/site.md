---
paths: >-
  site/** scripts/site.ts src/tests/site.test.ts docs/playing.md docs/images/home-farm.webp CHANGELOG.md
  src/domain/{characters,species,zone,valley-map}.ts src/domain/regions/*.ts
  src/client/render/creature*.ts art/characters/ui/fitted-portraits.webp
gates:
  - site check
---

# Check the field guide

The [SvelteKit site](../../site/src/routes/+page.svelte) is a static guide. It does not host the game. It uses the project path [`/mythmeadow/`](../../site/vite.config.ts). Leave publishing off until the [release checks](../releases.md#before-a-public-release) pass and a maintainer approves it.

## Build and preview

From the repository root, install the [game dependencies](../../README.md#quick-start) without starting the game. Install the site's separate dependencies and Chromium once:

```sh
bun install --cwd site --frozen-lockfile --ignore-scripts
bun x --bun --no-install playwright install --only-shell chromium
```

1. Run `bun run site check` to generate the guide, check Svelte types, build and test the static output.
2. Run `bun run site:preview`. Open the printed address with a trailing slash, normally <http://127.0.0.1:4173/mythmeadow/>.
3. Inspect the map, first-day instructions and portraits. Compare the narrow and wide screenshots in `test-results/valley-guide/`.
4. Stop the preview with **Control-C**. After edits, rebuild with `bun run site` before restarting the preview.

## Content boundaries

[The generator](../../scripts/site.ts) takes the first two Waking Valley steps, released changelog highlights, district names, character roles and species from the game. It renders creatures with the game rasterizer. The portrait sheet and a crop of the [README screenshot](../images/home-farm.webp) supply the rest of the imagery. Review the crop after replacing that screenshot.

Keep the project's private notes, unpublished changes and saves out of the generated files. The [smoke test](../../site/smoke.ts) checks keyboard selection, anchor links, images and page width with JavaScript disabled. It rejects external requests. The local preview cannot verify public links, deployment or co-op.
