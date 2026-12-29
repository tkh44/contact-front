'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

const options={
  autoStartBattle:true,seed:2026,battlefieldVersion:4,movementVersion:2,
  oreliaLoadout:['otf_rifle','otf_mortar_he'],severiaLoadout:['sga_rifle']
};
const call=(x,z,axis)=>({cmd:'CALL_OFFMAP',strikeKind:'he',flight:'strafe',axis,x,z,faction:'orelia'});

// Exercise the entire approach and all 13 bursts, including the squad's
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
  while (state.tick<146 && !state.done) stepGameState(state);
  const killed=team.maxCount-team.aliveCount;
  assert.equal(state.factions.orelia.stats.killsInfantry,killed);
  return {killed,injured:team.soldiers.filter(s=>s.alive && s.injured).length,
    damage:team.maxHp-team.hp,suppression:team.suppression};
}

test('a well aligned run inflicts casualties without wiping a full exposed squad',()=>{
  let casualties=0,crossing=0,prone=0;
  const seeds=16;
  for(let seed=2026;seed<2026+seeds;seed++) {
    const open=pass(seed);
    assert.ok(open.killed>=1 && open.killed<=6);
    assert.ok(open.suppression>=60);
    casualties+=open.killed;
    crossing+=pass(seed,'open',0).killed;
    prone+=pass(seed,'prone').killed;
    const trench=pass(seed,'trench');
    assert.ok(trench.killed<open.killed && trench.suppression>0);
  }
  assert.ok(casualties>=2*seeds && casualties<=5*seeds);
  assert.ok(prone<casualties && crossing<casualties);
});

test('a graze, a roof hit and an armored target keep the previous blast rules',()=>{
  for(let seed=2026;seed<2034;seed++) {
    for(const position of ['house','tank','graze']) {
      const current=pass(seed,position);
      assert.deepEqual(current,pass(seed,position,2,3));
    }
    assert.equal(pass(seed,'miss').damage,0);
  }
});

test('seek through a gun run preserves both the original v3 tape and new casualty rules',()=>{
  for (const battlefieldVersion of [3,4]) {
    const opts={...options,battlefieldVersion};
    const state=createGameState(opts),rec=createReplayRecorder(opts);
    const {x,z}=state.units[1];
    const orders=[call(x,z,2)];
    rec.record(1,orders);
    stepGameState(state,orders);
    while(state.tick<160 && !state.done) stepGameState(state);
    const tape=JSON.parse(JSON.stringify(rec.finalize(state)));
    assert.equal(tape.initialOpts.battlefieldVersion,battlefieldVersion);
    if (battlefieldVersion===3) assert.equal(tape.finalHash,'0x3096B5F7'); // d05bf57
    else assert.ok(state.units[1].aliveCount<12);
    const mid=stepReplayPlayback(tape,119);
    assert.equal(computeStateHash(stepReplayPlayback(tape,160,mid)),tape.finalHash);
  }
});
