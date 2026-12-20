import { gunzipSync } from 'three/addons/libs/fflate.module.js';

export const textureSource = url => window.fieldTextures[url];

export function loadModel(loader, url) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url + '.js';
    script.onload = async () => {
      try {
        const bytes = Uint8Array.fromBase64
          ? Uint8Array.fromBase64(script.model)
          : Uint8Array.from(atob(script.model), c => c.charCodeAt(0));
        // Inflate asynchronously where available. Older file viewers use
        // Three's bundled gzip decoder so the build still runs offline.
        const buffer = typeof DecompressionStream === 'function'
          ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
          : gunzipSync(bytes).buffer;
        resolve(loader.parseAsync(buffer, ''));
      } catch (err) {
        reject(err);
      } finally {
        script.model = null;
        script.remove();
      }
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Unable to read ' + url));
    };
    document.head.append(script);
  });
}
