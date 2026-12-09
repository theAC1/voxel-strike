#!/bin/bash
# Bildschirmfoto einer Szene aus szenen.js: tools/test/shot.sh <szene> [BxH]  ->  tools/test/.out/<szene>.png
D="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$D/.out"
sed "s/__SC__/$1/" "$D/szenen.js" > "$D/.out/sc_$1.js"
"$D/run.sh" "$D/.out/sc_$1.js" shot "$D/.out/$1.png" 6000 "${2:-1280,720}"
echo "$D/.out/$1.png"
