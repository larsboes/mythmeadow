#!/bin/sh
# Verify the production image without touching a running game or its volume.
set -eu
cd "$(dirname "$0")/.."

project="fablefurrow-smoke-$$"
# The publisher passes its release tag and needs the verified image after this script exits.
remove_image=no
if [ -z "${FABLEFURROW_IMAGE:-}" ]; then
    FABLEFURROW_IMAGE="$project:local"
    remove_image=yes
fi
export FABLEFURROW_IMAGE FABLEFURROW_HOST_PORT=0

compose() { docker compose -p "$project" "$@"; }

cleanup() {
    status=$?
    if [ "$status" -ne 0 ]; then compose logs --no-color || :; fi
    compose down --volumes
    if [ "$remove_image" = yes ]; then docker image rm "$FABLEFURROW_IMAGE" >/dev/null 2>&1 || :; fi
}
trap cleanup EXIT

compose up -d --build --wait
address=$(compose port game 3010)
curl -fsS "http://$address/" -o /dev/null
printf 'Compose served the game at %s\n' "$address"
