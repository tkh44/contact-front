import { DefaultLoadingManager } from 'three';

// Terrain packs normal + roughness via drawImage, but also uploads the same
// source directly as a Three texture. WebGL ignores UNPACK_FLIP_Y_WEBGL for
// ImageBitmap, so use an upright canvas for both paths. glTF's own bitmaps
// keep their existing decoder settings and never pass through this class.
function terrainImage(scope) {
  return class extends scope.OffscreenCanvas {
    constructor() {
      super(1, 1);
      this.complete = false;
      this.fetchPriority = 'auto';
    }

    set src(url) {
      this._url = url;
      this.complete = false;
      this.decodeSource(url).then(() => this.notify('load'), () => this.notify('error'));
    }

    get src() { return this._url; }

    async decodeSource(url) {
      const response = await scope.fetch(url, { priority: this.fetchPriority });
      if (!response.ok) throw new Error(`HTTP ${response.status} loading ${url}`);
      const image = await scope.createImageBitmap(await response.blob());
      try {
        this.width = this.naturalWidth = image.width;
        this.height = this.naturalHeight = image.height;
        this.getContext('2d').drawImage(image, 0, 0);
      } finally {
        image.close();
      }
    }

    notify(type) {
      this.complete = true;
      const event = new Event(type);
      this.dispatchEvent(event);
      this['on' + type]?.(event);
    }
  };
}

// Installed once in the dedicated scene worker. Only emulate the layout
// values used by BattleRenderer. Real input and CSS stay on the page.
export function installPlatform(options, scope = globalThis, manager = DefaultLoadingManager) {
  const { canvas, hud, href, baseURI = href } = options;
  const pageUrl = url => new URL(url, baseURI).href;
  // Priority GLBs use fetch directly. Three also constructs Requests before
  // calling fetch (KTX2, Basis), so resolve those in the loading manager.
  const fetch = scope.fetch.bind(scope);
  scope.fetch = (input, init) => fetch(typeof input === 'string' ? pageUrl(input) : input, init);
  manager.setURLModifier(pageUrl);
  scope.Image = terrainImage(scope);
  const createElement = tag => {
    if (tag === 'img') return new scope.Image();
    if (tag === 'canvas') return Object.assign(new scope.OffscreenCanvas(300, 150), { style: {} });
    throw new Error(`Unsupported scene worker element ${tag}`);
  };
  scope.document = { baseURI, hidden: false, createElement, createElementNS: (_, tag) => createElement(tag) };
  scope.window = {
    location: new URL(href),
    matchMedia: query => ({ matches: query === '(prefers-reduced-motion: reduce)' && !!options.reducedMotion }),
    addEventListener() {},
    removeEventListener() {}
  };

  let bounds;
  const parent = {
    getBoundingClientRect: () => bounds,
    appendChild(child) { child.parentElement = this; },
    removeChild(child) { child.parentElement = null; }
  };
  for (const surface of [canvas, hud]) {
    if (!surface) continue;
    surface.parentElement = parent;
    surface.style = {};
    surface.getBoundingClientRect = parent.getBoundingClientRect;
    // Keep native context-loss listeners. The DOM captures pointers.
    surface.setPointerCapture = surface.releasePointerCapture = () => {};
  }

  function resize({width, height, dpr = 1, rect = {}}) {
    scope.window.devicePixelRatio = dpr;
    parent.clientWidth = width;
    parent.clientHeight = height;
    const left = rect.left ?? rect.x ?? 0;
    const top = rect.top ?? rect.y ?? 0;
    bounds = { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height };
  }
  resize(options);
  return { resize };
}
