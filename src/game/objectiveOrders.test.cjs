'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {createGameState,stepGameState,SIM_TICK_RATE:hz,computeStateHash,createReplayRecorder,
  stepReplayPlayback,seekCoverPoint,getCoverPreviewSpots}=require('./simCore.js');
const {markObjective,previewOrders}=require('./objectiveOrders.js');
const {controlsObjective}=require('./objectiveDefense.js');
const {earthworkAt,EARTHWORKS}=require('./earthworks.js');
const {idleUnits}=require('./commandPlan.js');
const {watching}=require('./garrison.js');

function advance(s,n,orders=[]) {
  for(let i=0;i<n;i++)stepGameState(s,i===0?orders:[]);
}

function flagOrder(state,units,orderType='ATTACK_MOVE') {
  const {x,z}=state.vls[0];
  return markObjective(state,{cmd:'ORDER_UNITS',unitIds:units.map(u=>u.id),faction:units[0].faction,x,z,orderType});
}

for(const side of ['orelia','severia']) {
  test(side+' flag orders reserve distinct sites, match the map preview and replay to settled defenses',()=>{
    const opts={autoStartBattle:true,playerFaction:side,seed:2026};
    const s=createGameState(opts), flag=s.vls[0];
    const [officer,rifles,,mg,tank]=s.units.filter(u=>u.faction===side);
    const orders=[flagOrder(s,[officer],'MOVE'),flagOrder(s,[mg,rifles,tank])];
    const log=createReplayRecorder(opts);
    log.record(1,orders);
    const preview=previewOrders(s,orders);
    assert.equal(preview.length,4);
    assert.equal(new Set(preview.map(c=>c.x+','+c.z)).size,4);
    assert.ok(preview.some(c=>c.buildingId));
    assert.ok(preview.some(c=>earthworkAt(c.x,c.z)?.kind==='trench'));
    stepGameState(s,orders);
    assert.ok(!s.events.some(e=>e.type==='ORDER_REJECTED'));
    for(const c of preview) {
      const u=s.units.find(t=>t.id===c.unitIds[0]);
      const end=u.waypoints.at(-1);
      assert.equal(end.buildingId,c.buildingId || null);
      assert.ok(Math.hypot(end.x-c.x,end.z-c.z)<.1);
      assert.ok(!u.isVehicle || !end.buildingId);
    }
    advance(s,85*hz);
    assert.equal(flag.owner,side);
    for(const u of [officer,rifles,mg]) {
      assert.ok(controlsObjective(s,flag,u));
      assert.ok(watching(u,flag));
      assert.ok(u.cover>=.6);
      assert.ok(!idleUnits(s,side,[]).includes(u));
    }
    assert.equal(computeStateHash(stepReplayPlayback(log,s.tick)),computeStateHash(s));
  });
}

test('explicit facing, a precise nearby spot, enemy focus and shell missions override flag placement',()=>{
  const s=createGameState({autoStartBattle:true});
  const {objectiveId,...base}=flagOrder(s,[s.units[1]]);
  assert.equal(objectiveId,s.vls[0].id);
  for(const override of [{facingYaw:0},{x:12},{targetUnitId:'severia_1'},{orderType:'FIRE'},
    {buildingId:'bldg_post_office'},{orderType:'FAST_MOVE'},{orderType:'SNEAK'}]) {
    const cmd={...base,...override};
    assert.equal(markObjective(s,cmd),cmd);
  }
});

test('a team in the bakery outside the ring contests the Junction and outweighs a squad in the road',()=>{
  const s=createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']});
  const [team,foe]=s.units, flag=s.vls[0], b=s.buildings.find(b=>b.id==='bldg_bakery');
  assert.ok(Math.hypot(b.x-flag.x,b.z-flag.z)>flag.radius);
  Object.assign(team,{x:b.x,z:b.z,holdFire:true,garrisonBuildingId:b.id,windowYaw:Math.atan2(-b.x,-b.z)});
  // Standard rifle teams now have equal headcounts. Give the defender a casualty.
  team.soldiers[2].alive = false; team.soldiers[2].hp = 0; team.hp -= 100; team.aliveCount--;
  b.garrisonIds.push(team.id);
  Object.assign(foe,{x:flag.x,z:flag.z,holdFire:true});
  advance(s,hz);
  assert.ok(flag.contested && flag.capture>0);
  team.windowYaw+=Math.PI;
  const before=flag.capture;
  advance(s,hz);
  assert.ok(flag.capture<before,'larger enemy squad gains ground when the windows face away');
  assert.equal(controlsObjective(s,flag,{...team,garrisonBuildingId:null}),false);
});

test('a squad occupies the excavated floor, benefits from cover and holds from outside the circle',()=>{
  const s=createGameState({autoStartBattle:true});
  const team=s.units[1],flag=s.vls[0];
  for (const kind of ['crater','trench']) {
    const w=EARTHWORKS.find(w=>w.kind===kind && Math.hypot(w.x,w.z)>flag.radius && controlsObjective(s,flag,w));
    assert.ok(w);
    const pos=seekCoverPoint(s,team,w.x,w.z);
    assert.ok(pos.cover>=w.cover);
    Object.assign(team,{x:w.x,z:w.z,holdFire:true});
    const positions=getCoverPreviewSpots(s,w.x,w.z,0,team.aliveCount);
    advance(s,2);
    assert.ok(team.cover>=w.cover);
    for(const [i,member] of team.soldiers.entries()) {
      assert.equal(earthworkAt(member.worldX,member.worldZ),w);
      assert.equal(member.worldX,positions[i].x);
      assert.equal(member.worldZ,positions[i].z);
    }
    assert.equal(controlsObjective(s,flag,{...team,isVehicle:true}),false);
    assert.ok(flag.capture>0);
  }
});

test('manual entry watches the flag from the far side unless the player sets a facing',()=>{
  const s=createGameState({autoStartBattle:true});
  const u=s.units[1], vl=s.vls[0], b=s.buildings.find(b=>b.id==='bldg_windmill');
  const cmd={cmd:'ORDER_UNITS',orderType:'GARRISON',unitIds:[u.id],faction:u.faction,buildingId:b.id,x:b.x,z:b.z};
  stepGameState(s,[cmd]);
  const yaw=u.waypoints.at(-1).facingYaw;
  assert.ok(watching({...b,garrisonBuildingId:b.id,windowYaw:yaw},vl));
  stepGameState(s,[{...cmd,facingYaw:-1}]);
  assert.equal(u.waypoints.at(-1).facingYaw,-1);
});
