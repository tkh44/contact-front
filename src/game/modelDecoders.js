// Shared glTF decoder wiring for BattleRenderer and Studio3D.
// Attaches Three.js MeshoptDecoder (inline WASM SIMD, zero external network fetches)
// and configures KTX2Loader (self-hosted Basis Universal transcoder, lazy-loaded so
// file:// IIFE offline builds never evaluate import.meta.url at startup).
// Also gates GLTFLoader.parse/parseAsync/load until KTX2Loader + detectSupport(renderer)
// finish initializing, and deduplicates external shared/*.ktx2 URLs across GLBs.

import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const DEFAULT_BASIS_TRANSCODER_PATH = './assets/decoders/basis/';
const DEFAULT_KTX2_WORKER_LIMIT = 4;

export function getMeshoptDecoder() {
  return MeshoptDecoder;
}

function isFileProtocol() {
  try {
    return typeof location !== 'undefined' && location?.protocol === 'file:';
  } catch {
    return false;
  }
}

function canDetectWebGLSupport(renderer) {
  return Boolean(
    renderer &&
    typeof renderer.extensions?.has === 'function' &&
    typeof renderer.capabilities === 'object'
  );
}

function isCacheableKtx2Url(url) {
  if (typeof url !== 'string' || url.length === 0) return false;
  if (url.startsWith('blob:') || url.startsWith('data:')) return false;
  return true;
}

function normalizeKtx2CacheKey(basePath, url) {
  const combined = `${basePath || ''}${url}`;
  try {
    if (/^https?:\/\//i.test(combined)) {
      return new URL(combined).href;
    }
    if (typeof location !== 'undefined' && typeof location.href === 'string' && !isFileProtocol()) {
      return new URL(combined, location.href).href;
    }
  } catch {
    // Fall back to normalized relative path
  }
  return combined.replace(/^\.\//, '');
}

/**
 * Attach EXT_meshopt_compression (MeshoptDecoder) and KHR_texture_basisu (KTX2Loader)
 * decoders to a Three.js GLTFLoader instance.
 *
 * EXT_texture_webp and KHR_mesh_quantization are natively built into Three.js GLTFLoader
 * and WebGL2 with zero extra decoders.
 *
 * @param {import('three/addons/loaders/GLTFLoader.js').GLTFLoader} gltfLoader
 * @param {import('three').WebGLRenderer | null} [renderer]
 * @param {{ transcoderPath?: string, enableKtx2?: boolean, workerLimit?: number }} [options]
 */
export function attachModelDecoders(gltfLoader, renderer = null, options = {}) {
  let disposed = false;
  let ktx2Loader = null;
  let ktx2Settled = false;
  let hasMeshopt = false;
  const sharedKtx2Cache = new Map();
  let restoreGltfMethods = null;

  if (gltfLoader && typeof gltfLoader.setMeshoptDecoder === 'function' && MeshoptDecoder?.supported) {
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    hasMeshopt = true;
  }

  const meshoptReady = hasMeshopt && MeshoptDecoder.ready
    ? Promise.resolve(MeshoptDecoder.ready).then(() => true).catch(() => false)
    : Promise.resolve(false);

  const shouldEnableKtx2 =
    options.enableKtx2 !== false &&
    !isFileProtocol() &&
    Boolean(gltfLoader && typeof gltfLoader.setKTX2Loader === 'function');

  const transcoderPath =
    typeof options.transcoderPath === 'string' && options.transcoderPath.length > 0
      ? options.transcoderPath
      : DEFAULT_BASIS_TRANSCODER_PATH;

  const workerLimit =
    Number.isInteger(options.workerLimit) && options.workerLimit > 0
      ? options.workerLimit
      : DEFAULT_KTX2_WORKER_LIMIT;

  const installSharedKtx2Cache = (loader) => {
    const origLoad = loader.load.bind(loader);
    loader.load = function cachedKtx2Load(url, onLoad, onProgress, onError) {
      if (!isCacheableKtx2Url(url)) {
        return origLoad(url, onLoad, onProgress, onError);
      }
      const cacheKey = normalizeKtx2CacheKey(loader.path, url);
      let pending = sharedKtx2Cache.get(cacheKey);
      if (!pending) {
        let resolvePending;
        let rejectPending;
        pending = new Promise((resolve, reject) => {
          resolvePending = resolve;
          rejectPending = reject;
        });
        sharedKtx2Cache.set(cacheKey, pending);
        const fail = (err) => {
          if (sharedKtx2Cache.get(cacheKey) === pending) {
            sharedKtx2Cache.delete(cacheKey);
          }
          rejectPending(err);
        };
        try {
          origLoad(
            url,
            (tex) => {
              if (tex && typeof tex.addEventListener === 'function') {
                const onDispose = () => {
                  if (typeof tex.removeEventListener === 'function') {
                    tex.removeEventListener('dispose', onDispose);
                  }
                  if (sharedKtx2Cache.get(cacheKey) === pending) {
                    sharedKtx2Cache.delete(cacheKey);
                  }
                };
                tex.addEventListener('dispose', onDispose);
              }
              resolvePending(tex);
            },
            onProgress,
            fail
          );
        } catch (err) {
          fail(err);
        }
      }
      pending.then(
        (tex) => {
          if (typeof onLoad === 'function') onLoad(tex);
        },
        (err) => {
          if (typeof onError === 'function') onError(err);
        }
      );
    };
  };

  const ktx2Ready = shouldEnableKtx2
    ? import('three/addons/loaders/KTX2Loader.js')
        .then(({ KTX2Loader }) => {
          if (disposed) return null;
          const loader = new KTX2Loader();
          loader.setTranscoderPath(transcoderPath);
          if (typeof loader.setWorkerLimit === 'function') {
            loader.setWorkerLimit(workerLimit);
          }
          if (canDetectWebGLSupport(renderer)) {
            loader.detectSupport(renderer);
          }
          installSharedKtx2Cache(loader);
          gltfLoader.setKTX2Loader(loader);
          ktx2Loader = loader;
          return loader;
        })
        .catch(() => null)
        .finally(() => {
          ktx2Settled = true;
        })
    : Promise.resolve(null);

  if (!shouldEnableKtx2) {
    ktx2Settled = true;
  } else if (gltfLoader) {
    // Guarantee KTX2Loader + detectSupport(renderer) are wired before the first GLB parses
    // even when callers invoke gltfLoader.parseAsync / parse / load synchronously after attach.
    const origParse = typeof gltfLoader.parse === 'function' ? gltfLoader.parse : null;
    const origParseAsync = typeof gltfLoader.parseAsync === 'function' ? gltfLoader.parseAsync : null;
    const origLoad = typeof gltfLoader.load === 'function' ? gltfLoader.load : null;

    // A viewer may be closed while the decoder module is importing.
    // Always settle the caller, including the promise created by loadAsync.
    function whenReady(start) {
      return ktx2Ready.then(() => {
        if (disposed) throw new DOMException('Model loader disposed', 'AbortError');
        return start();
      });
    }

    if (origParse) {
      gltfLoader.parse = function gatedParse(data, path, onLoad, onError) {
        if (ktx2Settled) return origParse.call(this, data, path, onLoad, onError);
        whenReady(() => origParse.call(this, data, path, onLoad, onError)).catch(err => onError?.(err));
      };
    }

    if (origParseAsync) {
      gltfLoader.parseAsync = function gatedParseAsync(data, path) {
        if (ktx2Settled) return origParseAsync.call(this, data, path);
        return whenReady(() => origParseAsync.call(this, data, path));
      };
    }

    if (origLoad) {
      gltfLoader.load = function gatedLoad(url, onLoad, onProgress, onError) {
        if (ktx2Settled) return origLoad.call(this, url, onLoad, onProgress, onError);
        whenReady(() => origLoad.call(this, url, onLoad, onProgress, onError)).catch(err => onError?.(err));
      };
    }

    restoreGltfMethods = () => {
      if (origParse) gltfLoader.parse = origParse;
      if (origParseAsync) gltfLoader.parseAsync = origParseAsync;
      if (origLoad) gltfLoader.load = origLoad;
    };
  }

  return {
    hasMeshopt,
    meshoptReady,
    ktx2Ready,
    getKtx2Loader() {
      return ktx2Loader;
    },
    getSharedKtx2CacheSize() {
      return sharedKtx2Cache.size;
    },
    isDisposed() {
      return disposed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      sharedKtx2Cache.clear();
      if (restoreGltfMethods) {
        restoreGltfMethods();
        restoreGltfMethods = null;
      }
      if (ktx2Loader && typeof ktx2Loader.dispose === 'function') {
        ktx2Loader.dispose();
        ktx2Loader = null;
      }
    }
  };
}
