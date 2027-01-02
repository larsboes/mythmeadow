#!/bin/sh
# Verify the production image without touching a running game or its volume.
set -eu
cd "$(dirname "$0")/.."

project="mythmeadow-smoke-$$"
# The publisher passes its release tag and needs the verified image after this script exits.
remove_image=no
if [ -z "${MYTHMEADOW_IMAGE:-}" ]; then
    MYTHMEADOW_IMAGE="$project:local"
    remove_image=yes
fi
export MYTHMEADOW_IMAGE MYTHMEADOW_HOST_PORT=0

compose() { docker compose -p "$project" "$@"; }

cleanup() {
    status=$?
    if [ "$status" -ne 0 ]; then compose logs --no-color || :; fi
    compose down --volumes
    if [ "$remove_image" = yes ]; then docker image rm "$MYTHMEADOW_IMAGE" >/dev/null 2>&1 || :; fi
}
trap cleanup EXIT

compose up -d --build --wait
address=$(compose port game 3010)
curl -fsS "http://$address/" -o /dev/null

# Test the image contents independently of Docker's build-context patterns.
set -- art/characters/*.json art/characters/meshes/mira-shoes.mesh art/characters/meshes/mira-shoes.ts art/characters/meshes/*.webp art/characters/parts/garments/*/*.garment art/characters/parts/looks/*.paint art/characters/parts/looks/*.ts art/characters/parts/own/*/*.part art/characters/ui/*.svg art/characters/ui/*.webp art/dialogue/*.webp
expected_art=$(printf '%s\n' "$@" | LC_ALL=C sort)
image_art=$(compose exec -T game find art ! -type d -print)
image_art=$(printf '%s\n' "$image_art" | LC_ALL=C sort)
if [ "$image_art" != "$expected_art" ]; then
    printf '%s\n' 'Container art differs from the runtime asset set.' >&2
    exit 1
fi

printf 'Compose served the game at %s\n' "$address"
printf 'Compose verified %s runtime art files\n' "$#"

if [ "${MYTHMEADOW_IMAGE_INVENTORY:-0}" = 1 ]; then
    python3 deploy/image-inventory.py "$MYTHMEADOW_IMAGE"
fi
