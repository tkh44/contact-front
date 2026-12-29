import { computeAiCommands } from './aiCommander.js';
import { battleRows } from './liveSimulation.js';
import { mapId } from './scenario.js';
import { stepGameState } from './simCore.js';

// The controller owns time, pause, input and recording. A worker owns exactly
// one battle and cannot advance it without the next numbered command group.
let state, aiFaction, records;

// Diff only scalar fields. Nested objects (waypoints, cover caches, garrison
// IDs, etc.) can mutate in place and must travel in the same structured clone.
// Count keys to avoid a second scan unless a field was actually deleted.
function changedRows() {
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
    if (fields || removed) updates.push([i, fields || {}, removed]);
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
    records = battleRows(state).map(row => ({row, previous:{...row}, size:Object.keys(row).length}));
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
  const {forests, props, units, buildings, fieldPosts, vls, ...frame} = state;
  self.postMessage({type:'frame', frame, updates:changedRows(), aiCommands});
};
