#!/usr/bin/env bash
set -euo pipefail
site=$1
# The Last Span and Down the West Prong are captures of 289c2ce.
# Air support is the studio recording from the aircraft release (427).
cp "$site"/films/{steel-span,west-prong,air-support}.mp4 dist/assets/studio/clips/
cp "$site"/films/{steel-span,west-prong,air-support}.jpg dist/assets/studio/images/
cp "$site"/films/{armor,terrain}.svg "$site"/builder/modeling/wire.webp dist/assets/studio/images/
cp "$site"/films/films.js dist/assets/studio/
