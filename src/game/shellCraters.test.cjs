'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState}=require('./simCore.js');
const {recordShellCrater}=require('./shellCraters.js');
const {getElevationAt,getRiverZCenter,FORD_BOUNDS}=require('./mapData.js');

function field(version=2) {
  const state=createGameState({autoStartBattle:true,mortarVersion:version,
    oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_command']});
  for (const u of state.units) u.holdFire=true;
  return state;
}

test('near-identical bursts share cover slots, larger shells displace smaller bowls',()=>{
  const s=field();
  for (const [mm,radius] of [[60,1.35],[82,1.85],[120,2.65]]) {
    recordShellCrater(s,120,220,mm,'mortar_he');
    recordShellCrater(s,120.1,220,60,'mortar_he');
    assert.equal(s.craters.length,1);
    assert.equal(s.craters[0].radius,radius);
    assert.equal(s.craters[0].caliberMm,mm);
  }
  recordShellCrater(s,124,220,60,'mortar_he');
  assert.equal(s.craters.length,2);
});

test('a mortar explosion on a roof, water, bridge or ford does not excavate soil',()=>{
  const s=field(), roof=s.buildings.find(b=>!b.passable);
  for (const [x,z] of [[roof.x,roof.z],[0,0],[100,getRiverZCenter(100)],
    [(FORD_BOUNDS.minX+FORD_BOUNDS.maxX)/2,(FORD_BOUNDS.minZ+FORD_BOUNDS.maxZ)/2]]) {
    recordShellCrater(s,x,z,82,'mortar_he');
  }
  assert.equal(s.craters.length,0);
});

test('the 97th impact preserves occupied holes and refreshes cover at stationary squads',()=>{
  const s=field(),[rifles,defenders]=s.units;
  Object.assign(rifles,{x:120,z:220,y:getElevationAt(120,220)});
  for (let i=0;i<96;i++) s.craters.push({id:'old'+i,x:-400+i*3,z:220,radius:1.85,cover:.42});
  Object.assign(s.craters[0],{x:defenders.x,z:defenders.z});
  stepGameState(s);
  const open=rifles.cover;
  recordShellCrater(s,120,220,82,'mortar_he');
  assert.equal(s.craters.length,96);
  assert.equal(s.craters[0].id,'old0');
  assert.equal(s.craters[1].id,'old2');
  stepGameState(s);
  assert.ok(rifles.cover>open);
  assert.ok(rifles.soldiers.some(s=>s.coverKind==='crater'));
});

test('old recordings preserve the original fixed radii, entity sequence and 96-crater cutoff',()=>{
  const s=field(1),id=s.nextEntityId;
  for (let i=0;i<100;i++) recordShellCrater(s,120,220,82,'mortar_he');
  assert.equal(s.craters.length,96);
  assert.equal(s.nextEntityId,id+96);
  assert.ok(s.craters.every(c=>c.radius===2.9));
});
