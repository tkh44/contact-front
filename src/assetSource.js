// HTTP build. The disk-only playtest replaces these two functions at bundle time.
export const loadModel = (loader, url) => loader.loadAsync(url);
export const textureSource = url => url;
