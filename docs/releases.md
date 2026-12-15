# Release a friends build

A release is a tested Git tag deployed to a stable HTTPS game URL. **Send players the game URL or a farm invite, not the GitHub release.** Keep the repo, releases, and any registry image private. Friends don’t need access to any of them. See [hosting](hosting.md) for the host’s install, backup, and upgrade options.

1. Review what will ship, including art and data. Keep local databases, environment files, and screenshots out of the release. From a clean checkout of the intended commit, install the lockfile and run the checks:

   ```sh
   bun install --frozen-lockfile && bun run check && bun run test:e2e
   ```

   Wait for the [Checks workflow](../.github/workflows/check.yml) on that commit too; it also builds and starts the Compose image.
2. Pick an unused version tag and draft a pre-release in the private GitHub repo. For example, with the GitHub CLI:

   ```sh
   tag=v0.1.0
   git tag -a "$tag" -m "Fablefurrow $tag" &&
     git push origin "$tag" &&
     gh release create "$tag" --verify-tag --draft --prerelease --generate-notes
   ```

   Edit the notes to describe player changes, known issues, and save compatibility. Don’t move an existing release tag; cut a new one for fixes.
3. If a host needs a prebuilt image, follow the optional step below. Deploy the tagged checkout or image and run the [HTTPS and save checks](hosting.md#verify-before-sharing) before publishing the private release notes or inviting the group.

## Before a public release

Fablefurrow's code is under the [MPL-2.0](../LICENSE), its art under [CC BY-NC-SA 4.0](../LICENSE-ART.md), and its name is reserved ([TRADEMARKS.md](../TRADEMARKS.md)). The owner is the only contributor so far, so no other permission is needed. [NOTICE.md](../NOTICE.md) records how the art was made.

Keep the repository and registry private until these gates are clear:

| Gate | What must be cleared |
| --- | --- |
| Name | Check "Fablefurrow" against similar marks in the launch markets, for online game services (Nice class 41) and game software (class 9). |
| Assets | Any new art records its source in [Prompts.md](../art/characters/archive/illustrated/Prompts.md) or [NOTICE.md](../NOTICE.md). Keep creature names, silhouettes, and presentation original; do not use franchise branding, recognizable character depictions, art, sounds, or copied text. |
| Distribution | The public tree and its history contain only approved files, notices, and data, with no local saves or credentials. |

General farming, creature training, and venue mechanics are not the same as copying their expression. The [U.S. Copyright Office](https://www.copyright.gov/register/tx-games.html) separates game methods from protected art and writing. [USPTO guidance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks) covers similar marks as well as exact matches. Neither is a clearance verdict.

### Publish the public repository

The public repository starts from a fresh history. Earlier commits stay in this private repository.

1. From a clean checkout of the release commit, export the tree into a new repository with one commit.:

   ```sh
   tag=v0.1.0
   out=$(mktemp -d) &&
     git archive "$tag" | tar -x -C "$out" &&
     git -C "$out" init -q -b main &&
     git -C "$out" add -A &&
     git -C "$out" commit -q -m "Publish Fablefurrow $tag"
   ```

2. Check the export before you push it. Each command must print nothing. The bracketed letters keep the pattern from matching this page:

   ```sh
   git -C "$out" grep -n -i -E '<third-party names>' -- . ':!art/characters/meshes' ':!Fablefurrow-Vault'
   git -C "$out" ls-files | grep -E '\.(sqlite|env)$|(^|/)\.env'
   ```

   Then run `gitleaks git` on `$out`. In `art/characters/meshes/`, matches inside the base64 mesh data are not names. The project vault is left out of the name check: its planning and provenance notes name the games that inspired Fablefurrow as history, not as game content.
3. Create the public repository, push `$out`, and turn on private vulnerability reporting ([SECURITY.md](../SECURITY.md)).

### Browser and image contents

Check assets reachable from the shipped browser bundle as well as assets in the source tree. Generated meshes, projection textures, portrait atlases, and illustrated look cards inherit the rights questions of their source images. Record the original inputs and creator permission before including any reference-derived chain.

The [Compose smoke test](../deploy/smoke-compose.sh) checks that the image contains only the runtime art files under `/app/art`, including the WebP textures and portraits, the avatar mesh modules with their detail textures, and the character recipes the cast imports. The image installs the production dependency tree and clears Bun’s download cache in the install layer. An exact Shallot package can contain example assets and fixtures beyond the engine code Fablefurrow imports. Inventory the actual image, including the Bun binary and operating-system layers, and retain notices and required source or relinking materials for every distributed component. A browser or source inventory covers a different set of files.

The Deployment smoke test verifies the saved config digest and checks the platform and ordered uncompressed layers against Docker’s inspected image. The report counts whiteouts and retained payloads by layer and lists overwritten or deleted app and Bun cache paths that still ship in the image. The merged filesystem section includes Debian and application packages and file hashes or link targets for the Bun binary, application source, art, dependency media, WebAssembly, and notices. The asset inventory includes model buffers, texture containers and font atlases. Run `FABLEFURROW_IMAGE_INVENTORY=1 sh deploy/smoke-compose.sh` with Python 3.11 or newer to reproduce both inventories locally. Record the registry digest if the image is published.

## Optional private Docker image

Run [Publish private server image](../.github/workflows/publish-image.yml) manually against the release tag (`gh workflow run publish-image.yml --ref "$tag"`). The workflow requires a private repository, builds and starts the image to check it, and pushes the Linux amd64 variant to GitHub Container Registry using the workflow token. It does not deploy a server or create a GitHub release. There is no `latest` tag.

Before the first run, check the registry package name isn’t already public. New packages default to private; keep that setting and grant pull access only to intended hosts. Don’t dispatch a second push for an already published tag. After publishing, verify the package visibility and test a pull from the intended host. Attach the tagged `compose.yaml` to the private GitHub release and list the exact image tag in its notes. Hosts can then follow [the pull instructions](hosting.md#pull-a-private-release-image) without needing a clone.
