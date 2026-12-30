'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {Worker, parentPort, workerData} = require('node:worker_threads');
const {once} = require('node:events');

if (workerData) process.env.CONTACT_FRONT_MAP = workerData.map;
require('./runSimCli.js');

if (workerData?.role === 'simulation') {
  globalThis.self = {location:{search:'?map=' + workerData.map}, postMessage:data=>parentPort.postMessage(data)};
  require('./liveWorker.js');
  parentPort.on('message', data=>self.onmessage({data}));
} else if (workerData?.role === 'controller') {
  exercise(workerData.map).catch(error=>{ throw error; });
} else {
  for (const map of ['siversk','orchard','axle','laurelgate']) {
    test(map + ' solo worker publishes deterministic frames and can hand back a pending command', async () => {
      const client = new Worker(__filename,{workerData:{map,role:'controller'}});
      assert.deepEqual(await once(client,'exit'), [0]);
    });
  }
  test('row and cover changes publish atomically, including retained firing angles', compactFrames);
  test('boot, timeout, duplicate requests, invalid frames, disposal and late replies', failures);
}

async function exercise(map) {
  const {createLiveSimulation,battleRows,publish,sceneDelta} = require('./liveSimulation.js');
  const {computeStateHash,createReplayRecorder,stepReplayPlayback,stepGameState} = require('./simCore.js');
  const {computeAiCommands} = require('./aiCommander.js');
  const {newCampaign,campaignOptions} = require('./campaign.js');
  const {makeCheckpoint,restoreSave} = require('./soloSave.js');
  const options = map==='orchard' ? campaignOptions(newCampaign()) :
    {seed:2026,playerFaction:map==='siversk'?'severia':'orelia',autoStartBattle:true};
  const recorder = createReplayRecorder(options);
  const state = stepReplayPlayback(recorder,1);
  const control = stepReplayPlayback(recorder,1);
  const mirror = structuredClone(state), rows=battleRows(mirror);
  const player = state.playerFaction, opponent = player==='orelia'?'severia':'orelia';
  const unit = state.units.find(u=>u.faction===player);
  const building = state.buildings[0], vl = state.vls[0];
  let client, launched=0, requests=0, rejectNext=false, stopped=0;
  class BrowserWorker {
    constructor(url, options) {
      assert.equal(url.searchParams.get('map'),map);
      assert.equal(options.type,'module');
      this.thread = new Worker(__filename,{workerData:{map,role:'simulation'}});
      this.thread.on('message', data=>{
        if (data.type==='frame') {
          assert.equal('forests' in data.frame,false);
          assert.equal('props' in data.frame,false);
          assert.equal('units' in data.frame,false);
          // The worker already consumed the order. Simulate losing its reply.
          if (rejectNext) return this.onmessageerror({preventDefault(){}});
        }
        this.onmessage({data});
      });
    }
    postMessage(data) {
      if (data.type==='init') launched++;
      else {
        requests++;
        assert.deepEqual(Object.keys(data).sort(),['commands','tick','type']);
      }
      this.thread.postMessage(data);
    }
    terminate() { stopped++; this.thread.terminate(); }
  }
  globalThis.window = {Worker:BrowserWorker,location:new URL('https://example.test/play/')};
  client = createLiveSimulation(state,opponent);
  try {
    assert.ok(client);
    assert.equal(client.ready,false);
    for (let tick=2; tick<=51; tick++) {
      const commands = tick===2 || tick===51 ? [{
        cmd:'ORDER_UNITS',faction:player,unitIds:[unit.id],orderType:'ATTACK_MOVE',x:tick,z:11
      }] : [];
      const expected = computeAiCommands(control,opponent) || [];
      stepGameState(control,[...commands,...expected]);
      rejectNext = tick===51;
      const ai = await new Promise((resolve,reject)=>{
        client.step(commands,(next,ai)=>{
          assert.equal(next,state);
          assert.equal(sceneDelta(next,tick-2),undefined);
          publish(mirror,rows,structuredClone(sceneDelta(next,mirror.tick)));
          assert.equal(computeStateHash(mirror),computeStateHash(control));
          if (tick===50) assert.deepEqual(mirror,structuredClone(control));
          assert.ok(client.ready);
          resolve(ai);
        }, error=>{
          if (!rejectNext) return reject(error);
          assert.equal(state.tick,tick-1);
          assert.ok(client.failed);
          const localAI = computeAiCommands(state,opponent) || [];
          stepGameState(state,[...commands,...localAI]);
          resolve(localAI);
        });
      });
      assert.deepEqual(ai,expected);
      recorder.record(tick,[...commands,...ai]);
      assert.equal(computeStateHash(state),computeStateHash(control));
      assert.equal(state.state,state);
      assert.equal(state.factions.orelia.offmap,state.support.orelia);
      assert.equal(state.units.find(u=>u.id===unit.id),unit);
      assert.equal(state.buildings[0],building);
      assert.equal(state.vls[0],vl);
      if ([2,50,51].includes(tick)) assert.deepEqual(state,control);
    }
    assert.equal(requests,50);
    assert.equal(launched,1);
    assert.equal(stopped,1);
    const checkpoint=makeCheckpoint(state,recorder,{commands:[],starts:[]},[],[],[]);
    assert.deepEqual(restoreSave(structuredClone(checkpoint)),control);
  } finally {
    client.dispose();
  }

  // Exercise live-only references and an in-place stock change independently
  // from the command-recorded save above (this fixture edits world state).
  if (map !== 'siversk') return;
  const team = state.units.find(u => !u.isVehicle && u.soldiers.length && u.faction===player);
  const troop = team.soldiers[0];
  const stock = {kind:'crates', x:team.x, z:team.z, radius:1, ammoRemaining:100};
  state.props.push(stock);
  team.ammo = 0;
  team.assaultSupport = {buildingId:'cleared'};
  team.metadata = new Map([['registered',new Set([team.id])]]);
  Object.defineProperty(troop,'viewHandle',{value:Symbol('held by renderer')});
  const marker = troop.viewHandle;
  const check = structuredClone(state);
  rejectNext = false;
  client = createLiveSimulation(state,opponent);
  try {
    while (state.tick<60) {
      stepGameState(check,computeAiCommands(check,opponent));
      await new Promise((resolve,reject)=>client.step([],resolve,reject));
    }
    assert.equal(team.soldiers[0],troop);
    assert.equal(troop.viewHandle,marker);
    assert.equal('assaultSupport' in team,false);
    assert.ok(stock.ammoRemaining<100);
    assert.deepEqual(state,check);
  } finally {
    client.dispose();
  }
}

function failures(t) {
  const {createLiveSimulation} = require('./liveSimulation.js');
  const {createGameState} = require('./simCore.js');
  const state = createGameState({seed:2026,autoStartBattle:true});
  const initial = structuredClone(state);
  const start = ()=>createLiveSimulation(state,'severia');
  assert.equal(start(),null);
  let endpoint;
  class Mock {
    constructor() { endpoint=this; }
    postMessage(data) { this.sent=data; }
    terminate() { this.stopped=true; }
    send(data) { this.onmessage({data}); }
    ready() { this.send({type:'ready',tick:0}); }
  }
  globalThis.window={Worker:Mock,location:new URL('file:///offline.html')};
  t.after(()=>delete globalThis.window);
  assert.equal(start(),null);
  window.location=new URL('https://example.test/');
  window.Worker=class extends Mock { postMessage(){throw new Error('blocked');} };
  assert.equal(start(),null);
  assert.equal(endpoint.stopped,true);
  window.Worker=Mock;
  t.mock.timers.enable({apis:['setTimeout']});
  let client=start();
  assert.equal(endpoint.sent.type,'init');
  t.mock.timers.tick(1501);
  assert.ok(client.failed && !client.ready && endpoint.stopped);
  client=start();
  endpoint.ready();
  assert.equal(endpoint.sent.type,'init');
  assert.ok(client.ready);
  let retries=0;
  const retry=()=>retries++;
  const stale=()=>assert.fail('stale frame');
  client.step([],stale,retry);
  const sent=endpoint.sent;
  client.step([],stale,retry);
  assert.equal(retries,1);
  assert.equal(endpoint.sent,sent);
  t.mock.timers.tick(1001);
  assert.equal(retries,2);
  endpoint.send({type:'frame',frame:{tick:1}});
  assert.equal(retries,2);
  client=start();
  endpoint.ready();
  client.step([],stale,retry);
  endpoint.send({type:'frame',frame:{...initial,tick:2}});
  assert.ok(client.failed && endpoint.stopped);
  assert.equal(retries,3);
  client=start();
  client.step([],stale,retry);
  endpoint.onmessageerror({preventDefault(){}});
  assert.equal(retries,4);
  client=start();
  client.step([],stale,retry);
  client.dispose();
  endpoint.ready();
  t.mock.timers.tick(1501);
  assert.equal(retries,4);
  client=start();
  endpoint.ready();
  endpoint.postMessage=()=>{ throw new Error('failed clone'); };
  client.step([],stale,retry);
  assert.ok(client.failed && endpoint.stopped);
  assert.equal(retries,5);
  assert.deepEqual(state,initial);
}


function compactFrames(t) {
  const {createLiveSimulation} = require('./liveSimulation.js');
  const {createGameState} = require('./simCore.js');
  const state = createGameState({seed:2026,autoStartBattle:true});
  const unit = state.units[0];
  const position = {coverYaw:1.2};
  unit.microCoverCache = {spots:[position]};
  let endpoint;
  class Mock {
    constructor() { endpoint=this; }
    postMessage() {}
    terminate() {}
    send(data) { this.onmessage({data}); }
  }
  globalThis.window={Worker:Mock,location:new URL('https://example.test/')};
  t.after(()=>delete globalThis.window);
  const frame={mapId:state.mapId,seed:2026,phase:'battle',tick:1,events:[]};
  const packet={type:'frame',frame,aiCommands:[],updates:[0,{x:42},null],angles:[0,0,0.5]};
  for (const overridden of [
    {angles:[0,0,.2,0,99,1]}, {angles:[0,0,Infinity]}, {angles:[0,0]},
    {updates:[0,{x:42},null,-1,{},null]}, {updates:[0,{}]}
  ]) {
    const client=createLiveSimulation(state,null);
    endpoint.send({type:'ready',tick:0});
    const before=structuredClone(state);
    client.step([],()=>assert.fail('invalid frame was accepted'),()=>{});
    endpoint.send({...packet,...overridden});
    assert.ok(client.failed);
    assert.deepEqual(state,before);
  }
  const client=createLiveSimulation(state,null);
  endpoint.send({type:'ready',tick:0});
  client.step([],()=>{},error=>assert.fail(error));
  endpoint.send(packet);
  assert.equal(state.tick,1);
  assert.equal(unit.x,42);
  assert.equal(position.coverYaw,0.5);
  assert.equal(unit.microCoverCache.spots[0],position);
  client.dispose();
}
