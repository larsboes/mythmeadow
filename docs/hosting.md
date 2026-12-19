# Host Mythmeadow

**Players need a browser and a farm invite, not an install.** The host starts the game, creates a farm, and sends **Menu → Copy invite**. Friends open it, choose a character, and click **Join farm**. See the [playing guide](playing.md) for controls and saves.

| Where you’re playing | Use |
| --- | --- |
| Same Wi-Fi or Ethernet | An HTTPS server, for example one reached over Tailscale ([HTTPS](#https-for-remote-players)). [`bun run lan`](development.md#play-on-your-local-network) serves only the host. |
| A server with Docker | [Docker Compose](#docker-compose) |
| A Linux server without Docker | [The systemd installer](#linux-installer) or [manual setup](#manual-linux-setup) |
| Just testing the production server on your machine | [`bun run start`](development.md#run-the-game) |

For friends on other networks, set up [HTTPS](#https-for-remote-players) after starting the server. Bun builds and serves the browser bundle, hosts rooms over WebSocket, and writes saves to SQLite. There’s no separate build step, database service, or API key required. `MYTHMEADOW_MAX_ROOMS` caps open rooms plus unclaimed invite codes (see `defaultMaxRooms` in [`server.ts`](../src/server/server.ts)).

## Docker Compose

Clone the private repository with your usual GitHub access. To deploy a particular release, check out its tag before building. In the checkout:

```sh
docker compose up -d --build --wait
```

Open <http://127.0.0.1:3010> on the host, or proxy it over HTTPS. Compose publishes the port on loopback only. If it’s taken, set `MYTHMEADOW_HOST_PORT` for Compose and point your proxy to that port. Use `docker compose logs game` if startup fails. The `saves` volume is independent of the container. Keep the same Compose project name and **do not use `docker compose down --volumes` on a server with saves**.

### Pull a private release image

If a release has a prebuilt image, the host needs Docker and pull access to the private GitHub Container Registry package, but no source checkout or Bun. Put that release’s `compose.yaml` in a directory named `mythmeadow`. Sign in using [GitHub’s registry instructions](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry#authenticating-to-the-container-registry) and a Docker credential helper. Set the image to the exact tag listed in the release notes:

```sh
export MYTHMEADOW_IMAGE=ghcr.io/larsboes/mythmeadow:v0.2.0
docker compose pull game && docker compose up -d --no-build --wait
```

The published image is for Linux amd64. On ARM, build a native image from the checkout instead of forcing amd64 emulation; the startup build needs WebAssembly SIMD. Use the same working directory or explicit Compose project name on updates so your saves volume stays attached.

## Linux installer

On a Linux host running systemd, install Git, [Bun](https://bun.com/docs/installation), `curl`, and `sudo`. The minimum Bun version is `engines.bun` in [`package.json`](../package.json). Run as the normal login user with access to the private repo:

```sh
sudo install -d -o "$(id -un)" -m 0755 /opt/mythmeadow
git clone https://github.com/larsboes/mythmeadow.git /opt/mythmeadow
cd /opt/mythmeadow
sh deploy/install-linux.sh
```

For a release install, check out the desired tag before running the script. The [installer](../deploy/install-linux.sh) installs locked dependencies as your login user, registers the service with `sudo`, and waits for `/healthz`. It leaves proxy config and saves alone, won’t replace a different installed service unit or system Bun, and won’t restart an already active service. The service account only needs to read the checkout and dependencies; it doesn’t need GitHub credentials. The copy of Bun in `/usr/local/bin/bun` is the one the service uses.

### Manual Linux setup

Use the same checkout path and prerequisites. Run `bun install --frozen-lockfile` in the checkout. The [unit](../deploy/mythmeadow.service) expects Bun at `/usr/local/bin/bun`; if there’s no system copy, run `sudo install -m 0755 "$(command -v bun)" /usr/local/bin/bun`. Create the service account once and install the unit:

```sh
sudo useradd --system --user-group --shell /usr/sbin/nologin mythmeadow
sudo install -m 0644 deploy/mythmeadow.service /etc/systemd/system/mythmeadow.service
sudo systemctl daemon-reload
sudo systemctl enable --now mythmeadow
curl -fs --retry 30 --retry-delay 1 --retry-connrefused --max-time 2 http://127.0.0.1:3010/healthz
```

Expect `ok` when the bundle is ready. Check `sudo journalctl -u mythmeadow -n 50 --no-pager` if it doesn’t start. For [optional generated dialogue](development.md#optional-generated-dialogue), the unit reads `/etc/mythmeadow.env` if present; keep that file root-owned with mode `0600`.

## HTTPS for remote players

1. Point a DNS name at the host. If it already has an HTTPS reverse proxy, use that and forward both HTTP requests and WebSocket upgrades to the game. Keep the game port off the public internet.
2. Otherwise [install Caddy](https://caddyserver.com/docs/install), allow inbound TCP ports 80 and 443 for [automatic HTTPS](https://caddyserver.com/docs/automatic-https), and use [`deploy/Caddyfile`](../deploy/Caddyfile). For a shared proxy, merge the runtime logger’s filters into the existing global configuration and add the site block. Replace the example hostname. The template targets the published loopback port. If your proxy is another container, attach it to the game’s Docker network and use `game:3010` instead of loopback.
3. Set `MYTHMEADOW_PUBLIC_ORIGIN` to the external HTTPS origin without a trailing slash. Supply it to Compose from the host environment or set it in the server’s systemd environment. Preserve the original `Host` on both HTTP and WebSocket requests. Run `sudo caddy validate --config /etc/caddy/Caddyfile` before `sudo systemctl reload caddy`.
4. Require the friends VPN or access proxy to cover the page, `/rooms`, `/game`, `/api/cloud-save` and `/api/cohosts`. A farm code grants room admission. The access layer controls who can reach the server. Preserve the game’s `Authorization` header through the access layer so the cloud-save and co-host APIs can read the save key.
5. Omit request queries and authentication headers from both access and runtime logs at every proxy, CDN, or load balancer. The initial and resumed WebSocket requests carry short-lived room credentials or the owner’s save key. Keep SQLite and its backups private to the service account and any approved backup operator.

HTTP admission and cloud save requests have distinct peer and process budgets in [`request-policy.ts`](../src/server/request-policy.ts). A reverse proxy shares a peer budget through its connection to Bun. Apply a per-client quota and timeouts at the trusted access layer if the site is reachable from outside the VPN. Keep any credentials the access layer uses out of logs. Leave generated dialogue off unless the group agrees to send the scene and journal facts to Google. Supply the API key from the host secret store and restrict it to the Gemini service.

### Verify before sharing

1. From another network, run `bun run verify:live https://<your-domain>` in a checkout with its dependencies installed. It checks `/healthz` for `ok`. In two isolated headless Chromium profiles, it creates a disposable farm, joins it with the **Copy invite** link, checks that each player sees the other on the valley map, harvests the crop, then reloads and resumes with **Continue**. It fails on any 404 response or uncaught page error and exits non-zero. It needs a host with a WebGPU GPU. Each run leaves one unnamed farm in the server’s database, owned by a profile the command discards.
2. Ask one friend on a separate network to join with **Copy invite**, and check that you see each other move. The command runs both players from one machine, so it does not prove a second network path.
3. Have the owner walk to another district, then restart the service or recreate the container. Choose **Continue** and check that the owner returns to the saved location with their progress. Copy a new invite after restarting: the old room code is gone.
4. Test [co-host access](playing.md#co-op-and-saves) on a disposable farm. Have the owner leave and a friend reopen it with a co-host link. Ask the friend to move and disconnect. The owner must resume at the new location. Revoke the grant, then verify that the same link no longer opens the farm.
5. [Back up the farm](#backups-and-updates) and restore it to a disposable instance. Check both the owner’s **Continue** checkpoint and cloud profile. Keep the prior server version and its matching backup until the restore passes.

## Backups and updates

Keep the same public URL across releases so browsers retain their own profiles. Server backups don’t include browser-only progress. Back up before switching versions:

- **systemd:** Use `sqlite3 <db> ".backup <file>"` to a private location, not `cp` against a running WAL database. The unit uses `/var/lib/mythmeadow/mythmeadow.sqlite` (`MYTHMEADOW_DB`).
- **Compose:** Stop the game before archiving the volume. This also captures any SQLite sidecar files. Save the archive outside the checkout, with private permissions. The last command starts the current version again once the backup succeeds.

  ```sh
  docker compose stop game &&
    (umask 077; docker compose run --rm -T --no-deps game tar -C /var/lib/mythmeadow -czf - . > "$HOME/mythmeadow-saves-$(date +%Y%m%d-%H%M%S).tar.gz") &&
    docker compose start --wait game
  ```

A backup also contains the co-host grants that were active at the time. A restore can bring back a revoked link. Before reopening access, check the co-host list and revoke any grants that should no longer work.

Rehearse the rollback at a separate origin with a fresh browser profile. An older build can reject newer progress, such as a roster that includes a species introduced in a later release. Preserve the newer database and give the older build its matching pre-upgrade backup. Keep browser-only progress with a build that can read it.

Fetch and check out the desired [release tag](releases.md) (or set its exact registry image tag). For Compose, repeat the build or pull command above. For systemd, run `bun install --frozen-lockfile && sudo systemctl restart mythmeadow` from the checkout. Check `/healthz`, restore a cloud profile, and verify **Continue** in the rehearsal before switching the game service.

To restore a Compose archive, make the intended image available locally and stop the active game. Extract the archive into a **fresh project** instead of overwriting the existing volume. Replace the backup path and use an unused project name:

```sh
docker compose stop game &&
  docker compose -p mythmeadow-restore run --rm -T --no-deps game \
    tar -C /var/lib/mythmeadow -xzf - < /path/to/private/backup.tar.gz &&
  docker compose -p mythmeadow-restore up -d --no-build --wait
```

Verify **Continue** at the same game URL. If you keep the restored server, use that project name for subsequent upgrades. For a native restore, stop the service before switching `MYTHMEADOW_DB` to a service-owned copy of the backup, then start and verify.
