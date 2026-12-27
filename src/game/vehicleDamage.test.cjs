'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { armorImpact } = require('./armor.js');
const { crewSolution } = require('./crewWeapons.js');
const { getUnitDefinition, SIM_TICK_RATE } = require('./simCore.js');
const {
  componentInfo, damageComponent, serviceComponent, componentSteps, COMPONENT_STEPS
} = require('./vehicleDamage.js');

function hull(typeId='otf_tank') {
  const def=getUnitDefinition(typeId);
  return { ...def, id:'orelia_3', hp:Math.round(def.maxHp*.55), coaxAmmo:def.modelKey==='tank'?36:0 };
}

test('each active component alters just one handling parameter and has a distinct replay code',()=>{
  const codes=new Set();
  const effects={
    optics:['sight',.8], traverse:['traverse',.7], engine:['speed',.76],
    tracks:['speed',.64], secondary:['secondary',1.5], crew:['reload',1.3], smoke:['smoke',1.5]
  };
  for(const [key,[parameter,multiplier]] of Object.entries(effects)) {
    const {label,effect,code,...handling}=componentInfo({damagedComponent:key});
    assert.ok(label && effect && Number.isInteger(code));
    codes.add(code);
    assert.deepEqual(handling,{[parameter]:multiplier});
  }
  assert.equal(codes.size,7);
  for(const u of [null,{},hull(),{damagedComponent:'constructor'}]) {
    assert.equal(componentInfo(u),null);
    assert.equal(componentSteps(u),0);
  }
});

test('aspect influences fault type without changing hull damage, ERA, or subsequent repair progress',()=>{
  const sample=arc=>{
    const counts=new Map();
    for(let tick=0;tick<512;tick++) {
      const u=hull(), before={...u};
      const key=damageComponent(u,'tank_ap',arc,135,tick);
      const replay=JSON.parse(JSON.stringify(before));
      assert.equal(damageComponent(replay,'tank_ap',arc,135,tick),key);
      counts.set(key,(counts.get(key)||0)+1);
      if(!key) {
        assert.deepEqual(u,before);
        continue;
      }
      assert.deepEqual(u,{...before,damagedComponent:key,componentService:0});
      assert.equal(serviceComponent(u),null);
      assert.equal(componentSteps(u),COMPONENT_STEPS-1);
      assert.equal(damageComponent(u,'atgm','side',110,tick+56),key);
      assert.equal(componentSteps(u),COMPONENT_STEPS-1);
    }
    return counts;
  };
  const front=sample('front'),rear=sample('rear'),side=sample('side');
  assert.ok(front.get('optics')>front.get('crew') && !front.has('engine'));
  assert.ok(rear.get('engine')>rear.get('traverse') && !rear.has('optics'));
  assert.ok(side.get('tracks')>side.get('engine'));
  assert.equal(new Set([...front.keys(),...rear.keys(),...side.keys()]).size,8);
  for(const dist of [front,side,rear]) assert.ok(dist.get(null)>150 && dist.get(null)<280);
});

test('only fitted hardware fails and fatal or immobilizing hits supersede partial faults',()=>{
  for(const typeId of ['otf_btr','otf_cavalry','otf_ifv','sga_ifv','sga_tank']) {
    const faults=new Set();
    for(let tick=0;tick<512;tick++) {
      const u=hull(typeId);
      u.smokeCharges=1;
      const key=damageComponent(u,'mortar_he','direct',Math.ceil(u.maxHp*.45),tick);
      if(key) faults.add(key);
    }
    assert.equal(faults.has('tracks'),hull(typeId).mobility!=='wheeled');
    assert.equal(faults.has('secondary'),hull(typeId).modelKey==='tank');
    assert.ok(!faults.has('smoke') && faults.has('crew'));
  }
  for(const change of [{hp:0},{immobilized:true}]) {
    const u={...hull(),damagedComponent:'engine',componentService:1,...change};
    assert.equal(damageComponent(u,'tank_ap','rear',140,81),null);
    assert.equal(componentInfo(u),null);
    assert.equal(componentSteps(u),0);
  }
  for(const u of [hull(),{...hull(),isConvoy:true}]) {
    for(let tick=0;tick<100;tick++) {
      assert.equal(damageComponent(u,'mortar_he','splash',50,tick),null);
      assert.equal(damageComponent(u,'rocket','front',14,tick),null);
      if(u.isConvoy) assert.equal(damageComponent(u,'atgm','side',135,tick),null);
    }
    assert.equal(componentInfo(u),null);
  }
});

test('repair survives JSON round trips and completes exactly once above the hull service cap',()=>{
  let u={...hull(),hp:289,damagedComponent:'tracks'};
  assert.equal(COMPONENT_STEPS,3);
  for(let i=0;i<COMPONENT_STEPS;i++) {
    assert.equal(componentSteps(u),COMPONENT_STEPS-i);
    u=JSON.parse(JSON.stringify(u));
    assert.equal(serviceComponent(u),i===COMPONENT_STEPS-1?'tracks':null);
  }
  assert.equal(serviceComponent(u),null);
  assert.equal(componentInfo(u),null);
  assert.equal(u.componentService,0);
  assert.equal(u.hp,289);
  assert.equal(u.immobilized,undefined);
});

test('specialist missile and 100 mm gun lethality is independent of the damaged component',()=>{
  for(const typeId of ['otf_tank','sga_tank']) {
    const tank=hull(typeId);
    for(const arc of ['front','side','rear']) {
      const baseline=armorImpact(tank,arc,'atgm',800,150,arc!=='rear',1,true);
      for(const damagedComponent of ['optics','traverse','engine','tracks','secondary','crew','smoke']) {
        const u={...tank,damagedComponent};
        assert.deepEqual(armorImpact(u,arc,'atgm',800,150,arc!=='rear',1,true),baseline);
        const gun=armorImpact(u,arc,'gun_ap',450,155,false,1,false);
        assert.equal(gun.amount,{front:56,side:186,rear:225}[arc]);
      }
    }
  }
});

function shot(variant,range,vx,vz,version) {
  const def=getUnitDefinition('otf_'+variant);
  const gun={...def,x:0,z:0,ammo:def.maxAmmo};
  const target={isVehicle:true,x:0,z:range,vx,vz,speed:Math.hypot(vx,vz)};
  return crewSolution(gun,def,target,range,'FIRE',version);
}

test('only version two AT guns gain tracking error, with no lead or change to flight time',()=>{
  const baseline=shot('at_gun',100,7,0,1);
  const crossing=shot('at_gun',100,7,0,2);
  assert.deepEqual(shot('at_gun',100,7,0),baseline);
  assert.deepEqual({...crossing,scatter:baseline.scatter},baseline);
  assert.ok(crossing.scatter>baseline.scatter && crossing.scatter<=baseline.scatter+.88);
  assert.equal(shot('at_gun',100,-7,0,2).scatter,crossing.scatter);
  for(const variant of ['field_gun','mortar_light','mortar_medium']) {
    assert.deepEqual(shot(variant,100,7,0,2),shot(variant,100,7,0,1));
  }
  for(const [range,vx,vz] of [[100,0,0],[100,0,7],[100,0,-7],[200,7,0],[250,12,0]]) {
    assert.deepEqual(shot('at_gun',range,vx,vz,2),shot('at_gun',range,vx,vz,1));
  }
});

test('a crossing tank can evade a short-range AT shell without improving long-range hit odds',()=>{
  // Equal-area samples of the same disk as the crew firing routine. It
  // advances the shell once on release, before the next movement update.
  const hits=(range,version)=>{
    const {flightSeconds,scatter}=shot('at_gun',range,7,0,version);
    const travel=7*(Math.ceil(flightSeconds*SIM_TICK_RATE)-1)/SIM_TICK_RATE;
    let n=0;
    for(let i=0;i<4096;i++) {
      const radius=scatter*Math.sqrt((i+.5)/4096),angle=i*2.399963;
      if(Math.hypot(Math.sin(angle)*radius-travel,Math.cos(angle)*radius)<3.2) n++;
    }
    return n/4096;
  };
  assert.equal(hits(100,1),1);
  assert.ok(hits(100,2)>.82 && hits(100,2)<.94);
  for(const range of [150,200,250,275]) assert.equal(hits(range,1),hits(range,2));
});
