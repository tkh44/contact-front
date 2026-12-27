// Shared glTF decoder wiring for BattleRenderer and Studio3D.
// Attaches Three.js MeshoptDecoder (inline WASM SIMD, zero external network fetches)
// and configures KTX2Loader (self-hosted Basis Universal transcoder, lazy-loaded so
// file:// IIFE offline builds never evaluate import.meta.url at startup).

import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const DEFAULT_BASIS_TRANSCODER_PATH = './assets/decoders/basis/';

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

/**
 * Attach EXT_meshopt_compression (MeshoptDecoder) and KHR_texture_basisu (KTX2Loader)
 * decoders to a Three.js GLTFLoader instance.
 *
 * EXT_texture_webp and KHR_mesh_quantization are natively built into Three.js GLTFLoader
 * and WebGL2 with zero extra decoders.
 *
 * @param {import('three/addons/loaders/GLTFLoader.js').GLTFLoader} gltfLoader
 * @param {import('three').WebGLRenderer | null} [renderer]
 * @param {{ transcoderPath?: string, enableKtx2?: boolean }} [options]
 */
export function attachModelDecoders(gltfLoader, renderer = null, options = {}) {
  let disposed = false;
  let ktx2Loader = null;
  let hasMeshopt = false;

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

  const ktx2Ready = shouldEnableKtx2
    ? import('three/addons/loaders/KTX2Loader.js')
        .then(({ KTX2Loader }) => {
          if (disposed) return null;
          const loader = new KTX2Loader();
          loader.setTranscoderPath(transcoderPath);
          if (canDetectWebGLSupport(renderer)) {
            loader.detectSupport(renderer);
          }
          gltfLoader.setKTX2Loader(loader);
          ktx2Loader = loader;
          return loader;
        })
        .catch(() => null)
    : Promise.resolve(null);

  return {
    hasMeshopt,
    meshoptReady,
    ktx2Ready,
    getKtx2Loader() {
      return ktx2Loader;
    },
    isDisposed() {
      return disposed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (ktx2Loader && typeof ktx2Loader.dispose === 'function') {
        ktx2Loader.dispose();
        ktx2Loader = null;
      }
    }
  };
}
