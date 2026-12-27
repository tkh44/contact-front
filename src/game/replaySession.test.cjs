const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createReplayRecorder, computeStateHash, stepGameState, stepReplayPlayback} = require('./simCore.js');
const {computeAiCommands} = require('./aiCommander.js');
const {saveKey, restoreSave} = require('./soloSave.js');
const {replaySession, forkCheckpoint, validRecording, saveAttempt, savedAttempts} = require('./replaySession.js');

const order = (orderType, x = 10) => ({
  cmd:'ORDER_UNITS', faction:'orelia', unitIds:['orelia_2'], orderType, x, z:10
});
function recording(autoStartBattle = true) {
  const recorder = createReplayRecorder({seed:2026, autoStartBattle});
  if (!autoStartBattle) {
    recorder.record(0, [{cmd:'APPLY_DEPLOY_PRESET', faction:'orelia', presetId:'default'}]);
    recorder.record(1, [{cmd:'DEPLOY_PLACE', faction:'orelia', unitId:'orelia_2', x:20, z:190}]);
    recorder.record(1, [{cmd:'START_BATTLE'}]);
  }
  recorder.record(2, [order('ATTACK_MOVE')]);
  recorder.record(151, [order('MOVE', -100)]);
  return recorder.finalize(stepReplayPlayback(recorder, 400));
}
function seek(session, tick, state = null) {
  return new Promise((resolve,reject) => session.seek(tick, state, resolve, reject));
}

test('backward, adjacent and repeated seeks isolate the visible state and preserve aliases', async () => {
  const source = recording(false);
  const session = replaySession(source);
  let displayed = null;
  for (const tick of [0, 1, 150, 151, 350, 151, 150, 150, 2, 0]) {
    const before = structuredClone(displayed);
    const next = await seek(session, tick, displayed);
    assert.deepEqual(displayed, before);
    assert.notEqual(next, displayed);
    assert.deepEqual(next, stepReplayPlayback(source, tick));
    assert.equal(next.support.orelia, next.factions.orelia.offmap);
    displayed = next;
  }
});

test('superseded and cancelled reconstruction never publish a stale frame', async () => {
  const session = replaySession(recording());
  let calls = 0;
  session.seek(4000, null, () => calls++, assert.fail);
  assert.equal((await seek(session, 1)).tick, 1);
  session.seek(4000, null, () => calls++, assert.fail);
  session.cancel();
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(calls, 0);
});

test('a branch keeps deployment batches, starts orders at T+1 and replays independently', () => {
  const source = recording(false);
  const bytes = JSON.stringify(source);
  assert.throws(() => forkCheckpoint(source, stepReplayPlayback(source,0), []));
  const state = stepReplayPlayback(source,150);
  const checkpoint = forkCheckpoint(source, state, ['orelia_2']);
  assert.deepEqual(checkpoint.history.frames.map(([tick]) => tick), [0,1,1,2]);
  assert.deepEqual(checkpoint.committed, ['orelia_2']);
  const live = restoreSave(checkpoint);
  const child = createReplayRecorder(checkpoint.history.initialOpts);
  child.frames = checkpoint.history.frames;
  for (let tick = 151; tick <= 200; tick++) {
    const commands = [...(tick === 151 ? [order('STOP')] : []), ...computeAiCommands(live, 'severia')];
    child.record(tick, commands);
    stepGameState(live, commands);
  }
  const replay = JSON.parse(JSON.stringify(child.finalize(live)));
  assert.equal(replay.frames.find(([t]) => t === 151)[1][0].orderType, 'STOP');
  assert.deepEqual(stepReplayPlayback(replay, 200), live);
  assert.notEqual(computeStateHash(live), computeStateHash(stepReplayPlayback(source, 200)));
  child.frames[0][1][0].faction = 'severia';
  assert.equal(JSON.stringify(source), bytes);
});

test('practice slots retain standalone sources and never overwrite the solo slot', () => {
  const source = recording();
  const values = new Map([[saveKey,'solo']]);
  const storage = {get length(){return values.size;}, key:i=>[...values.keys()][i],
    getItem:key=>values.get(key), setItem:(key,value)=>values.set(key,value)};
  for (const id of ['a','b']) {
    const checkpoint = forkCheckpoint(source, stepReplayPlayback(source,0), []);
    saveAttempt(storage, {source, id, tick:0}, checkpoint);
  }
  const attempts = savedAttempts(storage);
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[0].source, source);
  assert.equal(restoreSave(attempts[0].checkpoint).tick, 0);
  assert.equal(storage.getItem(saveKey), 'solo');
  storage.setItem = () => {throw new Error('quota');};
  assert.throws(() => saveAttempt(storage, attempts[0]), /quota/);
  assert.equal(savedAttempts(storage).length, 2);
  assert.ok(validRecording(source));
  for (const change of [{finalTick:Infinity}, {finalTick:0}, {frames:[[401,[]]]},
      {initialOpts:{...source.initialOpts, ruleset:0}}, {frames:[[1,[null]]]},
      {frames:[[1,[{...order('MOVE'),x:Infinity}]]]}, {frames:[[1,[{...order('MOVE'),unitIds:42}]]]}]) {
    assert.equal(validRecording({...source, ...change}), false);
  }
});
