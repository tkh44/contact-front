import { SIM_TICK_RATE, computeStateHash } from './simCore.js';
import { mapId, isAxle, RULESET_VERSION } from './scenario.js';
import { validRecording, replaySession, savedAttempts, practicePrefix } from './replaySession.js';
import { validateCheckpoint } from './soloSave.js';

export function downloadReplay(source) {
  const blob = new Blob([JSON.stringify(source, null, 2)], {type:'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `contact-front-${mapId}-${source.finalHash.toLowerCase()}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function importError(source) {
  const opts = source?.initialOpts;
  if (opts) {
    if ((opts.mapId ?? 'siversk') !== mapId) return 'Open the matching mission before loading this replay.';
    if (isAxle && opts.axleVersion !== 2) return 'This replay uses a different version of Broken Axle.';
    if (opts.ruleset !== RULESET_VERSION) return 'This match uses different battle rules. Open it in the version that recorded it.';
  }
  return validRecording(source) ? '' : 'Select a completed Contact Front replay JSON file.';
}

export function mountReplayLibrary(root, {lastFinishedReplay, clock, watch, resume}) {
  const input = root.querySelector('#replay-file-input');
  const message = root.querySelector('#replay-message');
  const history = root.querySelector('#practice-history');
  let job = null;
  let generation = 0;
  function cancel() {
    generation++;
    job?.cancel();
    job = null;
  }
  // A saved branch has two independent recordings. Recheck its parent and
  // bookmark before allowing a return to that battle, including after reload.
  function checkParent(attempt, then) {
    cancel();
    const {source, tick, hash} = attempt;
    const session = job = replaySession(source);
    const fail = () => {
      cancel();
      message.textContent = 'Original replay or bookmark has changed. Load the original file to start a new attempt.';
    };
    const progress = t => {
      message.textContent = 'Checking original… ' + Math.floor(100 * t / source.finalTick) + '%';
    };
    progress(0);
    session.seek(tick, null, state => {
      if (state.done || state.phase !== 'battle' || computeStateHash(state) !== hash) return fail();
      session.seek(source.finalTick, state, final => {
        if (!final.done || final.winner !== source.winner || computeStateHash(final) !== source.finalHash) return fail();
        then({state, history:final.controlHistory || []});
      }, fail, progress);
    }, fail, progress);
  }

  function check(source, attempt = null, reviewAt = null, checkpoint = null, parent = null) {
    cancel();
    const session = job = replaySession(source);
    const tick = checkpoint?.tick ?? source.finalTick;
    const fail = () => {
      cancel();
      message.textContent = checkpoint ? 'Unable to restore this attempt. The original is still available.' :
        'This replay does not reproduce the recorded result. Open it in the build that recorded it.';
    };
    message.textContent = 'Checking replay…';
    session.seek(tick, null, state => {
      if (session !== job) return;
      if (!message.isConnected) return cancel();
      if (checkpoint) {
        if (state.done || state.phase !== 'battle' || computeStateHash(state) !== checkpoint.hash) return fail();
        cancel();
        resume(attempt, checkpoint, state, parent);
      } else {
        if (!state.done || state.winner !== source.winner || computeStateHash(state) !== source.finalHash) return fail();
        // Ownership passes to the viewer. Closing the library must not tear
        // down the worker and anchors that just verified this recording.
        job = null;
        watch(source, attempt, reviewAt, session, state.controlHistory || [], parent);
      }
    }, fail, progress => {
      message.textContent = 'Checking replay… ' + Math.floor(100 * progress / tick) + '%';
    });
  }

  root.querySelector('#btn-play-last-replay').onclick = () => watch(lastFinishedReplay);
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    cancel();
    const request = generation;
    input.setCustomValidity('');
    function invalid(error) {
      input.setCustomValidity(error);
      input.reportValidity();
      message.textContent = error;
    }
    if (file.size > 8 * 1024 * 1024) return invalid('Choose a replay under 8 MiB.');
    const reader = new FileReader();
    reader.onload = () => {
      if (!input.isConnected || generation !== request) return;
      let parsed;
      try { parsed = JSON.parse(String(reader.result)); }
      catch { return invalid('Select a Contact Front replay JSON file.'); }
      const error = importError(parsed);
      if (error) return invalid(error);
      delete parsed._frameMap;
      check(parsed);
    };
    reader.onerror = () => {
      if (generation === request) invalid('This replay file could not be read.');
    };
    reader.readAsText(file);
  };

  let attempts = [];
  try { attempts = savedAttempts(window.localStorage); }
  catch { message.textContent = 'Browser storage is unavailable. You can still watch a replay.'; }
  for (const attempt of attempts) {
    const row = document.createElement('div');
    row.className = 'chip-row practice-entry';
    const at = clock(attempt.tick / SIM_TICK_RATE);
    const label = document.createElement('span');
    label.textContent = 'Practice from ' + at + ' · ' + new Date(attempt.created).toLocaleString();
    row.append(label);
    function action(text, run) {
      const button = document.createElement('button');
      button.className = 'btn';
      button.textContent = text;
      button.onclick = run;
      row.append(button);
    }
    if (attempt.result) {
      action('Watch attempt', () => checkParent(attempt, parent => check(attempt.result, attempt, null, null, parent)));
      action('Download attempt', () => downloadReplay(attempt.result));
    } else {
      action('Resume practice', () => {
        const checkpoint = validateCheckpoint(attempt.checkpoint);
        if (!checkpoint || checkpoint.history.initialOpts.playerFaction !== attempt.source.initialOpts.playerFaction ||
            checkpoint.tick < attempt.tick) {
          message.textContent = 'Unable to restore this attempt. The original is still available.';
          return;
        }
        checkParent(attempt, parent => check(checkpoint.history, attempt, null, checkpoint, parent));
      });
    }
    action('Watch original', () => check(attempt.source, null, attempt.tick));
    action('Download original', () => downloadReplay(attempt.source));
    action('Delete', () => {
      if (!window.confirm('Delete this practice entry and its local copy of the original?')) return;
      cancel();
      try { window.localStorage.removeItem(practicePrefix + attempt.id); row.remove(); }
      catch { message.textContent = 'Could not delete this attempt.'; }
    });
    history.append(row);
  }
  return {cancel};
}
