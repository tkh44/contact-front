// Wrangler build settings companion for `cloudflare.config.ts` (`cf` CLI v1.2+)
// Automatically builds & optimizes `dist/` (< 10 MiB per .glb) and points Workers Static Assets at `./dist`.
module.exports = (async () => {
  const { defineWranglerConfig } = await import('wrangler/experimental-config');

  return defineWranglerConfig({
    assetsDirectory: './dist',
    minify: true,
    uploadSourceMaps: true,
    build: {
      command: 'node ./scripts/build_dist.mjs'
    },
    types: {
      generate: false
    }
  });
})();
