const {test} = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,SIM_TICK_RATE} = require('./simCore.js');
const {ticketForecast,controlReview,flagStatus,observeFlag} = require('./battleHistory.js');
const {idleUnits} = require('./commandPlan.js');
const {reviewPanel} = require('./reviewPanel.js');

test('an attack warns the defending side once and records neutralization before capture', () => {
  const state = createGameState({autoStartBattle:true,oreliaLoadout:['otf_command'],severiaLoadout:['sga_rifle']});
  const vl=state.vls[0], [,foe] = state.units;
  Object.assign(vl,{owner:'orelia',capture:100});
  Object.assign(foe,{x:vl.x,z:vl.z});
  const alerts=[];
  for (let i=0;i<20*SIM_TICK_RATE;i++) {
    stepGameState(state);
    alerts.push(...state.events.filter(e=>e.type==='FLAG_THREAT'));
    if (!i) {
      assert.equal(flagStatus(vl,'orelia'),'At risk');
      assert.equal(flagStatus(vl,'severia'),'Clearing');
    }
  }
  assert.deepEqual(alerts.map(e=>e.faction),['orelia']);
  const {events,initial,key}=controlReview(state);
  assert.equal(initial,1);
  assert.deepEqual(events.map(e=>e.after),[null,'severia']);
  assert.equal(key.lead,-1);
  assert.equal(key.flag,vl);
  const review = reviewPanel(state,SIM_TICK_RATE,String,true);
  assert.match(review.html,/Orelia lost Span/);
  assert.match(review.html,/Severia took Span/);
  assert.equal(review.choices.length,2);
});

test('two simultaneous captures that cancel do not manufacture a change of lead',()=>{
  const state={tick:25,events:[],vls:[],factions:{orelia:{score:15},severia:{score:15}}};
  for (const owner of ['orelia','severia']) {
    const vl={id:owner,owner,points:15,capture:owner==='orelia'?65:-65};
    state.vls.push(vl);
    observeFlag(state,vl,null,0,SIM_TICK_RATE);
  }
  assert.ok(controlReview(state).events.every(e=>!e.changed && !e.lead));
  assert.equal(ticketForecast(state),null);
  state.factions.orelia.score=40;
  state.factions.severia.tickets=115;
  const forecast=ticketForecast(state);
  assert.equal(forecast.side,'severia');
  assert.ok(Math.abs(forecast.seconds-100)<=1);
});

test('seeking into a real replay reconstructs changes of control exactly once',()=>{
  const opts={seed:72,autoStartBattle:true,oreliaLoadout:['otf_tank'],severiaLoadout:['sga_command']};
  const st=createGameState(opts),record=createReplayRecorder(opts);
  const tank=st.units.find(u=>u.faction==='orelia' && u.modelKey==='tank');
  const commands=[{cmd:'ORDER_UNITS',orderType:'MOVE',faction:'orelia',unitIds:[tank.id],x:0,z:0}];
  record.record(1,commands);
  stepGameState(st,commands);
  while (st.tick<50*SIM_TICK_RATE && !st.done) stepGameState(st);
  const history=record.finalize(st);
  const {key}=controlReview(st);
  assert.ok(key && key.tick>10*SIM_TICK_RATE);
  const start=stepReplayPlayback(history,key.tick-10*SIM_TICK_RATE);
  assert.equal(start.controlHistory?.length || 0,0);
  stepReplayPlayback(history,st.tick,start);
  assert.deepEqual(start.controlHistory,st.controlHistory);
});

test('idle cycling excludes guards, garrisons, ambushes, pressure, targets and pending orders',()=>{
  const st=createGameState({autoStartBattle:true});
  const all=idleUnits(st,'orelia',[]);
  assert.ok(all.length>=8);
  const [guard,inside,ambush,pin,aim,planned,fire,repair]=all;
  Object.assign(guard,{x:st.vls[0].x,z:st.vls[0].z});
  inside.garrisonBuildingId='house';
  ambush.holdFire=true;
  pin.moraleState='Pinned';
  aim.autoTargetId='target';
  fire.fireOrder={x:0,z:0};
  repair.repairingId='tank';
  assert.deepEqual(idleUnits(st,'orelia',[{unitIds:[planned.id]}]),all.slice(8));
});
