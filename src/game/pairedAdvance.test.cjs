'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,stepReplayPlayback}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

function start(side='orelia',pairVersion=2) {
  const opts={autoStartBattle:true,seed:2026,pairVersion,
    oreliaLoadout:Array(side==='orelia'?2:1).fill('otf_rifle'),
    severiaLoadout:Array(side==='orelia'?1:2).fill('sga_rifle')};
  const s=createGameState(opts);
  const [a,b]=s.units.filter(u=>u.faction===side);
  const foe=s.units.find(u=>u.faction!==side);
  const pos=(u,x,z)=>Object.assign(u,{x,z,y:getElevationAt(x,z),hullYaw:Math.PI,targetFacingYaw:Math.PI});
  pos(a,-6,180);pos(b,6,180);pos(foe,0,70);foe.holdFire=true;
  const cmd={cmd:'ORDER_UNITS',faction:side,unitIds:[a.id,b.id],orderType:'ATTACK_MOVE',x:0,z:85};
  stepGameState(s,[cmd]);
  return {a,b,s,cmd,opts};
}
for (const side of ['orelia','severia']) test(side+' exchanges overwatch on an advance and spends real ammunition',()=>{
  const {s,a,b}=start(side);
  const roles=[];
  for(let i=0;i<510;i++) {
    stepGameState(s);
    if (!a.pairHold && !b.pairHold) continue;
    assert.notEqual(a.pairHold,b.pairHold);
    const cover=a.pairHold?a:b;
    const moving=cover===a?b:a;
    if (moving.coveredAdvance && roles.at(-1)!==cover.id) {
      assert.ok(cover.ammo<cover.maxAmmo);
      roles.push(cover.id);
    }
  }
  assert.ok(roles.length>=3,JSON.stringify(roles));
  assert.ok(Math.max(a.z,b.z)<170);
});

test('no waiting on a broken pair, a different order, a pinned team or a blocked lane',()=>{
  for (const why of ['stop','pinned','empty','smoke','hold','lost']) {
    const {s,a,b,cmd}=start();
    for(let i=0;i<50;i++) stepGameState(s);
    assert.ok(a.pairHold||b.pairHold);
    if(why==='pinned') a.moraleState='Pinned';
    if(why==='empty') a.ammo=0;
    if(why==='hold') a.holdFire=true;
    if(why==='smoke') s.smokes.push({x:0,z:135,radius:22,density:1,ttl:300,maxTtl:300});
    if(why==='lost') s.units.at(-1).spottedByOrelia=false;
    stepGameState(s,why==='stop'?[{...cmd,unitIds:[a.id],orderType:'STOP'}]:[]);
    assert.ok(!a.pairHold && !b.pairHold,why);
  }
});

test('unversioned old replays retain solo advance while new paired orders round-trip',()=>{
  const {opts,cmd}=start();
  const rec=createReplayRecorder(opts), s=createGameState(opts);
  rec.record(1,[cmd]);
  stepGameState(s,[cmd]);
  assert.ok(s.units[0].waypoints[0].boundWith);
  for(let i=0;i<80;i++) stepGameState(s);
  const replay=JSON.parse(JSON.stringify(rec.finalize(s)));
  assert.equal(computeStateHash(stepReplayPlayback(replay,s.tick)),replay.finalHash);
  delete replay.initialOpts.pairVersion;
  assert.equal(stepReplayPlayback(replay,1).units[0].waypoints[0].boundWith,undefined);
});
