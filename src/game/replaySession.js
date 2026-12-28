import { validCampaignSetup } from './campaign.js';
import { withReplayWorker } from './replayWorkerClient.js';
import { mapId, RULESET_VERSION, isAxle } from './scenario.js';
import { SIM_TICK_RATE, MAX_BATTLE_TICKS, stepReplayPlayback, computeStateHash } from './simCore.js';

export const SKIP = SIM_TICK_RATE * 5;
export const practicePrefix = `contact-front.${mapId}.practice.${RULESET_VERSION}.`;

export function validCommand(c) {
  return typeof c?.cmd === 'string' && (c.orderType == null || typeof c.orderType === 'string') &&
    (c.unitIds == null || Array.isArray(c.unitIds) && c.unitIds.length <= 128 && c.unitIds.every(id => typeof id === 'string')) &&
    [c.x, c.z, c.facingYaw].every(n => n == null || Number.isFinite(n));
}

// Keep a bounded import budget even though campaign combat has no deadline.
export function recordingLimit(opts) {
  return opts?.campaign ? 6 * 3600 * SIM_TICK_RATE : MAX_BATTLE_TICKS;
}

export function validRecording(source) {
  const opts = source?.initialOpts;
  return source?.format === 'contact-front-replay-v1' && opts?.ruleset === RULESET_VERSION &&
    (opts.mapId ?? 'siversk') === mapId && ['orelia','severia'].includes(opts.playerFaction) &&
    (!isAxle || (opts.axleVersion === 2 && opts.playerFaction === 'orelia')) &&
    (!opts.campaign || validCampaignSetup(opts)) &&
    Number.isSafeInteger(source.finalTick) && source.finalTick > 0 && source.finalTick <= recordingLimit(opts) &&
    [opts.oreliaLoadout, opts.severiaLoadout].every(list => list == null ||
      Array.isArray(list) && list.length <= 128 && list.every(id => typeof id === 'string')) &&
    typeof source.finalHash === 'string' && Array.isArray(source.frames) && source.frames.length <= 2 * recordingLimit(opts) &&
    source.frames.every(f => Array.isArray(f) && Number.isSafeInteger(f[0]) &&
      f[0] >= 0 && f[0] <= source.finalTick && Array.isArray(f[1]) &&
      f[1].length <= 1024 && f[1].every(validCommand));
}

// One private index per viewer. A seek only publishes once, even when a
// newer drag arrives between batches. Never step the displayed state.
export function replaySession(source) {
  const recording = {initialOpts:source.initialOpts, frames:source.frames, finalTick:source.finalTick};
  return withReplayWorker(recording, reconstruction(recording));
}

// Same command interpreter, anchor spacing and tick boundaries on both threads.
// The worker can run longer slices, yielding only for progress and new seeks.
export function reconstruction(source, sliceMs = 5) {
  const index = {initialOpts: source.initialOpts, frames: source.frames};
  // Keep up to sixteen evenly spaced anchors after verification so that
  // dragging to the middle of a long recording doesn't start at zero.
  const stride = SKIP * Math.max(1, Math.ceil((source.finalTick || MAX_BATTLE_TICKS) / (16 * SKIP)));
  const cache = new Map();
  let generation = 0;
  function remember(state) {
    if (state.tick % SKIP || cache.has(state.tick)) return;
    cache.set(state.tick, structuredClone(state));
    if (cache.size > 24) {
      const oldest = [...cache.keys()].find(tick => tick % stride !== 0);
      cache.delete(oldest ?? cache.keys().next().value);
    }
  }
  function cancel() { generation++; }
  function closest(tick, displayed) {
    let base = displayed?.tick <= tick ? displayed : null;
    for (const snapshot of cache.values()) {
      if (snapshot.tick <= tick && (!base || base.tick < snapshot.tick)) base = snapshot;
    }
    return base;
  }
  function seek(tick, displayed, publish, fail, progress = () => {}) {
    const job = ++generation;
    let working = structuredClone(closest(tick, displayed));

    function batch() {
      if (generation !== job) return;
      try {
        const deadline = performance.now() + sliceMs;
        working ??= stepReplayPlayback(index, 0);
        while (working.tick < tick && !working.done) {
          const next = Math.min(tick, working.tick + 8, working.tick + SKIP - working.tick % SKIP);
          stepReplayPlayback(index, next, working);
          remember(working);
          if (performance.now() >= deadline && working.tick < tick) {
            progress(working.tick);
            setTimeout(batch, 0);
            return;
          }
        }
        if (working.tick !== tick) throw new Error('Replay ended before the requested time');
      } catch (error) {
        fail(error);
        return;
      }
      publish(working);
    }
    batch();
  }
  return {cancel, remember, seek, closest};
}

export function forkCheckpoint(source, state, selected) {
  if (state.phase !== 'battle' || state.done || state.tick >= source.finalTick) throw new Error('Choose a live battle tick');
  const frames = structuredClone(source.frames.filter(([tick]) => tick <= state.tick));
  const committed = new Set();
  for (const [tick, commands] of frames) {
    if (!tick || (tick === 1 && !source.initialOpts.autoStartBattle)) continue;
    for (const c of commands) {
      if (c.faction !== source.initialOpts.playerFaction || !['ORDER_UNITS','BOARD','DISEMBARK'].includes(c.cmd)) continue;
      for (const id of c.unitIds || []) committed.add(id);
    }
  }
  return {
    history: {initialOpts: structuredClone(source.initialOpts), frames},
    tick: state.tick, hash: computeStateHash(state), selected: [...selected],
    groups: [], committed: [...committed], plan: {starts: [], commands: []}
  };
}

// One independent record per attempt. The embedded source allows return even
// after reloading the page, importing another file or deleting a sibling.
export function saveAttempt(storage, attempt, checkpoint = null) {
  const key = practicePrefix + attempt.id;
  const payload = JSON.stringify({...attempt, checkpoint});
  storage.setItem(key, payload);
  if (storage.getItem(key) !== payload) throw new Error('Could not save practice');
}

export function savedAttempts(storage) {
  const entries = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(practicePrefix)) continue;
    try {
      const attempt = JSON.parse(storage.getItem(key));
      if (key !== practicePrefix + attempt.id || !validRecording(attempt.source) ||
          !Number.isSafeInteger(attempt.tick) || attempt.tick < 0 || attempt.tick >= attempt.source.finalTick ||
          (attempt.result ? !validRecording(attempt.result) : !attempt.checkpoint)) continue;
      delete attempt.source._frameMap;
      if (attempt.result) delete attempt.result._frameMap;
      entries.push(attempt);
    } catch { /* Leave corrupt records alone. Other attempts can still load. */ }
  }
  return entries.sort((a,b) => b.created - a.created);
}
