// Zero-dependency ResizeObserver DOM panel rect cache.
// Eliminates synchronous Chromium layout reflows from polling getBoundingClientRect()
// on HUD panels every frame/interval while staying accurate across resizes and toggles.

function copyRect(r) {
  if (!r) return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  const left = Number(r.left) || 0;
  const top = Number(r.top) || 0;
  const width = Number(r.width) || 0;
  const height = Number(r.height) || 0;
  return {
    left,
    top,
    width,
    height,
    right: Number.isFinite(r.right) ? r.right : left + width,
    bottom: Number.isFinite(r.bottom) ? r.bottom : top + height
  };
}

export function createPanelRectCache(elements, options = {}) {
  const list = Array.from(elements || []).filter(Boolean);
  const win = options.window !== undefined ? options.window : (typeof window !== 'undefined' ? window : null);
  const ResizeObs = options.ResizeObserver !== undefined
    ? options.ResizeObserver
    : (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);

  let dirty = true;
  let disposed = false;
  let measureCount = 0;
  const rects = new Map();

  function invalidate() {
    dirty = true;
  }

  let observer = null;
  if (typeof ResizeObs === 'function') {
    observer = new ResizeObs(() => {
      dirty = true;
    });
    for (const el of list) {
      try {
        observer.observe(el);
      } catch {
        // Ignore non-Element stubs in lightweight test environments.
      }
    }
  }

  const hasWindowResize = Boolean(win && typeof win.addEventListener === 'function');
  if (hasWindowResize) {
    win.addEventListener('resize', invalidate, { passive: true });
  }

  function refresh() {
    rects.clear();
    for (const el of list) {
      if (typeof el.getBoundingClientRect === 'function') {
        measureCount++;
        rects.set(el, copyRect(el.getBoundingClientRect()));
      } else {
        rects.set(el, copyRect(null));
      }
    }
    dirty = false;
  }

  function getRects() {
    if (dirty || rects.size !== list.length) refresh();
    return rects;
  }

  function getRect(el) {
    if (!el) return null;
    if (dirty || !rects.has(el)) refresh();
    return rects.get(el) || null;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (observer && typeof observer.disconnect === 'function') {
      observer.disconnect();
    }
    observer = null;
    if (hasWindowResize && typeof win.removeEventListener === 'function') {
      win.removeEventListener('resize', invalidate);
    }
    rects.clear();
    dirty = true;
  }

  return {
    getRects,
    getRect,
    invalidate,
    dispose,
    isDirty: () => dirty,
    getMeasureCount: () => measureCount,
    hasObserver: () => Boolean(observer)
  };
}
