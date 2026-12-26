const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,SIM_TICK_RATE}=require('./simCore.js');
const {buildingIntel,buildingLabel}=require('./garrison.js');
const {getElevationAt}=require('./mapData.js');

function fixture() {
  const s=createGameState({autoStartBattle:true,seed:2026,
    oreliaLoadout:['otf_rifle','otf_breach','otf_engineer'],severiaLoadout:['sga_rifle']});
  const p=s.fieldPosts[0];
  const [a,b,c,d]=s.units;
  for(const [u,dx,dz] of [[a,0,30],[b,5,34],[c,-5,36],[d,0,0]]) {
    const x=p.x+dx,z=p.z+dz;
    Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:true,waypoints:[]});
  }
  const order=(u,orderType='GARRISON')=>({cmd:'ORDER_UNITS',unitIds:[u.id],faction:u.faction,
    buildingId:p.id,x:p.x,z:p.z,orderType,facingYaw:Math.PI});
  return {s,p,a,b,c,d,order};
}

test('two incoming FOB reservations exclude a third squad and STOP immediately frees its place',()=>{
  const {s,p,a,b,c,order}=fixture();
  stepGameState(s,[order(a),order(b),order(c)]);
  assert.equal(buildingIntel(s,p,'orelia').reserved,2);
  assert.equal(c.waypoints.length,0);
  assert.ok(s.events.some(ev=>ev.unitId===c.id && ev.reason==='GARRISON_FULL'));
  assert.deepEqual(p.garrisonIds,[]);
  stepGameState(s,[order(a,'STOP'),order(c)]);
  assert.equal(a.waypoints.length,0);
  assert.equal(c.waypoints.at(-1).buildingId,p.id);
  assert.equal(buildingIntel(s,p,'orelia').reserved,2);
});

test('hidden FOB occupants and hostile orders disclose no intel or reservation information',()=>{
  const {s,p,a,d,order}=fixture();
  const empty=buildingIntel(s,p,a.faction);
  stepGameState(s,[order(d)]);
  assert.equal(d.garrisonBuildingId,p.id);
  d.spottedByOrelia=false;
  const hidden=buildingIntel(s,p,a.faction,[order(d)]);
  assert.deepEqual(hidden,empty);
  assert.equal(buildingLabel(p,hidden),buildingLabel(p,empty));
  assert.equal(buildingIntel(s,p,a.faction,[order(a)]).reserved,1);
  d.spottedByOrelia=true;
  assert.equal(buildingIntel(s,p,a.faction).enemy,true);
  assert.match(buildingLabel(p,buildingIntel(s,p,a.faction)),/HOSTILE/);
});

test('a defended FOB must be cleared before entry and the displaced team withdraws alive',()=>{
  const {s,p,b,d,order}=fixture();
  stepGameState(s,[order(d)]);
  Object.assign(b,{x:p.x,z:p.z+6,y:getElevationAt(p.x,p.z+6)});
  b.grenades=0;
  stepGameState(s,[order(b,'ASSAULT')]);
  assert.ok(s.events.some(e=>e.type==='BUILDING_BREACH' && e.defending));
  assert.ok(b.breach?.progress>0 && !b.garrisonBuildingId);
  assert.deepEqual(p.garrisonIds,[d.id]);
  const replay=structuredClone(s);
  let cleared=false;
  for(let i=0;i<12*SIM_TICK_RATE && !cleared;i++) {
    stepGameState(s);
    stepGameState(replay);
    cleared=s.events.some(e=>e.type==='BUILDING_CLEARED' && e.buildingId===p.id);
  }
  assert.ok(cleared);
  assert.deepEqual(p.garrisonIds,[b.id]);
  assert.equal(b.garrisonBuildingId,p.id);
  assert.ok(d.alive && !d.garrisonBuildingId && d.suppression>55);
  assert.equal(computeStateHash(s),computeStateHash(replay));
});
