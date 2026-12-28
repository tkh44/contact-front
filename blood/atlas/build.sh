#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export GAME="$(cd ../.. && pwd)" BLOOD_CALLS=off
web="${BLOOD_WEB_DIR:-$HOME/github/blood-web}"
revision=c5a040364734a80a847bca44cd63f6c66fcfdd15
[[ $(git -C "$web" rev-parse HEAD) == "$revision" ]] || { echo "Expected blood-web $revision" >&2; exit 1; }
[[ $(blood --version) == 'blood 0.0.25'* ]] || { echo 'Expected Blood 0.0.25' >&2; exit 1; }
# Keep the independent web workspace and compiler store out of the sight package.
tmp=$(mktemp -d)
export BLOOD_DB="$tmp/store"
site="$tmp/site"
mkdir -p "$site"/{app,dist,.blood-web/pkg,.blood-web/js}
git -C "$web" archive "$revision" pkg/web js/blood-dom.min.js examples/counter/counter.blood LICENSE | tar -x -C "$site/.blood-web"
cp workspace.blood.in "$site/workspace.blood"
cp package.blood.in "$site/app/package.blood"
cp generate.cjs build.cjs view.blood.in "$site/"
cd "$site"
git init -q
node generate.cjs
node build.cjs
blood test --engine native app/atlas.blood
blood check
blood lint
blood build atlas.root --emit cdylib --target wasm32-unknown-unknown --opt z -o dist/atlas.wasm
cp dist/* "$GAME/guide/terrain/"
