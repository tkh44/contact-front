// Typed Cloudflare configuration for CONTACT FRONT: THE LAST SPAN (`cf` CLI v1.2+)
// Uses async CJS export so `cf` loads cleanly alongside root `"type": "commonjs"` (`server.js`).
module.exports = (async () => {
  const { bindings, defineConfig, exports: cfExports } = await import('cf/config');

  return defineConfig({
    worker: {
      name: 'contact-front',
      compatibilityDate: '2026-12-16',
      entrypoint: './worker/index.ts',
      workersDev: true,
      previewUrls: true,
      observability: {
        enabled: true,
        headSamplingRate: 0.05,
        logs: {
          enabled: true,
          invocationLogs: true
        },
        traces: {
          enabled: true,
          headSamplingRate: 0.01
        }
      },
      assets: {
        notFoundHandling: 'single-page-application',
        runWorkerFirst: ['/ws', '/ws/*', '/api/*']
      },
      env: {
        ASSETS: bindings.assets(),
        MATCH_ROOM: bindings.durableObject({
          worker: 'contact-front',
          exportName: 'MatchRoom'
        })
      },
      exports: {
        MatchRoom: cfExports.durableObject({
          storage: 'sqlite'
        })
      }
    }
  });
})();
