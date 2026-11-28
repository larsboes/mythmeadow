#!/bin/sh
# Run as the operator who owns the checkout. Only service registration uses sudo.
set -eu

fail() { printf '%s\n' "$*" >&2; exit 1; }

case "${1:-}" in
    -h|--help)
        printf '%s\n' 'Usage: sh deploy/install-linux.sh' \
            'From /opt/fablefurrow on a Linux systemd host, as the checkout owner.' \
            'Requires Bun, curl, and sudo. Does not configure HTTPS or restart an existing service.'
        exit 0
        ;;
    '') ;;
    *) fail 'Unknown option. Run sh deploy/install-linux.sh --help.' ;;
esac

if [ "$(uname -s)" != Linux ] || [ ! -d /run/systemd/system ]; then
    fail 'This installer needs a running Linux systemd host. Use Docker or run Bun directly instead.'
fi
[ "$(id -u)" != 0 ] || fail 'Run as the checkout owner without sudo; the script elevates only the system setup commands.'
cd "$(dirname "$0")/.."
[ "$(pwd -P)" = /opt/fablefurrow ] || fail 'Clone the repository into /opt/fablefurrow first (see docs/development.md).'
for command in bun curl sudo; do
    command -v "$command" >/dev/null || fail "$command is required. See docs/development.md."
done

unit=/etc/systemd/system/fablefurrow.service
runtime=/usr/local/bin/bun
if [ -e "$unit" ] && ! cmp -s deploy/fablefurrow.service "$unit"; then
    fail "Custom or older unit at $unit; review it against deploy/fablefurrow.service before installing."
fi

# Don't replace a shared system Bun. Install the operator's executable only if it is missing.
bun install --frozen-lockfile
if [ ! -e "$runtime" ]; then
    sudo install -m 0755 "$(command -v bun)" "$runtime"
fi
"$runtime" --no-env-file -e 'const { engines } = require("./package.json"); if (!Bun.semver.satisfies(Bun.version, engines.bun)) throw Error("Update the system Bun at /usr/local/bin/bun")'
if ! getent passwd fablefurrow >/dev/null; then
    sudo useradd --system --user-group --shell /usr/sbin/nologin fablefurrow
fi
sudo -u fablefurrow test -r node_modules/vite/package.json ||
    fail 'The fablefurrow service user cannot read this checkout or its installed dependencies.'
if [ ! -e "$unit" ]; then
    sudo install -m 0644 deploy/fablefurrow.service "$unit"
fi
sudo systemctl daemon-reload
sudo systemctl enable --now fablefurrow
if ! health=$(curl -fs --retry 30 --retry-delay 1 --retry-connrefused --max-time 2 http://127.0.0.1:3010/healthz) ||
    [ "$health" != ok ] || ! systemctl is-active --quiet fablefurrow; then
    fail 'The server is not ready. Run sudo journalctl -u fablefurrow -n 50 --no-pager.'
fi
printf '\n%s\n' 'Fablefurrow is ready on loopback. Configure HTTPS before inviting remote players.'
