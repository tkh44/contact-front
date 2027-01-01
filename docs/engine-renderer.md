# Battlefield rendering · B2

All four battlefields supply geometry to one visibility pipeline. This is the second stage of the engine rewrite. Three.js still owns WebGL2, the game still owns the simulation, and the existing terrain materials and map builders still supply art. The full-screen game and the offscreen worker run the same code.

## Ownership

- Construct one `SceneVisibility` per scene. Compile the static world after assembly. Replace the prop index when streamed models replace a layer. Keep mutable or destructible records out of immutable spatial batches.
- `renderIndex` partitions bounds along their widest axis. `renderView` queries the resulting tree with the final camera, after shake. Its flags refer to source order. Padding can reuse a mask only when the previous envelope contains the new frustum.
- `terrainVisibility` bounds every vertex of each triangle run, including seam fans. Only the index stream changes. Both the cache and the regular pass use the same hook. Restore the source after drawing.
- Tree batches own their own camera and shadow tests. Do not index those meshes a second time as generic static scenery. This also preserves seasonal color updates. Animated soldiers use conservative bounds for the current pose, including equipment. Shadow-only geometry must survive camera rejection.
- Restore temporary batch substitutions after rendering and on failure. Dispose the scene hooks before discarding the owner. New maps do not install render callbacks.

## Verification

Run these against a staged solo build. Keep the GPU idle between runs.

```sh
node scripts/qa/lighting-lab.cjs --url=http://127.0.0.1:4785/play/ --check-visibility
node scripts/qa/orchard-stress.cjs 'http://127.0.0.1:4785/play/?quality=full' 1 --uncapped --1080p --cpu=4
node scripts/qa/orchard-stress.cjs 'http://127.0.0.1:4785/play/?quality=full' 1 --uncapped --720p
```

The image test compares terrain, scenery and tree visibility against a direct reference in the same frame. It covers 12 views across four maps. Animated poses have separate geometry tests. The stress workload is a seeded 900-tick Orchard Vale battle with three camera positions. Record the renderer string, pixel dimensions, simulation hash, frame rate and p95 frame time. Chrome CPU throttling is synthetic and may leave worker execution unaffected.

On the integrated Radeon, profiling found that camera movement during explosions prevented terrain-cache reuse. Two experimental reprojection paths improved throughput but changed fine detail, including road paint. Both remain outside the release. A future material optimization should compare moving views as well as stationary ones.
