# Release a friends build

A release is a tested Git tag deployed to a stable HTTPS game URL. **Send players the game URL or a farm invite, not the GitHub release.** Keep the repo, releases, and any registry image private. Friends don’t need access to any of them. See [hosting](hosting.md) for the host’s install, backup, and upgrade options.

1. Review what will ship, including art and data. Keep local databases, environment files, and screenshots out of the release. From a clean checkout of the intended commit, install the lockfile and run the checks:

   ```sh
   bun install --frozen-lockfile && bun run check && bun run test:e2e
   ```

   Wait for the [Checks workflow](../.github/workflows/check.yml) on that commit too. Then run the [deployment smoke test](../.github/workflows/deploy-smoke.yml), which builds and starts the Compose image: `gh workflow run deploy-smoke.yml --ref main`. It starts by itself only when an image input changes.
2. Pick the next version by [the rules below](#versions-and-tags). On a release branch, rename **Unreleased** in [CHANGELOG.md](../CHANGELOG.md) to that version with today's date, add a new empty **Unreleased** section, update the compare links and set `version` in [package.json](../package.json). Merge that pull request.
3. Tag the merge commit on `main` after its Checks workflow passes. If other changes merged after step 1, run step 1 again on this commit. Then draft a pre-release in the private GitHub repo with the changelog section as its notes. For example, with the GitHub CLI:

   ```sh
   tag="v$(bun -p "require('./package.json').version")"
   notes=$(awk -v v="${tag#v}" '/^## \[/{p=index($0, "[" v "]")>0; next} /^\[[^]]*\]: /{p=0} p' CHANGELOG.md)
   [ -n "$notes" ] &&
     git tag -a "$tag" -m "Mythmeadow $tag" &&
     git push origin "$tag" &&
     gh release create "$tag" --verify-tag --draft --prerelease --title "Mythmeadow $tag" --notes "$notes"
   ```

   Add known issues to the notes. Don’t move an existing release tag; cut a new one for fixes.
4. Attach the game executables: run the [release bundles workflow](../.github/workflows/release-bundles.yml) against the tag, for example `gh workflow run release-bundles.yml --ref "$tag"`. It runs the checks, builds one executable each for Linux x64 and arm64, macOS on Apple silicon and Windows x64, starts the Linux one, and uploads them with `SHA256SUMS`. Before you share a platform, start its executable on that platform once; CI starts only the Linux one.
5. If a host needs a prebuilt image, follow the optional step below. Deploy the tagged checkout or image and run the [HTTPS and save checks](hosting.md#verify-before-sharing) before publishing the release notes or inviting the group.

## Versions and tags

Mythmeadow uses [Semantic Versioning](https://semver.org/) with annotated tags named `vMAJOR.MINOR.PATCH`. Before 1.0:

| Change | Bump | Example |
| --- | --- | --- |
| New chapters, districts, mechanics or a save migration | Minor | `v0.1.0` → `v0.2.0` |
| Fixes and art polish that keep saves as they are | Patch | `v0.2.0` → `v0.2.1` |
| A build for testers before a minor release | Pre-release suffix | `v0.2.0-rc.1` |

Every release must load the saves of the previous release. `1.0.0` is the first public release. After it, a change that drops support for older saves needs a new major version.

The [repository rules test](../src/tests/repo-rules.test.ts) checks that the newest version in [CHANGELOG.md](../CHANGELOG.md) matches `version` in `package.json`. Tags are permanent. To withdraw a release, delete the GitHub release, keep the tag, and say so in the changelog entry of the next version.

## Before a public release

Mythmeadow's code is under the [MPL-2.0](../LICENSE), its art under [CC BY-NC-SA 4.0](../LICENSE-ART.md), and its name is reserved ([TRADEMARKS.md](../TRADEMARKS.md)). All contributions so far come from the copyright holder, so no other permission is needed. [NOTICE.md](../NOTICE.md) records how the art was made.

Keep the repository and registry private until these gates are clear:

| Gate | What must be cleared |
| --- | --- |
| Name | Check "Mythmeadow" against similar marks in the launch markets, for online game services (Nice class 41) and game software (class 9). |
| Assets | Any new art records its source in [Prompts.md](../art/characters/archive/illustrated/Prompts.md) or [NOTICE.md](../NOTICE.md). Keep creature names, silhouettes, and presentation original; do not use franchise branding, recognizable character depictions, art, sounds, or copied text. |
| Distribution | The public tree and its history contain only approved files, notices, and data, with no local saves or credentials. |

General farming, creature training, and venue mechanics are not the same as copying their expression. The [U.S. Copyright Office](https://www.copyright.gov/register/tx-games.html) separates game methods from protected art and writing. [USPTO guidance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks) covers similar marks as well as exact matches. Neither is a clearance verdict.

### Publish the public repository

The repository goes public with its history. No private repository stays beside it. [Release readiness](project/release/readiness.md) lists what must be closed first. A force-push does not clean an existing GitHub repository: its pull request refs keep old commits reachable. So the cleaned history goes to a new repository.

1. Merge or close every open branch and worktree. Run `bun run status` and require no other worktree. Before publication, stop and deregister private runners and remove `CI_RUNS_ON`. Verify that **Settings → Actions → Runners** lists no self-hosted runner. Workflow conditions alone cannot protect a connected runner from a modified workflow.
2. Take a backup: `git clone --mirror` the GitHub repository into a dated folder outside the checkout. Check that `git -C <backup> fsck` passes and that its `git rev-list --all --count` matches the original.
3. Rewrite a fresh mirror clone with [git filter-repo](https://github.com/newren/git-filter-repo). Remove the old vault folders, the deleted project archive, the whiteboard sources, the asset provenance note and the superseded binaries of both Mira chains ([release readiness](project/release/readiness.md)) from every commit. Replace third-party game, character and region names in old blobs with `--replace-text`. Commit authors stay as they are.
4. Check the rewritten history before you push. Each search must return no matches (exit 1). Stop on a match or a command error. The bracketed letters keep the pattern from matching this page:

   ```sh
   git log --all -p | grep -n -i -E '<third-party names>'
   git log --all --name-only --format= | sort -u | grep -E '\.(sqlite|env)$|(^|/)\.env'
   ```

   Then run `gitleaks git --redact .` and require exit 0. Matches inside base64 mesh data or binary `.mesh` files are not names; review them by path. Compare the old and the new `main` trees with `git diff`. The diff must show only the removed paths.
5. Create the new repository, push every branch and tag, and turn on private vulnerability reporting ([SECURITY.md](../SECURITY.md)). Transfer the open issues from the old repository. Closed pull requests do not move.
6. Delete the old repository only after a maintainer confirms the new one. The deletion is irreversible.

### Browser and image contents

Check assets reachable from the shipped browser bundle as well as assets in the source tree. Generated meshes, projection textures, portrait atlases, and illustrated look cards inherit the rights questions of their source images. Record the original inputs and creator permission before including any reference-derived chain.

The [Compose smoke test](../deploy/smoke-compose.sh) checks that the image contains only the runtime art files under `/app/art`, including the WebP textures and portraits, the avatar mesh modules with their detail textures, and the character recipes the cast imports. The image installs the production dependency tree and clears Bun’s download cache in the install layer. An exact Shallot package can contain example assets and fixtures beyond the engine code Mythmeadow imports. Inventory the actual image, including the Bun binary and operating-system layers, and retain notices and required source or relinking materials for every distributed component. A browser or source inventory covers a different set of files.

The same smoke test verifies the saved config digest and checks the platform and ordered uncompressed layers against Docker’s inspected image. The report counts whiteouts and retained payloads by layer and lists overwritten or deleted app and Bun cache paths that still ship in the image. The merged filesystem section includes Debian and application packages and file hashes or link targets for the Bun binary, application source, art, dependency media, WebAssembly, and notices. The asset inventory includes model buffers, texture containers and font atlases. Run `MYTHMEADOW_IMAGE_INVENTORY=1 sh deploy/smoke-compose.sh` with Python 3.11 or newer to reproduce both inventories locally. Record the registry digest if the image is published.

## Optional private Docker image

Run [Publish private server image](../.github/workflows/publish-image.yml) manually against the release tag (`gh workflow run publish-image.yml --ref "$tag"`). The workflow requires a private repository, builds and starts the image to check it, and pushes the Linux amd64 variant to GitHub Container Registry using the workflow token. It does not deploy a server or create a GitHub release. There is no `latest` tag.

Before the first run, check the registry package name isn’t already public. New packages default to private; keep that setting and grant pull access only to intended hosts. Don’t dispatch a second push for an already published tag. After publishing, verify the package visibility and test a pull from the intended host. Attach the tagged `compose.yaml` to the private GitHub release and list the exact image tag in its notes. Hosts can then follow [the pull instructions](hosting.md#pull-a-private-release-image) without needing a clone.
