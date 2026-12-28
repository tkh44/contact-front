const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = "siversk";
require('./runSimCli.js');
const { scoutSniper, scoutAction, scoutAiming, scoutDetail } = require('./scoutView.js');
const { forcePlanner } = require('./forcePlanner.js');
const { SIM_TICK_RATE: hz, UNIT_CATALOG } = require('./simCore.js');

function patrol() {
  return { faction:'orelia', variant:'scout', ammo:12, sniperTargetId:'severia_1',
    sniperAimTicks:hz, sniperCooldownTicks:0, moraleState:'Stable',
    soldiers:['sniper','spotter','rifle'].map(role => ({role, alive:true})) };
}

test('the force picker explains the scout patrol on both sides', () => {
  for (const faction of ['orelia','severia']) {
    const html = forcePlanner({faction, catalog:UNIT_CATALOG[faction], loadout:[],
      spent:0, section:'infantry', summary:u=>u.role, solo:true});
    assert.match(html, /Scout patrol[\s\S]*?3 troops[\s\S]*?Sniper \+ spotter · 300 m fire · 305 m sight[\s\S]*?75 pt/);
  }
});

test('the scout timer stays private and absent in older recordings', () => {
  const u = patrol();
  assert.ok(scoutSniper({scoutVersion:2}, u, 'orelia'));
  assert.ok(!scoutSniper({scoutVersion:2}, u, 'severia'));
  assert.ok(!scoutSniper({scoutVersion:1}, u, 'orelia'));
  delete u.sniperAimTicks;
  assert.ok(!scoutSniper({scoutVersion:2}, u, 'orelia'));
});

test('aim and reload timers are separate and cannot override higher priority actions', () => {
  const u = patrol();
  assert.ok(scoutAiming(u));
  assert.equal(scoutAction(u, 1.6 * hz), 'Aim 0.6s');
  assert.equal(scoutAction(u, 2.5 * hz), 'Aim 1.5s');
  u.sniperCooldownTicks = 4 * hz;
  assert.equal(scoutAction(u, 1.6 * hz), 'Reload 4.0s');
  assert.ok(!scoutAiming(u));
  for (const extra of [{carrierId:'car'}, {holdFire:true}, {waypoints:[{}]}, {ammo:0},
    {boardTargetId:'car'}, {moraleState:'Pinned'}]) {
    assert.equal(scoutAction({...u,...extra}, 1.6 * hz), '');
  }
});

test('the inspector distinguishes a casualty, movement, deployment and a held shot', () => {
  const u = patrol();
  const detail = extra => scoutDetail({phase:'battle'}, {...u,...extra});
  assert.match(scoutDetail({phase:'deploy'},u), /305 m sight/);
  assert.match(detail({}), /F on infantry/);
  assert.match(detail({speed:3}), /Halt/);
  assert.match(detail({holdFire:true}), /Holding fire/);
  assert.match(detail({carrierId:'car'}), /Dismount/);
  u.soldiers[1].alive = false;
  assert.match(detail({}), /Spotter lost/);
  u.soldiers[0].alive = false;
  assert.match(detail({}), /Sniper lost/);
  assert.equal(scoutAction(u, 2.5 * hz), '');
});

test('only a nearby friendly plate carries the aim tag and suppression takes priority', () => {
  const {drawUnitPlates} = require('./unitPlates.js');
  const u = {...patrol(), id:'orelia_1', alive:true, spottedBySeveria:true, maxCount:3, aliveCount:3};
  const rec = {unitData:u, root:{visible:true, position:{x:0, y:0, z:0}}};
  const view = {_unitRecords:new Map([[u.id,rec]]), _latestState:{scoutVersion:2,units:[u]},
    _plateHits:[], _hoverWorld:{}, camHeight:85, playerFaction:'orelia',
    worldToScreen:()=>({x:500,y:300,visible:true})};
  const ctx = new Proxy({measureText:s=>({width:s.length*7})}, {get:(obj,key)=>obj[key] ?? (()=>{})});
  function label() {
    drawUnitPlates(view,ctx,[],1280,720);
    return view._plateHits[0].label;
  }
  assert.equal(label(), 'Scouts · Aim');
  u.moraleState = 'Pinned';
  assert.equal(label(), 'Scouts · Pinned');
  u.moraleState = 'Stable';
  view.camHeight = 350;
  assert.equal(label(), 'SCT');
  view.camHeight = 85;
  view.playerFaction = 'severia';
  assert.equal(label(), 'Scouts');
});

test('a legal precision target is distinct from ground fire and old carbine-only replays', () => {
  const {createGameState,stepGameState} = require('./simCore.js');
  const {getElevationAt} = require('./mapData.js');
  const {drawFireLanes} = require('./fieldMap.js');
  for (const scoutVersion of [1,2]) {
    const state = createGameState({autoStartBattle:true, scoutVersion,
      oreliaLoadout:['otf_scout'],severiaLoadout:['sga_rifle']});
    const [scouts,target] = state.units;
    for (const [u,z] of [[scouts,190],[target,115]])
      Object.assign(u, {x:0, z, y:getElevationAt(0,z), holdFire:true});
    stepGameState(state);
    const label = point => {
      const tags = [];
      drawFireLanes(new Proxy({}, {get:()=>()=>{}}), state, [scouts], [], point,
        (x,z)=>({x,y:z,visible:true}), (p,label)=>tags.push(label), 'orelia');
      return tags.at(-1);
    };
    assert.match(label(target),scoutVersion===2 ? /SNIPER.*75 m \/ 300 m/ : /FOCUS FIRE.*75 m \/ 140 m/);
    assert.match(label({x:target.x,z:target.z}),/AREA FIRE.*75 m \/ 140 m/);
    target.spottedByOrelia = false;
    assert.match(label(target),/CONTACT LOST/);
  }
});
