# Release a friends build

A release is a tested Git tag deployed to a stable HTTPS game URL. **Send players the game URL or a farm invite, not the GitHub release.** See [hosting](hosting.md) for the host’s install, backup, and upgrade options.

1. Review what will ship, including art and data. Keep local databases, environment files, and screenshots out of the release. From a clean checkout of the intended commit, install the lockfile and run the checks:

   ```sh
   bun install --frozen-lockfile && bun run check && bun run test:e2e
   ```

   Wait for the [Checks workflow](../.github/workflows/check.yml) on that commit too. Then run the [deployment smoke test](../.github/workflows/deploy-smoke.yml), which builds and starts the Compose image: `gh workflow run deploy-smoke.yml --ref main`. It starts by itself only when an image input changes.
2. Pick the next version by [the rules below](#versions-and-tags). On a release branch, rename **Unreleased** in [CHANGELOG.md](../CHANGELOG.md) to that version with today's date, add a new empty **Unreleased** section, update the compare links and set `version` in [package.json](../package.json). Merge that pull request.
3. Tag the merge commit on `main` after its Checks workflow passes. If other changes merged after step 1, run step 1 again on this commit. Then draft a pre-release on GitHub with the changelog section as its notes. For example, with the GitHub CLI:

   ```sh
   tag="v$(bun -p "require('./package.json').version")"
   notes=$(awk -v v="${tag#v}" '/^## \[/{p=index($0, "[" v "]")>0; next} /^\[[^]]*\]: /{p=0} p' CHANGELOG.md)
   [ -n "$notes" ] &&
     git tag -a "$tag" -m "Mythmeadow $tag" &&
     git push origin "$tag" &&
     gh release create "$tag" --verify-tag --draft --prerelease --title "Mythmeadow $tag" --notes "$notes"
   ```

   Add known issues to the notes. Don’t move an existing release tag; cut a new one for fixes.
4. Skip this step for a public release until [the executables have their notices](project/release/readiness.md#executables). Attach the game executables: run the [release bundles workflow](../.github/workflows/release-bundles.yml) against the tag, for example `gh workflow run release-bundles.yml --ref "$tag"`. It runs the checks, builds one executable each for Linux x64 and arm64, macOS on Apple silicon and Windows x64, starts the Linux one, and uploads them with `SHA256SUMS`. Before you share a platform, start its executable on that platform once; CI starts only the Linux one.
5. Deploy the tagged checkout and run the [HTTPS and save checks](hosting.md#verify-before-sharing) before publishing the release notes or inviting the group.

## Versions and tags

Mythmeadow uses [Semantic Versioning](https://semver.org/) with annotated tags named `vMAJOR.MINOR.PATCH`. Before 1.0:

| Change | Bump | Example |
| --- | --- | --- |
| New chapters, districts, mechanics or a save migration | Minor | `v0.1.0` → `v0.2.0` |
| Fixes and art polish that keep saves as they are | Patch | `v0.2.0` → `v0.2.1` |
| A build for testers before a minor release | Pre-release suffix | `v0.2.0-rc.1` |

Every release must load the saves of the previous release. `1.0.0` is the first stable release. After it, a change that drops support for older saves needs a new major version.

The [repository rules test](../src/tests/repo-rules.test.ts) checks that the newest version in [CHANGELOG.md](../CHANGELOG.md) matches `version` in `package.json`. Tags are permanent. To withdraw a release, delete the GitHub release, keep the tag, and say so in the changelog entry of the next version.

## What may ship

Mythmeadow's code is under the [MPL-2.0](../LICENSE), its art under [CC BY-NC-SA 4.0](../LICENSE-ART.md), and its name is reserved ([TRADEMARKS.md](../TRADEMARKS.md)). [NOTICE.md](../NOTICE.md) records how the art was made.

| Rule | What it covers |
| --- | --- |
| Name | "Mythmeadow" is a working title without professional clearance ([name](project/release/readiness.md#name)). Clear it before a commercial release. |
| Assets | Any new art records its source in [Prompts.md](../art/characters/archive/illustrated/Prompts.md) or [NOTICE.md](../NOTICE.md). Keep creature names, silhouettes, and presentation original; do not use franchise branding, recognizable character depictions, art, sounds, or copied text. |
| Distribution | The tree and its history contain only approved files, notices, and data, with no local saves or credentials. |

General farming, creature training, and venue mechanics are not the same as copying their expression. The [U.S. Copyright Office](https://www.copyright.gov/register/tx-games.html) separates game methods from protected art and writing. [USPTO guidance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks) covers similar marks as well as exact matches. Neither is a clearance verdict.

### Browser and image contents

Check assets reachable from the shipped browser bundle as well as assets in the source tree. Generated meshes, detail textures, portrait atlases, and look cards inherit the rights questions of their source images. Record the original inputs and creator permission before including any reference-derived chain.

The [Compose smoke test](../deploy/smoke-compose.sh) checks that the image contains only the runtime art files under `/app/art`, including the WebP textures and portraits, the avatar mesh modules with their detail textures, and the character recipes the cast imports. The image installs the production dependency tree and clears Bun’s download cache in the install layer. An exact Shallot package can contain example assets and fixtures beyond the engine code Mythmeadow imports. Inventory the actual image, including the Bun binary and operating-system layers, and retain notices and required source or relinking materials for every distributed component. A browser or source inventory covers a different set of files.

The same smoke test verifies the saved config digest and checks the platform and ordered uncompressed layers against Docker’s inspected image. The report counts whiteouts and retained payloads by layer and lists overwritten or deleted app and Bun cache paths that still ship in the image. The merged filesystem section includes Debian and application packages and file hashes or link targets for the Bun binary, application source, art, dependency media, WebAssembly, and notices. The asset inventory includes model buffers, texture containers and font atlases. Run `MYTHMEADOW_IMAGE_INVENTORY=1 sh deploy/smoke-compose.sh` with Python 3.11 or newer to reproduce both inventories locally. Record the registry digest if the image is published.
