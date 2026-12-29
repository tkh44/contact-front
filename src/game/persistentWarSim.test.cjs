const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,
  computeStateHash,canEngage,getUnitDefinition,hasClearShot}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');
const {screenPoint}=require('./armorEscort.js');
const {planSquadCover}=require('./squadSupport.js');

function place(u,x,z,yaw) {
  Object.assign(u,{x,z,y:getElevationAt(x,z),hullYaw:yaw,targetFacingYaw:yaw});
}
function order(unit,orderType,point) {
  return {cmd:'ORDER_UNITS',faction:unit.faction,orderType,unitIds:[unit.id],
    targetUnitId:point.id,x:point.x,z:point.z};
}
function crossfire(side='orelia',supportVersion=2) {
  const own=side==='orelia'?'otf':'sga',other=own==='otf'?'sga':'otf';
  const group=[own+'_rifle',own+'_support'],hostile=[other+'_rifle',other+'_rifle'];
  const s=createGameState({autoStartBattle:true,seed:2026,supportVersion,
    oreliaLoadout:own==='otf'?group:hostile,severiaLoadout:own==='sga'?group:hostile});
  const [lead,mg]=s.units.filter(u=>u.faction===side);
  const [attacker,decoy]=s.units.filter(u=>u.faction!==side);
  place(lead,0,174,Math.PI); place(mg,-6,190,Math.PI);
  place(attacker,0,98,0); place(decoy,-6,146,0);
  decoy.holdFire=true;
  stepGameState(s,[order(lead,'ATTACK_MOVE',{x:0,z:95}),order(attacker,'FIRE',lead)]);
  return {s,lead,mg,attacker,decoy};
}
for (const side of ['orelia','severia']) {
  test(side+' can bound through friendly MG bursts against the observed shooter',()=>{
    const {s,lead,mg,attacker,decoy}=crossfire(side);
    assert.equal(mg.autoTargetId,decoy.id,'no anticipation of a future shot');
    let firing=false,bounding=false;
    for(let i=1;i<180;i++) {
      stepGameState(s);
      if (mg.coveringBurstId===attacker.id) firing=true;
      if (lead.coveredAdvance) {
        assert.ok(firing,'acquisition alone cannot release the advance');
        bounding ||= lead.boundState.active;
      }
    }
    assert.ok(bounding);
    assert.equal(mg.z,190);
    assert.ok(mg.ammo<mg.maxAmmo);
    assert.ok(lead.z<170,'covering fire lets the team move through contact');
    assert.equal(lead.waypoints.at(-1).z,95);
    const previous=crossfire(side,1);
    for(let i=1;i<180;i++) stepGameState(previous.s);
    assert.ok(previous.lead.z>172);
    assert.equal(previous.mg.autoTargetId,previous.decoy.id);
  });
}

test('no volunteer bypasses orders, a withdrawn contact, a blocked shot or self defence',()=>{
  for(const reason of ['hold','manual','move','self','unseen','blocked','near','pinned','stale','empty']) {
    const {s,lead,mg,attacker,decoy}=crossfire();
    lead.recentAttackerId=attacker.id;
    lead.returnUntilTick=s.tick+100;
    if(reason==='hold') mg.holdFire=true;
    if(reason==='manual') mg.fireOrder={targetUnitId:decoy.id};
    if(reason==='move') mg.waypoints=[{x:0,z:220}];
    if(reason==='self') {mg.recentAttackerId=decoy.id;mg.returnUntilTick=s.tick+90;}
    if(reason==='unseen') attacker.spottedByOrelia=false;
    if(reason==='blocked') s.smokes.push({x:-3,z:142,radius:16,ttl:256,maxTtl:256,density:1});
    if(reason==='near') place(decoy,-6,184,0);
    if(reason==='pinned') mg.moraleState='Pinned';
    if(reason==='stale') lead.returnUntilTick=s.tick;
    if(reason==='empty') mg.ammo=0;
    if(reason==='near') {
      stepGameState(s);
      assert.equal(mg.autoTargetId,decoy.id);
    } else {
      planSquadCover(s,canEngage,getUnitDefinition);
      assert.equal(mg.coveringTargetId,null,reason);
    }
    assert.equal(lead.coveredAdvance,false,reason);
  }
});

function escort(supportVersion=2) {
  const s=createGameState({seed:2026,autoStartBattle:true,supportVersion,
    oreliaLoadout:['otf_tank','otf_engineer'],severiaLoadout:['sga_rifle']});
  const [tank,crew,foe]=s.units;
  place(tank,0,190,Math.PI);place(crew,0,200,Math.PI);place(foe,0,125,0);
  tank.hp=68;tank.holdFire=foe.holdFire=true;
  stepGameState(s,[{cmd:'ESCORT',faction:'orelia',unitIds:[crew.id],vehicleId:tank.id}]);
  return {s,tank,crew,foe};
}
test('an escort under contact steps into full-rate repair range without extra parts or shots',()=>{
  const old=escort(1),now=escort();
  for (const {s} of [old,now]) for(let i=1;i<180;i++) stepGameState(s);
  assert.ok(Math.hypot(now.crew.x-now.tank.x,now.crew.z-now.tank.z)<=6);
  assert.ok(now.tank.hp>old.tank.hp);
  assert.equal(now.tank.hp-68,90-now.crew.repairParts);
  assert.equal(now.crew.autoTargetId,now.foe.id);
  assert.ok(now.crew.ammo<now.crew.maxAmmo);
});
function disabled() {
  const {s,tank,crew,foe}=escort();
  Object.assign(tank,{recentAttackerId:foe.id,returnUntilTick:151,
    immobilized:true,lastHullHit:{tick:1}});
  return {s,tank,crew,foe};
}
test('a new track loss under visible fire gets one screen, followed by automatic recovery',()=>{
  const s=createGameState({seed:2026,autoStartBattle:true,
    oreliaLoadout:['otf_tank','otf_engineer'],severiaLoadout:['sga_tank']});
  const [tank,crew,foe]=s.units;
  place(tank,0,190,0);place(crew,0,200,0);place(foe,0,125,0);
  tank.hp=220;tank.holdFire=true;tank.eraBlocks=0;foe.turretYaw=0;
  const orders=[{cmd:'ESCORT',faction:crew.faction,unitIds:[crew.id],vehicleId:tank.id},order(foe,'FIRE',tank)];
  const events=[];
  for(let i=0;i<150;i++) {
    stepGameState(s,i?[]:orders);
    for(const event of s.events) {
      if (event.type==='HULL_DAMAGE' && event.immobilized ||
          event.type==='ESCORT_SMOKE' || event.type==='MOBILITY_RESTORED') events.push([event.type,s.tick]);
    }
  }
  assert.deepEqual(events.map(([type])=>type),['HULL_DAMAGE','ESCORT_SMOKE','MOBILITY_RESTORED']);
  assert.equal(events[1][1]-events[0][1],11);
  assert.ok(s.smokes[0].z>foe.z && s.smokes[0].z<tank.z);
  assert.equal(crew.smokeCharges,2);
  assert.equal(tank.smokeCharges,2);
  assert.equal(tank.immobilized,false);
});
test('no automatic track screen on hidden threats, old hits, an existing screen or the last charge',()=>{
  for(const why of ['old','hidden','reserve','already','legacy','hold','noHit','mobile','blocked']) {
    const {s,tank,crew,foe}=disabled();
    s.tick=20;
    assert.ok(screenPoint(s,crew,tank,11,hasClearShot));
    if(why==='old')s.tick=80;
    if(why==='blocked')s.smokes.push({x:0,z:145,ttl:180,radius:9,density:1});
    if(why==='hidden')foe.spottedByOrelia=false;
    if(why==='reserve')crew.smokeCharges=1;
    if(why==='already')s.smokes.push({x:0,z:172,ttl:400,radius:14});
    if(why==='legacy')s.supportVersion=1;
    if(why==='hold')crew.holdFire=true;
    if(why==='noHit')delete tank.lastHullHit;
    if(why==='mobile')tank.immobilized=false;
    assert.equal(screenPoint(s,crew,tank,11,hasClearShot),null,why);
  }
});

test('record and resume keep the original support behavior across ruleset 3 saves',()=>{
  const opts={seed:2026,autoStartBattle:true};
  const current=createReplayRecorder(opts).initialOpts;
  assert.equal(current.supportVersion,2);
  const old={...current};
  delete old.supportVersion;
  assert.equal(createGameState(old).supportVersion,1);
  assert.equal(createReplayRecorder(old).initialOpts.supportVersion,1);
  for(const initial of [current,old]) {
    const tape=createReplayRecorder(initial),s=createGameState(initial);
    const crew=s.units.find(u=>u.typeId==='otf_engineer'),tank=s.units.find(u=>u.typeId==='otf_tank');
    const orders=[{cmd:'ESCORT',faction:'orelia',unitIds:[crew.id],vehicleId:tank.id},order(tank,'MOVE',{x:0,z:193})];
    tape.record(1,orders);
    for(let i=0;i<180;i++) stepGameState(s,i?[]:orders);
    assert.equal(computeStateHash(stepReplayPlayback(tape.finalize(s),s.tick)),computeStateHash(s));
  }
});
