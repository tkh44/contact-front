import { mapId, RULESET_VERSION } from './scenario.js';
import { MAX_BATTLE_TICKS, computeStateHash, stepReplayPlayback } from './simCore.js';

// Persist the command history, not a snapshot of transient renderer objects.
// Re-simulate on load and verify the checkpoint before replacing the menu.
export const saveKey = `contact-front.${mapId}.solo.${RULESET_VERSION}`;

export function readSave(storage) {
  const record = JSON.parse(storage.getItem(saveKey) || 'null');
  if (record?.history?.initialOpts?.ruleset !== RULESET_VERSION || (record.history?.initialOpts?.mapId ?? 'siversk') !== mapId || !['orelia', 'severia'].includes(record.history?.initialOpts?.playerFaction) ||
      !Number.isInteger(record.tick) || record.tick < 0 || record.tick >= MAX_BATTLE_TICKS ||
      !Array.isArray(record.history.frames) || !Array.isArray(record.plan?.commands) ||
      !Array.isArray(record.plan?.starts) || !Array.isArray(record.selected) ||
      !Array.isArray(record.groups) || !Array.isArray(record.committed)) return null;
  return record;
}

export function restoreSave(record) {
  if (!record) throw new Error('Missing checkpoint');
  const state = stepReplayPlayback(record.history, record.tick);
  if (state.tick !== record.tick || state.phase !== 'battle' || state.done ||
      computeStateHash(state) !== record.hash) throw new Error('Incompatible checkpoint');
  return state;
}

export function writeSave(storage, state, recorder, plan, selected, groups, committed) {
  if (!recorder || state.phase !== 'battle' || state.done) throw new Error('No active solo battle');
  const checkpoint = {tick:state.tick, hash:computeStateHash(state), history:recorder.toJSON(),
    plan, selected:[...selected], groups:[...groups], committed:[...committed]};
  storage.setItem(saveKey, JSON.stringify(checkpoint));
}
