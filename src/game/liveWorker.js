import { computeAiCommands } from './aiCommander.js';
import { battleRows } from './liveSimulation.js';
import { mapId } from './scenario.js';
import { stepGameState } from './simCore.js';

// The controller owns time, pause, input and recording. A worker owns exactly
// one battle and cannot advance it without the next numbered command group.
let state, aiFaction, records, lastCrater, lossCount, sceneryCount;

// Stationary cover is usually unchanged except for the yaw of occupied
// firing slots. microCover.js replaces the cache when it moves and
// individualReaction.js replaces slots on the way to shelter.
function coverChanged(record, cache, index, angles) {
  const spots = cache.spots;
  const old = record.spots;
  const same = cache === record.previous.microCoverCache &&
    old?.length === spots.length && spots.every((spot, i) => spot === old[i]);
  if (!same) {
    record.spots = spots.slice();
    record.yaws = spots.map(spot => spot.coverYaw);
    return true;
  }
  for (let i=0; i<spots.length; i++) {
    const angle = spots[i].coverYaw;
    if (Object.is(angle, record.yaws[i])) continue;
    record.yaws[i] = angle;
    angles.push(index, i, angle);
  }
  return false;
}

// Only skip objects with known mutators. Unknown nested values still go
// through the same structured clone even if the parent reference is stable.
function needsUpdate(record, key, value, index, angles) {
  if (key === 'microCoverCache' && Array.isArray(value.spots)) {
    return coverChanged(record, value, index, angles);
  }
  const retained = value === record.previous[key];
  switch (key) {
    case 'armor':
    case 'incomingFire':
    case 'lastHullHit':
      // Replaced wholesale by the hit and contact resolvers.
      return !retained;
    case 'lastKnownPos':
      if (retained && value.orelia === record.orelia && value.severia === record.severia) return false;
      record.orelia = value.orelia;
      record.severia = value.severia;
      break;
    case 'boundState':
      if (retained && value.active === record.active && value.phase === record.phase &&
          value.phaseTicks === record.phaseTicks) return false;
      record.active = value.active;
      record.phase = value.phase;
      record.phaseTicks = value.phaseTicks;
      break;
  }
  return true;
}

// Count keys to avoid a second scan unless a field was actually deleted.
function changedRows(angles) {
  const updates = [];
  for (let i=0; i<records.length; i++) {
    const record = records[i];
    const {row, previous} = record;
    let fields, removed, count = 0;
    for (const key in row) {
      count++;
      if (key === 'soldiers') continue;
      const value = row[key];
      const mutable = value !== null && typeof value === 'object';
      if (mutable && !needsUpdate(record, key, value, i, angles)) continue;
      if (!mutable && Object.is(value, previous[key]) &&
          (value !== undefined || Object.hasOwn(previous, key))) continue;
      (fields ??= {})[key] = value;
      if (!Object.hasOwn(previous, key)) record.size++;
      previous[key] = value;
    }
    if (count !== record.size) {
      for (const key in previous) if (!Object.hasOwn(row, key)) {
        (removed ??= []).push(key);
        delete previous[key];
      }
      record.size = count;
    }
    if (fields || removed) updates.push(i, fields || {}, removed);
  }
  return updates;
}

self.onmessage = ({data}) => {
  if (data.type === 'init') {
    const expected = mapId === 'siversk' ? 'map01' : mapId;
    if (state || data.state.mapId !== expected || data.state.phase !== 'battle') {
      throw new Error('Live simulation map or phase mismatch');
    }
    state = data.state;
    aiFaction = data.aiFaction;
    lastCrater = state.craters.at(-1);
    lossCount = state.lossHistory?.length;
    sceneryCount = state.sceneryHits?.length;
    records = battleRows(state).map(row => ({row, previous:Object.assign(Object.create(null), row), size:Object.keys(row).length}));
    self.postMessage({type:'ready', tick:state.tick});
    return;
  }
  if (!state || state.done || data.type !== 'step' || state.tick + 1 !== data.tick) {
    throw new Error('Out-of-order live simulation request');
  }

  // The stress demo supplies a deterministic command stream for both sides.
  const aiCommands = aiFaction === null ? [] : computeAiCommands(state, aiFaction) || [];
  state = stepGameState(state, [...data.commands, ...aiCommands]);
  // Map grids stay in this realm. Forests and cover props are also fixed
  // throughout a battle except for ammunition withdrawn from supply crates.
  // Keep everything else in one structured clone to preserve shared objects.
  const {forests, props, units, buildings, fieldPosts, vls, craters, lossHistory, sceneryHits, ...frame} = state;
  // Crater recycling always appends a new tail, even at the population
  // limit. Casualty records are append-only. Neither list mutates entries.
  if (craters.at(-1) !== lastCrater) {
    lastCrater = craters.at(-1);
    frame.craters = craters;
  }
  if (sceneryHits?.length !== sceneryCount) {
    sceneryCount = sceneryHits?.length;
    frame.sceneryHits = sceneryHits;
  }
  if (lossHistory?.length !== lossCount) {
    lossCount = lossHistory?.length;
    frame.lossHistory = lossHistory;
  }
  const angles = [];
  self.postMessage({type:'frame', frame, updates:changedRows(angles), angles, aiCommands});
};
