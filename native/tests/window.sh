#!/bin/bash
# Exercise the actual SDL event queue and the packaged Metal renderer.
set -euo pipefail
cd "$(dirname "$0")/../.."
app=${1:-.scratch/build/game/Gloamvault.app}
bin="$app/Contents/MacOS/Gloamvault"
for path in hunt retry; do
    log=.scratch/proof/$path-window.log
    "$bin" --hidden --fast --size 1280 800 --commands "native/tests/$path.input" --frames 1300 >"$log" 2>&1
    grep 'ward-break' "$log"
    grep 'relight-altar' "$log"
    grep 'restored=1 lost=0' "$log"
    if [[ $path = retry ]]; then
        grep 'fall-hero' "$log"
        [[ $(grep -c 'Encounter seed' "$log") = 2 ]]
    fi
done
