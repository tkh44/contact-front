# Orchard Vale lighting experiments

The scene worker skips a local light when its RGB contribution is zero or the fragment lies outside its finite range. Three.js already makes the contribution zero in both cases. The guard avoids doing attenuation and material work for those pixels. Active lights use the existing shading and shadows. The pool stays at four blast lights, four muzzle lights and three fire lights. The shader variant stays constant during combat.

The patch runs before worker materials compile. The main-thread fallback and separate model viewers keep stock shaders. If Three changes its lighting chunk, check the guard tests and re-run the comparison. The guard falls back to stock on an unrecognized loop or falloff expression.

## Reproduce

Build a local lab from a separate checkout. The lab flag applies only to the worker bundle. A normal build replaces this output. Use a separate process for the HTTP server.

```sh
npm run build:solo -- --lighting-lab
python -m http.server 4763 --bind 127.0.0.1 --directory dist-solo
```

Run these one at a time. Keep the machine idle. Capture performs readback and uses a fixed light, so it runs separately from the timing tests.

```sh
node scripts/qa/lighting-lab.cjs > /tmp/lighting-1080.jsonl
node scripts/qa/lighting-lab.cjs --720p --modes=stock,skip,skip,stock --runs=1
node scripts/qa/lighting-lab.cjs --capture=/tmp/orchard-lighting
```

The default is full-resolution 1080p, uncapped Chrome with Vulkan, two runs per mode. Add `--capped` to keep normal browser pacing. The JSON contains the adapter string under `gl.renderer`. Confirm it before comparing GPUs. Each run requires the scene worker, 900 simulation ticks, hash `0x02E15D19`, 1,198 tracers, 72 explosions and no interruptions. The test checks WebGL errors and all three camera views.

## Measurements

On Dec 31, 2026 we ran build dcc983a and the experimental lighting branch on a Ryzen 9 9950X3D workstation. These are uncapped render submissions, measured over 30 seconds per run. The 720p tests used its integrated Radeon GPU under Mesa. The discrete card ran at 1080p. Compare variants within each column. The normal player HUD and sound are outside the benchmark.

| Mode | Integrated FPS | Integrated p95 ms | RX 9070 XT FPS | RX p95 ms |
| --- | ---: | ---: | ---: | ---: |
| stock | 25.2, 25.5 | 41.8, 41.8 | 69.0, 69.4 | 16.0, 15.9 |
| skip | 30.3, 30.5 | 36.1, 36.2 | 69.6, 72.2 | 15.8, 15.2 |
| field | 31.1 | 35.3 | 71.2 | 15.7 |
| cascade | 27.1 | 40.0 | 70.9 | 15.5 |

Integrated results include a reverse-order repeat of skip and stock in fresh browsers. Discrete pairs are first and warmed runs. The two experimental terrain variants each had one run per adapter. Two separate regular release-build checks on the discrete GPU measured 71.1 and 71.4 FPS at 1080p with 15.5 and 15.4 ms p95. The integrated GPU remained well above the 16.7 ms frame budget. These results do not establish performance on other drivers or CPUs.

## Visual checks and tradeoffs

The capture harness pauses before the first orders and frames the junction from 50, 102 and 415 m. It repeats with a fixed orange blast light 3 m above the road. In the six 1920 × 1080 comparisons between stock and skip, 8–13 pixels per image differed. At 50 and 102 m the maximum difference was one 8-bit channel value. The overview had one larger outlier per image. Live effects, moving units and other maps need separate checks.

Both terrain experiments use the guard on models and project local lights onto a 480 × 320 ground texture. Other lighting stays in place. The projection loses per-fragment normal and specular detail. In the 50 m flash test over 200,000 pixels differed by more than one channel value in the field version. It visibly softened the flash.

The [Radiance Cascades](https://radiance.wiki/) experiment adds a diffuse bounce on the ground. Each near probe traces four directions from 0–6 m. The coarser grid traces 16 directions from 6–30 m. It merges them using a height map, simplified building footprints and forest transmission. Thin walls, overhangs, interiors and changing crater depth are outside the approximation. It added two passes beyond projection. Keep both projections in the lab. The regular game build excludes the textures, passes and test light.
