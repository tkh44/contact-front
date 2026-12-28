const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,isInsideBuilding,buildingCondition,buildingDamageStage,
  buildingProtection,computeStateHash,hasClearShot}=require('./simCore.js');
const {getElevationAt,getSpeedMultiplierAt,isWaterAt}=require('./mapData.js');

function place(u,x,z) {
  Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:true,waypoints:[],
    hullYaw:Math.PI,turretYaw:Math.PI,weaponYaw:Math.PI});
}
const order=(u,b,orderType)=>({cmd:'ORDER_UNITS',unitIds:[u.id],faction:u.faction,
  x:b.x,z:b.z,buildingId:b.id,orderType});

// Isolate one rotated Siversk structure on a clear firing lane.
function battle(type='tank',teams=1,kind='house') {
  const s=createGameState({seed:2026,autoStartBattle:true,
    oreliaLoadout:['otf_'+type,'otf_mortar_he','otf_mortar_smoke'],
    severiaLoadout:['sga_rifle','sga_rifle','sga_mortar_he','sga_mortar_smoke']});
  const [a,...defenders]=s.units,b=s.buildings.find(site=>site.kind===kind);
  Object.assign(b,{x:0,z:115,rotY:.33});
  s.buildings=[b];
  place(a,b.x,b.z+90);
  defenders.forEach((u,i)=>place(u,i<teams ? b.x : b.x+180+i*20,b.z));
  stepGameState(s,defenders.slice(0,teams).map(u=>order(u,b,'GARRISON')));
  assert.equal(b.garrisonIds.length,teams);
  return {s,b,a,defenders};
}

function run(s,ticks,command) {
  const events=[];
  for(let i=0;i<ticks;i++) {
    stepGameState(s,!i && command ? [command] : []);
    events.push(...s.events);
  }
  return events;
}

// Use a zero-dispersion shell to probe exact distances from a rotated wall.
function shell({s,b},dx=0,dz=0,caliberMm=82) {
  const c=Math.cos(b.rotY),r=Math.sin(b.rotY);
  s.pendingStrikes.push({strikeKind:'he',faction:'orelia',caliberMm,
    x:b.x+dx*c-dz*r,z:b.z+dx*r+dz*c,scatter:0,radius:15,shellsLeft:1,nextShellTick:s.tick+1});
  stepGameState(s);
  return s.events.filter(e=>e.type==='BUILDING_DAMAGED'||e.type==='BUILDING_RUBBLED');
}

test('condition and defensive cover follow HP across all standing stages and pre-damaged map sites',()=>{
  const b={kind:'house',maxHp:100,cover:.74,state:'intact'};
  let previous=1;
  for(const [hp,stage] of [[100,0],[99,1],[63,1],[62,2],[30,2],[29,3],[0,4]]) {
    b.hp=hp;
    assert.equal(buildingCondition(b),hp/100);
    assert.equal(buildingDamageStage(b),stage);
    assert.ok(buildingProtection(b)<previous);
    previous=buildingProtection(b);
  }
  assert.equal(previous,0);
  assert.equal(buildingCondition({state:'cutaway2'}),.4);
  assert.equal(buildingCondition({...b,state:'rubbled',hp:100}),0);
  assert.equal(buildingCondition({...b,hp:120}),1);
  assert.equal(buildingCondition({...b,hp:-3}),0);
  assert.ok(buildingProtection({...b,hp:40,kind:'bunker'})>buildingProtection({...b,hp:40}));
});

for(const kind of ['house','apartment']) test('tank HE strips cover from two full squads and opens a route through the '+kind,()=>{
  const {s,b,a,defenders}=battle('tank',2,kind);
  const across={x:b.x,z:b.z-35};
  assert.equal(hasClearShot(s,a,across),false);
  const stages=[];
  let cover=b.cover;
  let beforeCollapse;
  for(let i=0;i<500 && b.hp;i++) {
    beforeCollapse=defenders.map(u=>u.aliveCount);
    stepGameState(s,i%360 ? [] : [order(a,b,'FIRE')]);
    for(const e of s.events.filter(e=>e.buildingId===b.id && e.type.startsWith('BUILDING_'))) {
      stages.push(e.stage);
      assert.equal(e.condition,buildingCondition(b));
      assert.equal(e.stage,buildingDamageStage(b));
      if (b.hp) {
        assert.equal(e.type,'BUILDING_DAMAGED');
        for(const u of defenders) {
          assert.equal(u.cover,buildingProtection(b));
          assert.ok(u.cover<cover && u.suppression>30 && u.hp<u.maxHp);
        }
        cover=defenders[0].cover;
      } else assert.equal(e.type,'BUILDING_RUBBLED');
    }
  }
  assert.deepEqual(stages,kind==='house' ? [1,3,4] : [1,2,3,4]);
  assert.deepEqual(b.garrisonIds,[]);
  assert.equal(hasClearShot(s,a,across),true);
  assert.ok(Math.hypot(defenders[0].x-defenders[1].x,defenders[0].z-defenders[1].z)>6);
  for(const [index,u] of defenders.entries()) {
    assert.equal(u.maxCount,12);
    // Earlier shells can now kill an occupant before the wall gives way.
    assert.equal(u.aliveCount,beforeCollapse[index]-1);
    assert.ok(u.aliveCount>=9);
    assert.equal(u.garrisonBuildingId,null);
    assert.equal(u.garrisonedBuildingId,null);
    assert.equal(u.windowYaw,null);
    assert.equal(u.y,getElevationAt(u.x,u.z));
    assert.ok(!isInsideBuilding(b,u.x,u.z));
    assert.ok(u.soldiers.every(p=>!p.alive || p.coverKind!=='building_window'));
  }
  assert.deepEqual(shell({s,b}),[]);
  assert.equal(b.hp,0);
  a.holdFire=true;
  let crossed=false;
  for(let i=0;i<900 && a.z>b.z-25;i++) {
    stepGameState(s,i ? [] : [order(a,across,'MOVE')]);
    if (isInsideBuilding(b,a.x,a.z)) crossed=true;
  }
  assert.ok(crossed && a.z<=b.z-25);
});

test('82 mm HE shows all four transitions without exposing occupants of houses or flats',()=>{
  for(const kind of ['house','apartment']) {
    const empty=battle('tank',0,kind),occupied=battle('tank',2,kind);
    const stages=[];
    for(let i=0;i<8 && occupied.b.hp;i++) {
      const events=shell(occupied);
      assert.deepEqual(events,shell(empty));
      stages.push(...events.map(e=>e.stage));
    }
    assert.deepEqual(stages,[1,2,3,4]);
  }
});

test('every Siversk garrison has distinct stations and legal exits for two opposing watches',()=>{
  const start=()=>createGameState({seed:2026,autoStartBattle:true,
    oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle','sga_rifle']});
  for(const site of start().buildings.filter(b=>b.garrisonable && b.state!=='rubbled')) {
    const s=start(),b=s.buildings.find(t=>t.id===site.id),[enemy,...teams]=s.units;
    enemy.holdFire=true;
    for(const u of teams) place(u,b.x,b.z);
    stepGameState(s,teams.map((u,i)=>({...order(u,b,'GARRISON'),facingYaw:i*Math.PI})));
    assert.deepEqual(b.garrisonIds,teams.map(u=>u.id),b.id);
    const slots=teams.flatMap(u=>u.soldiers.map(p=>[p.worldX,p.worldZ].join()));
    assert.equal(new Set(slots).size,24,b.id);
    b.hp=20;
    b.state='cutaway2';
    shell({s,b});
    assert.deepEqual(b.garrisonIds,[],b.id);
    assert.ok(Math.hypot(teams[0].x-teams[1].x,teams[0].z-teams[1].z)>6,b.id);
    for(const u of teams) {
      assert.equal(u.aliveCount,11,b.id);
      assert.ok(!isWaterAt(u.x,u.z) && getSpeedMultiplierAt(u.x,u.z,u)>0,b.id);
      assert.ok(!s.buildings.some(t=>!t.passable && isInsideBuilding(t,u.x,u.z,2)),b.id);
    }
  }
});

test('the centre of a tank HE burst kills one exposed soldier while nearby splash wounds',()=>{
  const {s,a,b,defenders:[center,near]}=battle('tank',0);
  s.buildings=[];
  s.props=[];
  place(center,b.x,b.z);
  // Keep every soldier in the second formation outside the lethal core.
  place(near,b.x+10,b.z);
  const events=run(s,1,order(a,{x:b.x,z:b.z},'FIRE'));
  assert.ok(events.some(e=>e.kind==='tank_he'));
  assert.equal(center.aliveCount,center.maxCount-1);
  assert.equal(near.aliveCount,near.maxCount);
  assert.ok(near.hp<near.maxHp && near.suppression>0);
});

test('facade hits transmit shock beyond the squad anchor and near misses taper around corners',()=>{
  function impact(dx,dz) {
    const ctx=battle('tank',1,'apartment'),{b,defenders:[d]}=ctx;
    shell(ctx,dx,dz);
    return {damage:b.maxHp-b.hp,shock:d.suppression};
  }
  const center=impact(0,0),corner=impact(13.9,7.9),near=impact(15,8),far=impact(20,8);
  assert.deepEqual(corner,center);
  assert.ok(center.damage>near.damage && near.damage>far.damage && far.damage>0);
  assert.ok(center.shock>near.shock && near.shock>far.shock && far.shock>0);
  assert.equal(impact(21,15).damage,0);
  assert.deepEqual(impact(26,20),{damage:0,shock:0});
});

test('light and medium mortar pairs chip masonry, direct guns breach it and smoke and rifles leave it alone',()=>{
  function fire(type,mode='FIRE') {
    const {s,b,a}=battle(type,0);
    const events=run(s,340,order(a,b,mode));
    return {damage:b.maxHp-b.hp,stages:events.filter(e=>e.type==='BUILDING_DAMAGED').map(e=>e.stage)};
  }
  const light=fire('mortar_light'),medium=fire('mortar_medium');
  assert.ok(light.damage>0 && medium.damage>light.damage);
  assert.deepEqual(light.stages,[1]);
  assert.deepEqual(medium.stages,[1,2]);
  assert.equal(fire('mortar_medium','SMOKE_FIRE').damage,0);
  assert.equal(fire('rifle').damage,0);
  assert.equal(fire('at_gun').damage,140);
  assert.equal(fire('field_gun').damage,190);
});

test('scheduled HE and smoke barrages resolve identically across a mid-flight save',()=>{
  for(const [faction,strikeKind] of [['orelia','he'],['severia','he'],['severia','smoke']]) {
    const {s,b}=battle('rifle',0);
    stepGameState(s,[{cmd:'CALL_OFFMAP',faction,strikeKind,x:b.x,z:b.z}]);
    assert.equal(s.pendingStrikes.length,1);
    const copy=JSON.parse(JSON.stringify(s));
    const events=run(s,300);
    assert.deepEqual(run(copy,300),events);
    assert.equal(computeStateHash(copy),computeStateHash(s));
    if (strikeKind==='smoke') {
      assert.equal(b.hp,b.maxHp);
      assert.ok(s.smokes.length);
    } else {
      assert.equal(events.filter(e=>e.kind==='mortar_he').length,faction==='orelia' ? 5 : 4);
      assert.ok(events.some(e=>e.type==='BUILDING_DAMAGED'));
      assert.equal(events.filter(e=>e.type==='BUILDING_RUBBLED').length,1);
      assert.equal(b.hp,0);
    }
  }
});

test('critical masonry forces a panicked team out before collapse but steady defenders can stay',()=>{
  const ctx=battle('tank',2),{s,b,defenders:[shaken,steady]}=ctx;
  b.hp=90;
  b.state='cutaway2';
  shaken.suppression=70;
  const wall={...b,id:'neighbour',x:b.x-Math.sin(b.rotY)*14,z:b.z+Math.cos(b.rotY)*14,
    hp:b.maxHp,state:'intact',garrisonIds:[]};
  s.buildings.push(wall);
  shell(ctx);
  assert.equal(buildingDamageStage(b),3);
  assert.deepEqual(b.garrisonIds,[steady.id]);
  assert.equal(shaken.garrisonBuildingId,null);
  assert.ok(!isInsideBuilding(b,shaken.x,shaken.z) && !isInsideBuilding(wall,shaken.x,shaken.z));
  assert.equal(steady.cover,buildingProtection(b));
  assert.equal(shaken.hp,steady.hp);
});

test('collapse ignores former cover and does not also wound survivors with splash',()=>{
  const ctx=battle(),{s,b,defenders:[u]}=ctx;
  b.hp=25;
  b.state='cutaway2';
  const before=u.hp;
  shell(ctx);
  assert.equal(before-u.hp,100);
  assert.equal(s.factions.orelia.stats.killsInfantry,1);
  assert.equal(s.factions.severia.stats.soldiersLost,1);
  assert.equal(s.events.filter(e=>e.type==='CASUALTY').length,1);
});
