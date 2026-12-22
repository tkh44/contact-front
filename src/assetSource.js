// HTTP build. The disk-only playtest replaces these two functions at bundle time.
const versions = typeof __MODEL_VERSIONS__ === 'undefined' ? {} : __MODEL_VERSIONS__;
export function loadModel(loader, url) {
  const version = versions[url.slice(url.lastIndexOf('/') + 1)];
  return loader.loadAsync(version ? url + '?v=' + version : url);
}
export const textureSource = url => url;
