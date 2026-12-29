import { mapId } from './scenario.js';

// The roster and sites are fixed after deployment. Casualties, destroyed
// structures and empty crates stay in their original slots. Both endpoints
// construct the same table once, so updates need only carry a row number.
export function battleRows(state) {
  return [
    ...state.units, ...state.units.flatMap(u => u.soldiers),
    ...state.buildings, ...state.fieldPosts, ...state.vls,
    ...state.props.filter(p => p.kind === 'crates')
  ];
}

function validFrame(data, state, rows) {
  const frame = data?.frame;
  return data?.type === 'frame' && frame?.tick === state.tick + 1 &&
    frame.mapId === state.mapId && frame.seed === state.seed &&
    (frame.phase === 'battle' || frame.phase === 'ended') &&
    Array.isArray(frame.events) && Array.isArray(data.aiCommands) &&
    !frame.units && !frame.buildings && !frame.vls && !frame.fieldPosts &&
    Array.isArray(data.updates) && data.updates.every(update => {
      if (!Array.isArray(update)) return false;
      const [index, fields, removed] = update;
      return Number.isInteger(index) && rows[index] && fields && typeof fields === 'object' &&
        (!removed || Array.isArray(removed));
    });
}

function publish(state, rows, {frame, updates}) {
  // BattleRenderer treats a new root as a new match. Keep retained entities,
  // original arrays and the replay checkpoint's nonenumerable .state getter.
  for (const [index, fields, removed] of updates) {
    const row = rows[index];
    if (removed) for (const key of removed) delete row[key];
    Object.assign(row, fields);
  }
  Object.assign(state, frame);
}

// The caller holds local commands until the matching frame is committed.
// A failed worker can be retried on the main thread from the untouched tick.
// Disposing an abandoned match instead drops its callbacks without retrying.
export function createLiveSimulation(state, aiFaction) {
  if (typeof window === 'undefined' || typeof window.Worker !== 'function' ||
      window.location.protocol === 'file:' || state?.phase !== 'battle' || state.done) return null;

  let worker, pending, timeout;
  let ready = false, failed = false, disposed = false;
  const rows = battleRows(state);

  function stop() {
    ready = false;
    clearTimeout(timeout);
    pending = null;
    worker?.terminate();
    worker = null;
  }

  function fail(error) {
    if (disposed || failed) return;
    failed = true;
    const request = pending;
    stop();
    request?.onFailure(error);
  }

  function watch(ms) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fail(new Error('Live simulation timed out')), ms);
  }

  function receive({data}) {
    if (disposed || failed) return;
    if (!ready && data?.type === 'ready' && data.tick === state.tick) {
      ready = true;
      clearTimeout(timeout);
      if (pending) watch(1000);
      return;
    }
    if (!ready || !pending || !validFrame(data, state, rows)) {
      fail(new Error('Invalid live simulation frame'));
      return;
    }
    clearTimeout(timeout);
    const request = pending;
    pending = null;
    publish(state, rows, data);
    request.onComplete(state, data.aiCommands);
  }

  try {
    const path = typeof __LIVE_WORKER_URL__ === 'string'
      ? __LIVE_WORKER_URL__ : '/src/game/liveWorker.js';
    const url = new URL(path, window.location.href);
    url.searchParams.set('map', mapId);
    worker = new window.Worker(url, {type:'module', name:'battle-' + mapId});
    worker.onmessage = receive;
    worker.onerror = worker.onmessageerror = event => {
      event.preventDefault();
      fail(new Error(event.message || 'Live simulation unavailable'));
    };
    watch(1500);
    worker.postMessage({type:'init', state, aiFaction});
  } catch {
    stop();
    return null;
  }

  return {
    get ready() { return ready; },
    get failed() { return failed; },
    step(commands, onComplete, onFailure) {
      if (disposed) return;
      if (failed || pending) return onFailure(new Error('Live simulation unavailable or busy'));
      pending = {onComplete, onFailure};
      if (ready) watch(1000);
      try {
        worker.postMessage({type:'step', tick:state.tick + 1, commands});
      } catch (error) {
        fail(error);
      }
    },
    dispose() {
      disposed = true;
      stop();
    }
  };
}
