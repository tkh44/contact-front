import { mapId } from './scenario.js';

// Each viewer owns one lazily started worker. Send command history once and
// return a single cloned state per completed seek, never a stream of snapshots.
export function withReplayWorker(source, local) {
  if (typeof window === 'undefined' || typeof window.Worker !== 'function' ||
      window.location.protocol === 'file:') return local;

  let worker = null;
  let disabled = false;
  let sequence = 0;
  let pending = null;
  let timeout;

  function stop() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
  }

  function cancel() {
    pending = null;
    stop();
    local.cancel();
  }

  // CSP, a missing worker after an update, a failed clone, or a hung worker
  // should never prevent a player from opening a recording.
  function fallback() {
    const request = pending;
    pending = null;
    disabled = true;
    stop();
    if (request) local.seek(request.tick, request.base, request.publish, request.fail, request.progress);
  }

  function armTimeout() {
    clearTimeout(timeout);
    timeout = setTimeout(fallback, 15000);
  }

  function start() {
    const path = typeof __REPLAY_WORKER_URL__ === 'string'
      ? __REPLAY_WORKER_URL__ : '/src/game/replayWorker.js';
    const url = new URL(path, window.location.href);
    url.searchParams.set('map', mapId);
    const next = worker = new window.Worker(url, {type:'module', name:'replay-' + mapId});
    next.onerror = next.onmessageerror = event => {
      event.preventDefault();
      if (worker === next) fallback();
    };
    next.onmessage = ({data}) => {
      const request = pending;
      if (worker !== next || !request || data.id !== request.id) return;
      if (data.progress !== undefined) {
        armTimeout();
        request.progress(data.progress);
        return;
      }
      if (data.state?.tick !== request.tick) return fallback();
      clearTimeout(timeout);
      pending = null;
      request.publish(data.state);
    };
    next.postMessage({source});
  }

  function seek(tick, displayed, publish, fail, progress = () => {}) {
    const base = local.closest(tick, displayed);
    // Avoid starting a second simulation for a single step or jump to zero.
    if (disabled || (!worker && tick - (base?.tick ?? 0) <= 8)) {
      local.seek(tick, base, publish, fail, progress);
      return;
    }
    local.cancel();
    const id = ++sequence;
    pending = {id, tick, base, publish, fail, progress};
    try {
      if (!worker) start();
      armTimeout();
      worker.postMessage({id, tick, base:base?.tick ? base : null});
    } catch {
      fallback();
    }
  }
  return {cancel, remember:local.remember, seek};
}
