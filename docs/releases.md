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

## Optional private Docker image

Run [Publish private server image](../.github/workflows/publish-image.yml) manually against the release tag (`gh workflow run publish-image.yml --ref "$tag"`). The workflow requires a private repository, builds and starts the image to check it, and pushes the Linux amd64 variant to GitHub Container Registry using the workflow token. It does not deploy a server or create a GitHub release. There is no `latest` tag.

Before the first run, check the registry package name isn’t already public. New packages default to private; keep that setting and grant pull access only to intended hosts. Don’t dispatch a second push for an already published tag. After publishing, verify the package visibility and test a pull from the intended host. Attach the tagged `compose.yaml` to the private GitHub release and list the exact image tag in its notes. Hosts can then follow [the pull instructions](hosting.md#pull-a-private-release-image) without needing a clone.
