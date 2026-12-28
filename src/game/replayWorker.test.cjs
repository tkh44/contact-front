'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { once } = require('node:events');
const { Worker, workerData, parentPort } = require('node:worker_threads');

if (workerData) process.env.CONTACT_FRONT_MAP = workerData.map;
require('./runSimCli.js');

if (workerData?.role === 'worker') {
  globalThis.self = {postMessage: data => parentPort.postMessage(data)};
  require('./replayWorker.js');
  parentPort.on('message', data => self.onmessage({data}));
} else if (workerData?.role === 'viewer') {
  checkViewer(workerData.map).catch(error => { throw error; });
} else {
  for (const map of ['siversk', 'orchard', 'axle', 'laurelgate']) {
    test(map + ' worker reuses recording, cancels stale requests and preserves replay hashes', async () => {
      const viewer = new Worker(__filename, {workerData:{role:'viewer', map}});
      const [code] = await once(viewer, 'exit');
      assert.equal(code, 0);
    });
  }
  test('offline, unsupported, blocked and failed workers use local reconstruction', checkFallback);
  test('verification releases failed workers and hands a successful one to the viewer', checkLibrary);
  test('late results and progress from a cancelled worker cannot affect a new seek', checkLate);
}

function recording(end) {
  const {createReplayRecorder, stepReplayPlayback} = require('./simCore.js');
  const recorder = createReplayRecorder({seed:2026, autoStartBattle:true});
  recorder.record(20, [{cmd:'ORDER_UNITS', faction:'orelia', unitIds:['orelia_2'],
    orderType:'ATTACK_MOVE', x:15, z:10}]);
  return recorder.finalize(stepReplayPlayback(recorder, end));
}

function seek(session, tick, state = null, progress) {
  return new Promise((resolve, reject) => session.seek(tick, state, resolve, reject, progress));
}

async function checkViewer(map) {
  const {computeStateHash, stepReplayPlayback} = require('./simCore.js');
  const {replaySession, forkCheckpoint} = require('./replaySession.js');
  const {restoreSave} = require('./soloSave.js');
  const source = recording(1500);
  let started = 0, sent = 0, terminated = 0;
  // Adapt only the transport. The real worker module runs in its own realm
  // with structured cloning in both directions and its own scenario cache.
  class BrowserWorker {
    constructor(url, options) {
      started++;
      assert.equal(options.type, 'module');
      assert.equal(url.searchParams.get('map'), map);
      this.thread = new Worker(__filename, {workerData:{role:'worker', map}});
      this.thread.on('message', data => this.onmessage({data}));
    }
    postMessage(data) {
      if (data.source) sent++;
      this.thread.postMessage(data);
    }
    terminate() { terminated++; this.thread.terminate(); }
  }
  globalThis.window = {Worker:BrowserWorker, location:new URL('https://example.test/')};
  const session = replaySession(source);
  try {
    const initial = await seek(session, 0);
    assert.equal(started, 0);
    const stale = () => assert.fail('published an obsolete seek');
    session.seek(450, initial, stale, stale, stale);
    const ticks = [];
    const final = await seek(session, source.finalTick, initial, t => ticks.push(t));
    assert.equal(initial.tick, 0);
    assert.equal(computeStateHash(final), source.finalHash);
    assert.ok(ticks.every((t,i) => t > (ticks[i-1] ?? 0) && t < final.tick));
    const earlier = await seek(session, 305, final);
    assert.deepEqual(earlier, stepReplayPlayback(source, 305));
    assert.equal(earlier.support.orelia, earlier.factions.orelia.offmap);
    const checkpoint = forkCheckpoint(source, earlier, []);
    assert.equal(computeStateHash(restoreSave(checkpoint)), checkpoint.hash);
    const next = await seek(session, 321, earlier);
    assert.equal(earlier.tick, 305);
    assert.deepEqual(next, stepReplayPlayback(source, 321));
    assert.equal(started, 1);
    assert.equal(sent, 1);
    assert.equal(terminated, 0, 'worker unexpectedly fell back');
  } finally {
    session.cancel();
  }
  assert.equal(terminated, 1);
}

async function checkFallback(t) {
  const {replaySession} = require('./replaySession.js');
  const {computeStateHash} = require('./simCore.js');
  const source = recording(80);
  let started = 0, stopped = 0;
  t.after(() => { delete globalThis.window; });
  for (const mode of ['offline','unsupported','blocked','clone','error','messageerror','wrongTick']) {
    class FakeWorker {
      constructor() {
        started++;
        if (mode === 'blocked') throw new Error('Worker blocked by CSP');
      }
      postMessage({id}) {
        if (mode === 'clone') throw new Error('DataCloneError');
        if (id) queueMicrotask(() => {
          if (mode === 'wrongTick') this.onmessage({data:{id, state:{tick:81}}});
          else this['on'+mode]({preventDefault() {}});
        });
      }
      terminate() { stopped++; }
    }
    globalThis.window = {location:new URL(mode === 'offline' ? 'file:///index.html' : 'https://example.test/')};
    if (mode !== 'unsupported') window.Worker = FakeWorker;
    const session = replaySession(source);
    for (let i = 0; i < 2; i++) assert.equal(computeStateHash(await seek(session, 80)), source.finalHash);
    session.cancel();
  }
  assert.equal(started, 5);
  assert.equal(stopped, 4);
}

function checkLate(t) {
  const {replaySession} = require('./replaySession.js');
  const workers = [];
  globalThis.window = {location:new URL('https://example.test/'), Worker:class {
    constructor() { workers.push(this); }
    postMessage(data) { this.last = data; }
    terminate() { this.stopped = true; }
  }};
  t.after(() => { delete globalThis.window; });
  const session = replaySession(recording(100));
  t.after(session.cancel);
  const published = [];
  session.seek(90, null, assert.fail, assert.fail, assert.fail);
  const [first] = workers;
  const old = first.last;
  session.seek(100, null, assert.fail, assert.fail, assert.fail);
  first.onmessage({data:{id:old.id, progress:70}});
  first.onmessage({data:{id:old.id, state:{tick:90}}});
  session.cancel();
  assert.ok(first.stopped);
  session.seek(100, null, state => published.push(state.tick), assert.fail, tick => published.push(tick));
  const second = workers[1];
  first.onerror({preventDefault() {}});
  first.onmessage({data:{id:first.last.id, state:{tick:100}}});
  assert.deepEqual(published, []);
  second.onmessage({data:{id:second.last.id, progress:60}});
  second.onmessage({data:{id:second.last.id, state:{tick:100}}});
  assert.deepEqual(published, [60,100]);
}

function checkLibrary(t) {
  const {mountReplayLibrary} = require('./replayLibrary.js');
  const {computeStateHash, stepReplayPlayback} = require('./simCore.js');
  const source = recording(80);
  const final = stepReplayPlayback(source, 80);
  // Test the ownership transfer independently of victory conditions.
  final.done = true;
  source.finalHash = computeStateHash(final);
  const workers = [];
  globalThis.window = {location:new URL('https://example.test/'), localStorage:{length:0}, Worker:class {
    constructor() { workers.push(this); }
    postMessage(data) { this.last = data; }
    terminate() { this.stopped = true; }
    reply(state) { this.onmessage({data:{id:this.last.id,state}}); }
  }};
  globalThis.FileReader = class {
    readAsText() { this.result = JSON.stringify(source); this.onload(); }
  };
  t.after(() => { delete globalThis.window; delete globalThis.FileReader; });
  const input = {isConnected:true, files:[{size:1000}], setCustomValidity() {}};
  const message = {isConnected:true};
  const root = {querySelector: id => id === '#replay-file-input' ? input : id === '#replay-message' ? message : {}};
  let viewer;
  const library = mountReplayLibrary(root, {
    watch(recording, attempt, tick, session) {
      viewer = session;
      library.cancel();
    }
  });
  t.after(() => { library.cancel(); viewer?.cancel(); });
  input.onchange();
  workers[0].reply({...final, winner:'mismatch'});
  assert.ok(workers[0].stopped);
  assert.match(message.textContent, /does not reproduce/);
  input.onchange();
  workers[1].reply(final);
  assert.ok(viewer);
  assert.ok(!workers[1].stopped);
  viewer.cancel();
  assert.ok(workers[1].stopped);
}
