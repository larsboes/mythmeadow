#!/bin/bash
# Finder starts commands outside the checkout. Use the same database and origin as bun run dev.
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -x ./dist/mythmeadow ]]; then
    echo "Build the game first: run bun run bundle in this folder." >&2
    exit 1
fi

url=http://127.0.0.1:3010/
echo "Keep this window open while playing. Press Control-C here to stop the server."
./dist/mythmeadow --port 3010 | while IFS= read -r line; do
    printf '%s\n' "$line"
    if [[ $line == "Mythmeadow is running at $url" ]]; then
        open "$url" || echo "Open $url in your browser."
    fi
done
