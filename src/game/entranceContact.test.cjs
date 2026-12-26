const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');
const {createGameState,stepGameState,hasClearShot,fireSolution,canEngage,SIM_TICK_RATE}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');
const {BattleRenderer}=require('./battleRenderer.js');
const {visibleEnemy}=require('./fieldMap.js');

function place(u,x,z) {
  Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:true,waypoints:[],grenades:0});
}
function smokeAtKnob() {
  const s=createGameState({autoStartBattle:true,seed:2026,
    oreliaLoadout:['otf_breach'],severiaLoadout:['sga_support','sga_rifle']});
  const [a,d,other]=s.units,b=s.buildings.find(b=>b.id==='bunker_east_knob');
  const order=(u,orderType)=>({cmd:'ORDER_UNITS',unitIds:[u.id],faction:u.faction,
    x:b.x,z:b.z,orderType,buildingId:b.id});
  place(a,b.x,b.z+21);
  place(d,b.x,b.z);
  place(other,b.x+14,b.z);
  stepGameState(s,[order(d,'GARRISON')]);
  assert.equal(d.garrisonBuildingId,b.id);
  s.smokes.push({x:b.x,z:b.z,radius:24,maxRadius:24,density:1,ttl:420,maxTtl:420});
  place(a,b.x,b.z+6);
  stepGameState(s);
  assert.ok(!a.entranceContact && !d.entranceContact);
  assert.equal(d.spottedByOrelia,false);
  return {s,a,d,other,b,order};
}

function breach() {
  const ctx=smokeAtKnob(), {s,a,d,order}=ctx;
  stepGameState(s,[order(a,'ASSAULT')]);
  assert.ok(a.breach?.progress && d.garrisonBuildingId);
  assert.ok(a.entranceContact && d.entranceContact);
  return ctx;
}

function clear() {
  const ctx=breach(), {s,a,d,b}=ctx;
  for(let i=0;i<10*SIM_TICK_RATE && a.breach;i++) {
    stepGameState(s);
    assert.ok(a.entranceContact && d.entranceContact);
    assert.ok(!d.spottedByOrelia && !a.spottedBySeveria);
    assert.ok(!s.events.some(e=>e.type==='MUZZLE_FLASH'));
  }
  assert.equal(a.garrisonBuildingId,b.id);
  assert.ok(!d.garrisonBuildingId && d.alive);
  assert.equal(s.events.find(e=>e.type==='BUILDING_CLEARED')?.defendersDrivenOut,true);
  return ctx;
}

test('B3 smoke keeps both sides of a real breach on screen without granting a selectable target',()=>{
  const {s,a,d,other,order}=breach();
  assert.ok(!other.entranceContact && !other.spottedByOrelia);
  for(const [viewer,foe] of [[a,d],[d,a]]) {
    const rec={id:foe.id,faction:foe.faction,unitData:foe,root:{visible:true}};
    const r=Object.assign(Object.create(BattleRenderer.prototype),{
      playerFaction:viewer.faction,_unitRecords:new Map([[foe.id,rec]]),
      _plateHits:[{rec,x:0,y:0,w:40,h:20}],_unitTouches:()=>assert.fail('hidden contact was hit-tested')
    });
    assert.ok(r._isUnitVisibleToPlayer(foe,s));
    assert.ok(!visibleEnemy(viewer.faction,foe));
    assert.equal(r._pickUnitAtScreen(5,5,true),null);
    assert.equal(r._pickUnitAtScreen(5,5),null);
    assert.equal(hasClearShot(s,viewer,foe),false);
    assert.equal(canEngage(s,viewer,foe),false);
    assert.equal(fireSolution(s,viewer,foe).reason,'NO_CONTACT');
  }
  stepGameState(s,[order(a,'STOP')]);
  assert.ok(!a.entranceContact && !d.entranceContact);
});

test('contact survives the B3 ownership swap and expires even if smoke persists',()=>{
  const {s,a,d}=clear();
  const remembered=d.lastKnownPos.orelia?.tick;
  for(let i=0;i<SIM_TICK_RATE;i++) {
    stepGameState(s);
    assert.ok(a.entranceContact && d.entranceContact);
  }
  for(let i=0;i<2*SIM_TICK_RATE;i++) stepGameState(s);
  assert.ok(!a.entranceContact && !d.entranceContact && !d.entranceExit);
  assert.equal(d.lastKnownPos.orelia?.tick,remembered);
  assert.ok(!d.spottedByOrelia);
  // Let the cloud disperse on its own. The occupants must not regain a
  // selectable contact until a real sight line opens again.
  for(let i=0;i<900 && s.smokes.length;i++) {
    stepGameState(s);
    assert.ok(!d.entranceContact && !a.entranceContact);
    if (d.spottedByOrelia) assert.ok(hasClearShot(s,a,d));
  }
  assert.equal(s.smokes.length,0);
  assert.ok(d.spottedByOrelia);
});

test('leaving the perimeter immediately breaks contact and cannot reacquire through smoke',()=>{
  const {s,a,d,b}=clear();
  place(d,b.x+24,b.z);
  stepGameState(s);
  assert.ok(!d.entranceExit && !a.entranceContact && !d.entranceContact);
  place(d,b.x+7,b.z);
  stepGameState(s);
  assert.ok(!a.entranceContact && !d.entranceContact && !d.spottedByOrelia);
});

test('a defender who already left the bunker is not reported as driven out',()=>{
  const {s,b,a,d}=breach();
  d.garrisonBuildingId=null;
  b.garrisonIds=[];
  place(d,b.x+22,b.z);
  stepGameState(s);
  assert.equal(a.garrisonBuildingId,b.id);
  assert.equal(s.events.find(e=>e.type==='BUILDING_CLEARED')?.defendersDrivenOut,false);
  assert.ok(!a.entranceContact && !d.entranceContact);
});
