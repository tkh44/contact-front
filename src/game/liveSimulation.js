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

function validAngles(angles, rows) {
  if (!Array.isArray(angles) || angles.length%3) return false;
  for (let i=0; i<angles.length; i+=3) {
    if (!Number.isInteger(angles[i]) || !Number.isInteger(angles[i+1]) ||
        !rows[angles[i]]?.microCoverCache?.spots?.[angles[i+1]] ||
        !(angles[i+2] === null || Number.isFinite(angles[i+2]))) return false;
  }
  return true;
}

// Triples avoid allocating an extra array for every changed soldier.
function validUpdates(updates, rows) {
  if (!Array.isArray(updates) || updates.length%3) return false;
  for (let i=0; i<updates.length; i+=3) {
    if (!Number.isInteger(updates[i]) || !rows[updates[i]] ||
        !updates[i+1] || typeof updates[i+1] !== 'object' ||
        (updates[i+2] != null && !Array.isArray(updates[i+2]))) return false;
  }
  return true;
}

function validFrame(data, state, rows) {
  const frame = data?.frame;
  return data?.type === 'frame' && frame?.tick === state.tick + 1 &&
    frame.mapId === state.mapId && frame.seed === state.seed &&
    (frame.phase === 'battle' || frame.phase === 'ended') &&
    Array.isArray(frame.events) && Array.isArray(data.aiCommands) &&
    !frame.units && !frame.buildings && !frame.vls && !frame.fieldPosts &&
    validAngles(data.angles, rows) &&
    validUpdates(data.updates, rows);
}

// The render worker can reuse the validated wire update immediately after
// publication. A skipped tick or new state always requires a fresh snapshot.
const latest = new WeakMap();
export function sceneDelta(state, previousTick) {
  const data = latest.get(state);
  if (data?.frame.tick === state.tick && previousTick + 1 === state.tick) return data;
}

export function publish(state, rows, {frame, updates, angles}) {
  // BattleRenderer treats a new root as a new match. Keep retained entities,
  // original arrays and the replay checkpoint's nonenumerable .state getter.
  for (let i=0; i<angles.length; i+=3) {
    rows[angles[i]].microCoverCache.spots[angles[i+1]].coverYaw = angles[i+2];
  }
  for (let i=0; i<updates.length; i+=3) {
    const row = rows[updates[i]], fields = updates[i+1], removed = updates[i+2];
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
    latest.set(state, data);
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
