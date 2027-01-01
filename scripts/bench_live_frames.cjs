'use strict';
// Compare equivalent builds with "node scripts/bench_live_frames.cjs".
// This measures a real worker handler in-process to separate the structured
// clone and controller publication costs from scheduling and simulation.
// The optional --verify compares the complete main-thread state every tick.
process.env.CONTACT_FRONT_MAP = 'orchard';
const assert = require('node:assert/strict');
const { serialize } = require('node:v8');
require('../src/game/runSimCli.js');
const { orchardStress, stressOrders, STRESS_TICKS } = require('../src/game/orchardStress.js');
const { createLiveSimulation } = require('../src/game/liveSimulation.js');
const { computeStateHash, stepGameState } = require('../src/game/simCore.js');

const state = orchardStress();
const control = process.argv.includes('--verify') ? orchardStress() : null;
const worker = [], cloning = [], publication = [], bytes = [];
let start, endpoint;

globalThis.self = {
  postMessage(data) {
    const before = performance.now();
    const message = structuredClone(data);
    const after = performance.now();
    endpoint.onmessage({data:message});
    const end = performance.now();
    if (data.type !== 'frame') return;
    // Serialized size approximates payload, excluding worker protocol headers.
    if (state.tick % 10 === 0) bytes.push(serialize(message).length);
    if (state.tick <= 100) return;
    worker.push(before-start);
    cloning.push(after-before);
    publication.push(end-after);
  }
};
require('../src/game/liveWorker.js');
globalThis.window = {
  location:new URL('https://example.test/play/'),
  Worker:class {
    constructor() { endpoint = this; }
    postMessage(message) {
      const data = structuredClone(message);
      start = performance.now();
      self.onmessage({data});
    }
    terminate() {}
  }
};
const client = createLiveSimulation(state,null);
try {
  for (let tick=1; tick<=STRESS_TICKS; tick++) {
    const orders = stressOrders(state);
    client.step(orders,()=>{},error=>{ throw error; });
    assert.equal(state.tick,tick);
    if (control) {
      stepGameState(control,orders);
      assert.deepEqual(state,control);
    }
  }
} finally { client.dispose(); }
const hash = computeStateHash(state);
assert.equal(hash,'0x02E15D19');
function summary(values) {
  values.sort((a,b)=>a-b);
  return {
    mean:values.reduce((a,b)=>a+b,0)/values.length,
    median:values[values.length>>1],
    p95:values[Math.ceil(values.length*.95)-1]
  };
}
console.log(JSON.stringify({hash,ticks:state.tick,verified:Boolean(control),
  bytes:summary(bytes),workerMs:summary(worker),cloneMs:summary(cloning),publishMs:summary(publication)}));
