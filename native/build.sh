#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .scratch/{proof,build,bake}
node native/tests/reference.mjs >.scratch/proof/routes.log
if [[ ${1:-} = --bake ]]; then
 python3 native/art/materials.py
 blender -b --factory-startup --python-exit-code 1 -P native/art/lantern.py --
 bash native/art/icon.sh
 for role in keeper enemy mantle; do
  blender -b --factory-startup --python-exit-code 1 -P native/art/cast.py -- "$role"
 done
 blender -b --factory-startup --python-exit-code 1 -P native/art/court.py --
 python3 native/art/finish.py
 python3 native/art/pack.py keeper enemy mantle
 python3 native/art/seal.py
else
 mkdir -p .scratch/package
 rsync -a --delete native/assets/ .scratch/package/
fi
(cd .scratch/package && shasum -a 256 -c inventory.txt)
cmp .scratch/proof/court.txt .scratch/package/court.txt
node native/tests/atlas.mjs keeper enemy mantle
build=.scratch/build/game
cmake -S native -B "$build" -DCMAKE_BUILD_TYPE=Release
cmake --build "$build" -j 8
ctest --test-dir "$build" --output-on-failure
app="$build/Gloamvault.app"
resources="$app/Contents/Resources"
mkdir -p "$resources/Vault"
rsync -a --delete .scratch/package/ "$resources/Vault/"
cp native/engine/LICENSE.md "$resources/DevilutionX-License.md"
cp native/NOTICE.txt "$resources/"
cp native/PNG-License.txt native/SDL-License.txt "$resources/"
if [[ ${1:-} = --bake ]]; then
 cp .scratch/bake/Gloamvault.icns "$resources/"
else
 cp native/Gloamvault.icns "$resources/"
fi
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
otool -L "$app/Contents/MacOS/Gloamvault" >.scratch/proof/linked.txt
if grep -E 'homebrew|/Users/' .scratch/proof/linked.txt; then exit 1; fi
echo "$PWD/$app"
