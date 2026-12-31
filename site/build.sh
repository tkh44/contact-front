#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
site=$PWD
game=$(dirname "$site")
web=${BLOOD_WEB_DIR:-$HOME/github/blood-web}
revision=c5a040364734a80a847bca44cd63f6c66fcfdd15
export BLOOD_CALLS=off
[[ $(blood --version) == 'blood 0.0.25'* ]] || { echo 'Expected Blood 0.0.25' >&2; exit 1; }
mkdir -p target
if [[ ! -d "$web" ]]; then
  web="$site/target/blood-web"
  git init -q "$web"
  git -C "$web" fetch --depth 1 https://github.com/anomalyco/blood-web.git "$revision"
fi
# Isolate the compiler checkout and store. Archive the exact framework revision.
work=$(mktemp -d "$site/target/build.XXXXXXXX")
cleanup_site_build() {
  cd "$site"
  if [[ "$work" == "$site"/target/build.???????? ]]; then
    rm -rf -- "$work"
  fi
}
trap cleanup_site_build EXIT
mkdir -p "$work"/{.blood-web,target,dist/worker,dist/assets/play}
git init -q "$work"
git -C "$web" archive "$revision" pkg/web pkg/web_build js/blood-dom.min.js js/blood-worker.min.js LICENSE | tar -x -C "$work/.blood-web"
cp -r app builder worker workspace.blood "$work/"
export BLOOD_DB="$site/target/blood-store"
cd "$work"
cat "$game/guide/guide.css" builder/extra.css >target/guide.css
cp "$game/guide/terrain/atlas.wasm" target/
# Reuse the atlas styles and query adapter from its standalone fallback.
sed -n '/^<style>$/,/^<\/style>$/ { /^</!p; }' "$game/guide/terrain/index.html" >target/terrain.css
sed -n '/^<script>$/,/^<\/script>$/ { /^</!p; }' "$game/guide/terrain/index.html" >target/terrain.js
cat "$site/signal/terrain-links.js" >>target/terrain.js
blood test --engine native app/guide_tests.blood
blood test --engine native worker/worker_tests.blood
blood check
blood lint
blood build front_app.root -o target/page.wasm --emit cdylib --target wasm32-unknown-unknown --opt z
blood build front_worker.root -o dist/worker/server.wasm --emit cdylib --target wasm32-unknown-unknown --opt z
blood build front_site.main -o target/site-build
cp .blood-web/js/blood-worker.min.js dist/worker/blood-worker.js
cp "$site/worker-entry.js" dist/worker/index.js
# Keep game assets rooted at the existing origin.
npm --prefix "$game" run build:solo
for path in assets runtime src THREE-LICENSE.txt map-room campaign-endings _headers; do
  if [[ -e "$game/dist-solo/$path" ]]; then cp -r "$game/dist-solo/$path" dist/assets/; fi
done
sed 's|<head>|<head><base href="/">|' "$game/dist-solo/index.html" >dist/assets/play/index.html
mkdir -p dist/assets/guide/terrain dist/assets/docs/images
cp -r "$game/dist-solo/docs/images/field" dist/assets/docs/images/
cp "$game"/guide/*.webp dist/assets/guide/
cp "$game"/guide/terrain/*.png dist/assets/guide/terrain/
# Keep legacy game tabs and provide stable, shareable entry points for each.
for section in overview studio3d gallery textures maps engine audio; do
  mkdir -p "dist/assets/$section"
  sed "s/<body class=/<body data-initial-tab=\"$section\" class=/" dist/assets/play/index.html >"dist/assets/$section/index.html"
done
# Bundle only Three and the shared flight modules. The inspection route
# has no dependency on the game entry point, its save store or map data.
mkdir -p dist/assets/aircraft
cp "$game"/aircraft/{viewer.css,cover.webp,field.webp,impact.wav} dist/assets/aircraft/
"$game/node_modules/.bin/esbuild" "$game/aircraft/viewer.js" --bundle --format=esm --minify \
  --outfile=dist/assets/aircraft/viewer.js
sed '/<script type="importmap">/d' "$game/aircraft/index.html" >dist/assets/aircraft/index.html
mkdir -p dist/assets/studio/{clips,images}
cp "$game"/docs/images/{map-room,regional-atlas}.jpg dist/assets/studio/images/
cp "$game"/docs/images/campaign-endings.webp dist/assets/studio/images/
cp "$game"/docs/images/battles/{axle-escort,siversk-column,siversk-deployment,siversk-crossing,laurel-gristmill,orchard-patrol}.webp dist/assets/studio/images/
cp "$game"/docs/media/clips/{01_map_siversk_flyover,02_cc_deploy_los,03_boarding_mechanized,04_sculpted_squad_cover,05_living_battle_combat,06_studio_showcase}.mp4 dist/assets/studio/clips/
cp .blood-web/LICENSE dist/assets/blood-web-LICENSE.txt
./target/site-build
# Keep simulator fixtures, trial reports and development tools off the public host.
node "$game/src/mapLab/build.mjs" "$work/target/two-bells" --release
mkdir -p dist/assets/two-bells
cp target/two-bells/{index.html,battle.js} dist/assets/two-bells/
mkdir -p dist/assets/two-bells/plates
cp "$game"/src/mapLab/plates/*.{webp,svg} dist/assets/two-bells/plates/
cp "$site/signal/_redirects" dist/assets/
bash "$site/builder/films.sh" "$site" "$game"
(cd dist/assets && node "$site/signal/assemble.mjs")
if [[ -d "$site/dist" ]]; then mv "$site/dist" "$work/previous"; fi
mv dist "$site/dist"
cp target/build-manifest.json "$site/target/"
