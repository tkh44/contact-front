'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {showStrike,passLabel}=require('./airSupport.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

const options={
  autoStartBattle:true,seed:2026,battlefieldVersion:4,movementVersion:2,
  oreliaLoadout:['otf_rifle','otf_mortar_he'],severiaLoadout:['sga_rifle']
};
const call=(x,z,axis)=>({cmd:'CALL_OFFMAP',strikeKind:'he',flight:'strafe',axis,x,z,faction:'orelia'});

// Exercise the entire approach and both 13-burst passes, including the squad's
// reactions in the intervals between impacts. Hold both sides' other fire.
function pass(seed,position='open',axis=2,battlefieldVersion=4) {
  const tank=position==='tank';
  const state=createGameState({...options,seed,battlefieldVersion,severiaLoadout:[tank?'sga_tank':'sga_rifle']});
  for (const u of state.units) u.holdFire=true;
  const team=state.units[1];
  state.forests=[];
  state.props=[];
  const [x,z]=position==='trench' ? [31,88] : [0,200];
  Object.assign(team,{x,z,y:getElevationAt(x,z),weaponYaw:0,hullYaw:0,targetFacingYaw:0,deployProne:position==='prone'});
  if (position==='house') {
    const b=state.buildings.find(b=>b.kind==='house');
    Object.assign(b,{x,z,hp:500,maxHp:500,state:'intact',garrisonIds:[team.id],cover:.72});
    team.garrisonBuildingId=b.id;
  }
  const offset=position==='miss' ? 18 : position==='graze' ? 9 : 0;
  stepGameState(state,[call(x,z+offset,axis)]);
  while (state.tick<225 && !state.done) stepGameState(state);
  const killed=team.maxCount-team.aliveCount;
  assert.equal(state.factions.orelia.stats.killsInfantry,killed);
  return {killed,injured:team.soldiers.filter(s=>s.alive && s.injured).length,
    damage:team.maxHp-team.hp,suppression:team.suppression,
    wall:position==='house' ? 500-state.buildings.find(b=>b.kind==='house').hp : 0};
}

test('one air call schedules two independent passes along the same drawn bearing',()=>{
  const state=createGameState(options);
  const stock=state.factions.orelia.offmap;
  const before=stock.he;
  stepGameState(state,[call(0,200,2.2),call(0,200,1)]);
  assert.equal(stock.he,before-1);
  assert.equal(state.events.filter(e=>e.type==='OFFMAP_CALLED').length,1);
  const [lead,wing]=state.pendingStrikes;
  assert.notEqual(lead.id,wing.id);
  assert.deepEqual(wing,{...lead,pass:2,leadId:lead.id,id:wing.id,impactTick:180,nextShellTick:180});
  assert.equal(lead.pass,1);
  assert.equal(lead.axis,2.2);
  assert.deepEqual(state.pendingStrikes.filter(s=>showStrike(state,s)),[lead]);
  assert.equal(passLabel(state,lead),'Strafe 1/2');
  const bursts=[];
  while(state.tick<260 && !state.done) {
    stepGameState(state);
    if (state.tick===139) assert.deepEqual(state.pendingStrikes.filter(s=>showStrike(state,s)),[wing]);
    for (const e of state.events) if (e.kind==='strafe' && e.type==='EXPLOSION') bursts.push(state.tick);
  }
  assert.deepEqual(bursts,[102,180].flatMap(first=>Array.from({length:13},(_,i)=>first+3*i)));
  assert.deepEqual(state.pendingStrikes,[]);
});

test('one burst splashes adjacent soldiers, falling off to no wounds at four metres',()=>{
  const state=createGameState(options);
  const team=state.units[1];
  for(const u of state.units) u.holdFire=true;
  stepGameState(state,[call(24,200,2)]);
  while(state.tick<101) stepGameState(state);
  state.pendingStrikes[0].scatter=0;
  const soldiers=team.soldiers;
  const ranges=[.4,1.5,2.8,4,5.8];
  soldiers.forEach((s,i)=>Object.assign(s,{worldX:ranges[i] ?? 14,worldZ:200}));
  stepGameState(state);
  const hp=soldiers.map(s=>s.hp);
  assert.ok(hp[0]<hp[1] && hp[1]<hp[2] && hp[2]<hp[3]);
  assert.ok(hp.slice(3).every(v=>v===100));
});

test('centred passes hurt exposed troops more than prone or entrenched teams',()=>{
  let killed=0,injured=0,crossing=0,prone=0,trench=0;
  const seeds=64;
  for(let seed=2026;seed<2026+seeds;seed++) {
    const open=pass(seed);
    assert.ok(open.killed>0 && open.killed<=7);
    assert.ok(open.suppression>=60);
    killed+=open.killed;
    injured+=open.injured;
    crossing+=pass(seed,'open',0).killed;
    prone+=pass(seed,'prone').killed;
    trench+=pass(seed,'trench').killed;
  }
  assert.ok(killed>=3*seeds && killed<=5*seeds);
  assert.ok(injured>=2*seeds && injured<=5*seeds);
  assert.ok(trench<seeds && trench<prone && prone<killed && crossing<killed);
});

test('two passes share the previous hard-target damage budget and leave distant teams safe',()=>{
  let armor=0,roof=0,oldArmor=0,oldRoof=0;
  for(let seed=2026;seed<2042;seed++) {
    const house=pass(seed,'house');
    assert.equal(house.killed+house.injured,0);
    roof+=house.wall;
    oldRoof+=pass(seed,'house',2,3).wall;
    armor+=pass(seed,'tank').damage;
    oldArmor+=pass(seed,'tank',2,3).damage;
    assert.equal(pass(seed,'graze').damage,0);
    assert.equal(pass(seed,'miss').damage,0);
  }
  assert.ok(armor>0 && armor<=oldArmor*1.25);
  assert.ok(roof>0 && roof<=oldRoof*1.25);
});

test('seek through a gun run preserves both the original v3 tape and new casualty rules',()=>{
  for (const battlefieldVersion of [3,4]) {
    const opts={...options,battlefieldVersion};
    const state=createGameState(opts),rec=createReplayRecorder(opts);
    const {x,z}=state.units[1];
    const orders=[call(x,z,2)];
    rec.record(1,orders);
    stepGameState(state,orders);
    while(state.tick<(battlefieldVersion===3 ? 160 : 258) && !state.done) stepGameState(state);
    const tape=JSON.parse(JSON.stringify(rec.finalize(state)));
    assert.equal(tape.initialOpts.battlefieldVersion,battlefieldVersion);
    if (battlefieldVersion===3) assert.equal(tape.finalHash,'0x3096B5F7'); // d05bf57
    else assert.ok(state.units[1].aliveCount<12);
    for(const tick of battlefieldVersion===3 ? [119] : [119,152,196]){
      const mid=stepReplayPlayback(tape,tick);
      assert.equal(computeStateHash(stepReplayPlayback(tape,tape.finalTick,mid)),tape.finalHash);
    }
  }
});
