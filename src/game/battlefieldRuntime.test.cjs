'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const path=require('node:path');
require('./runSimCli.js');
const {compileBattlefield,readBattlefield,paintBattlefield}=require('./battlefieldRuntime.js');
const {battlefieldSource}=require('./battlefieldSource.js');
const data=require('./mapData.js');
const {mapId}=require('./scenario.js');
const stock=battlefieldSource(mapId,data);

test('surface compilation is detached from mutable game data and order of play',()=>{
  const source=structuredClone(stock);
  const plan=compileBattlefield(source);
  const before=paintBattlefield(plan);
  assert.ok(!Object.isFrozen(source.lighting));
  source.lighting.sun.direction[0]+=5;
  source.buildings[0].width+=10;
  source.roads.length=0;
  assert.deepEqual(paintBattlefield(plan),before);
  assert.ok(Object.isFrozen(plan.lighting.sun.direction));
  assert.ok(!('garrisonIds' in plan.buildings[0]));
  assert.ok(!('hp' in plan.buildings[0]));
  const roundTrip=readBattlefield(Object.freeze(JSON.parse(JSON.stringify(plan))),mapId);
  assert.throws(()=>roundTrip.tracks.push({}),TypeError);
  assert.deepEqual(paintBattlefield(roundTrip),before);
});

test('surface contract rejects mixed identities, invalid geometry and incompatible dimensions',()=>{
  const base=compileBattlefield(stock);
  assert.throws(()=>battlefieldSource('other',data),/Wrong battlefield/);
  assert.throws(()=>readBattlefield(base,'other'),/wrong map/);
  for (const [change,reason] of [
    [p=>p.version++,/version/],
    [p=>p.bounds.depth++,/bounds/],
    [p=>p.water='invalid',/river/],
    [p=>p.roads[0].halfWidth=0,/segment/],
    [p=>p.roads[0].x2=NaN,/segment/],
    [p=>p.buildings[1].id=p.buildings[0].id,/footprint/],
    [p=>p.buildings.length=33,/32 building/],
    [p=>p.lighting.sun.direction.fill(0),/lighting/]
  ]) {
    const copy=structuredClone(base);
    change(copy);
    assert.throws(()=>readBattlefield(copy,mapId),reason);
  }
});

test('a new landscape can use the renderer contract without a catalog entry',()=>{
  const plan=compileBattlefield({...stock,id:'fifth',water:'inland',
    bounds:{minX:3,maxX:28,minZ:-9,maxZ:10,width:25,depth:19},
    roads:[],tracks:[{kind:'trail',x1:0,x2:30,z1:0,z2:0,halfWidth:2}],buildings:[]});
  const bytes=paintBattlefield(plan);
  assert.equal(bytes.length,25*19*4);
  assert.ok(bytes[9*25*4+2]<255);
  assert.equal(bytes[9*25*4],255);
});

test('isolated stock map graphs reproduce all road and footprint bytes from dde60d4',()=>{
  const packages=JSON.parse(execFileSync(process.execPath,
    [path.join(__dirname,'../../scripts/compileBattlefields.mjs'),'--json'],{encoding:'utf8'}));
  const hashes=Object.fromEntries(packages.map(({plan,sha256})=>[plan.id,sha256]));
  const expected={
    siversk:'a50cd8aa23043950149e166b03fd430a9a6380a2e9338ee2adc1acebb32d848d',
    orchard:'c33ffea8bb8859d62693a9e84f7c59997fde44070260e74dcfbf675ecd46da03',
    axle:'98d15bb7ac207ab58c71ff5c6e83ab49c67456c41e51477d26f016bf98595f2e',
    laurelgate:'d2807dd9f87180e6657841463a9fcce7c06d4d1379e68eb55dc912744e352884',
  };
  for(const [id,hash] of Object.entries(expected))assert.equal(hashes[id],hash,id);
});
