import { validCampaignSetup } from './campaign.js';
import { recordingLimit, validCommand } from './replaySession.js';
import { mapId, RULESET_VERSION } from './scenario.js';
import { computeStateHash, stepReplayPlayback } from './simCore.js';

// Persist the command history, not a snapshot of transient renderer objects.
// Re-simulate on load and verify the checkpoint before replacing the menu.
export const saveKey = `contact-front.${mapId}.solo.${RULESET_VERSION}`;

export function readSave(storage) {
  return validateCheckpoint(JSON.parse(storage.getItem(saveKey) || 'null'));
}

export function validateCheckpoint(record) {
  if (record?.history?.initialOpts?.ruleset !== RULESET_VERSION || (record.history?.initialOpts?.mapId ?? 'siversk') !== mapId || !['orelia', 'severia'].includes(record.history?.initialOpts?.playerFaction) ||
      (record.history.initialOpts.campaign && !validCampaignSetup(record.history.initialOpts)) ||
      !Number.isInteger(record.tick) || record.tick < 0 || record.tick >= recordingLimit(record.history.initialOpts) ||
      !Array.isArray(record.history.frames) || !Array.isArray(record.plan?.commands) ||
      !Array.isArray(record.plan?.starts) || !Array.isArray(record.selected) ||
      !Array.isArray(record.groups) || !Array.isArray(record.committed) ||
      record.groups.some(entry => !Array.isArray(entry) || typeof entry[0] !== 'string' ||
        !Array.isArray(entry[1]) || entry[1].some(id => typeof id !== 'string')) ||
      record.plan.starts.some(i => !Number.isSafeInteger(i) || i < 0 || i >= record.plan.commands.length) ||
      !record.plan.commands.every(validCommand)) return null;
  return record;
}

export function restoreSave(record) {
  if (!record) throw new Error('Missing checkpoint');
  const state = stepReplayPlayback(record.history, record.tick);
  if (state.tick !== record.tick || state.phase !== 'battle' || state.done ||
      computeStateHash(state) !== record.hash) throw new Error('Incompatible checkpoint');
  return state;
}

export function makeCheckpoint(state, recorder, plan, selected, groups, committed) {
  if (!recorder || state.phase !== 'battle' || state.done) throw new Error('No active solo battle');
  return {tick:state.tick, hash:computeStateHash(state), history:recorder.toJSON(),
    plan, selected:[...selected], groups:[...groups], committed:[...committed]};
}

export function writeSave(storage, ...args) {
  storage.setItem(saveKey, JSON.stringify(makeCheckpoint(...args)));
}
