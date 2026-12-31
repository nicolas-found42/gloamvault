#!/bin/bash
# Convert the Cycles master to all standard and Retina icon representations.
set -euo pipefail
cd "$(dirname "$0")/../.."
icons=.scratch/bake/Gloamvault.iconset
mkdir -p "$icons"
for n in 16 32 128 256 512; do
  for scale in 1 2; do
    suffix=""
    if [[ $scale = 2 ]]; then suffix=@2x; fi
    px=$((n*scale))
    sips -z "$px" "$px" .scratch/bake/lantern.png --out "$icons/icon_${n}x${n}$suffix.png" >/dev/null
  done
done
iconutil --convert icns "$icons" -o .scratch/bake/Gloamvault.icns
