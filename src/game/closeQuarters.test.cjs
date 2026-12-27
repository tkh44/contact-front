const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createGameState, stepGameState, SIM_TICK_RATE, computeStateHash, contactAssaultPlan, contactAssaultBlocked } = require('./simCore.js');
const { getElevationAt } = require('./mapData.js');

function place(u,x,z,yaw=0) {
  Object.assign(u,{x,z,y:getElevationAt(x,z),hullYaw:yaw,targetFacingYaw:yaw});
}

function skirmish(side='orelia',role='scout',extra=false) {
  const loadout = (f,prefix) => f===side ? [prefix+role,...(extra ? [prefix+'rifle'] : [])] : [prefix+'support'];
  const s=createGameState({autoStartBattle:true,oreliaLoadout:loadout('orelia','otf_'),severiaLoadout:loadout('severia','sga_')});
  const [u,ally]=s.units.filter(a=>a.faction===side);
  const gun=s.units.find(a=>a.faction!==side);
  place(u,0,190,Math.PI);
  place(gun,0,175,Math.PI);
  if(ally) place(ally,1,174);
  return {s,u,gun,ally};
}

function run(s,seconds,until='') {
  const events=[];
  for(let i=0;i<seconds*SIM_TICK_RATE;i++) {
    stepGameState(s);
    events.push(...s.events);
    if(s.events.some(e=>e.type===until)) break;
  }
  return events;
}

const order=(u,orderType,x,z,buildingId=null)=>({cmd:'ORDER_UNITS',faction:u.faction,unitIds:[u.id],orderType,x,z,buildingId});

for (const side of ['orelia','severia']) {
  test(side+' scouts crawling behind a gun sneak into frag range and suppress it before return fire',()=>{
    const {s,u,gun}=skirmish(side);
    stepGameState(s,[order(u,'SNEAK',0,188)]);
    const spotted=side==='orelia'?'spottedBySeveria':'spottedByOrelia';
    assert.equal(u[spotted],false);
    assert.equal(u.grenades,1);
    assert.equal(gun.grenades,0);
    const events=run(s,6,'EXPLOSION');
    assert.deepEqual(events.filter(e=>e.type==='GRENADE_THROW').map(e=>e.unitId),[u.id]);
    assert.equal(events.at(-1).kind,'grenade');
    assert.equal(gun.ammo,gun.maxAmmo);
    assert.ok(gun.suppression>55 && gun.hp<gun.maxHp);
    assert.equal(u.grenades,0);
    assert.equal(run(s,10).filter(e=>e.type==='GRENADE_THROW').length,0);
  });

  test(side+' assaults a defended house from outside, waits for the blast and resumes the breach',()=>{
    const {s,u,gun}=skirmish(side,'rifle');
    const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
    place(gun,b.x,b.z-7,Math.PI);
    place(u,b.x,b.z+21,Math.PI);
    gun.holdFire=u.holdFire=true;
    stepGameState(s,[{...order(gun,'GARRISON',b.x,b.z,b.id),facingYaw:Math.PI}]);
    assert.equal(gun.garrisonBuildingId,b.id);
    stepGameState(s,[order(u,'ASSAULT',b.x,b.z,b.id)]);
    run(s,2,'GRENADE_THROW');
    const p=s.projectiles.find(p=>p.kind==='grenade');
    assert.equal(p?.buildingId,b.id);
    assert.ok(p.aimZ>b.z && p.aimZ<b.z+b.depth/2);
    const start=u.z, replay=structuredClone(s);
    assert.ok(run(s,2,'EXPLOSION').some(e=>e.kind==='grenade'));
    run(replay,2,'EXPLOSION');
    assert.equal(computeStateHash(replay),computeStateHash(s));
    assert.equal(u.z,start);
    assert.ok(gun.suppression>55 && u.suppression===0);
    assert.equal(s.craters.length,0);
    assert.equal(gun.garrisonBuildingId,b.id);
    assert.ok(run(s,11).some(e=>e.type==='BUILDING_CLEARED'));
    assert.equal(u.garrisonBuildingId,b.id);
  });
}

test('a watching gun catches a frontal crawl and a rear sentry hears movement at the door',()=>{
  const {s,u,gun}=skirmish();
  place(gun,0,175);
  stepGameState(s,[order(u,'SNEAK',0,186)]);
  assert.equal(u.spottedBySeveria,true);
  assert.ok(run(s,1).some(e=>e.type==='TRACER'&&e.unitId===gun.id));
  place(gun,0,182,Math.PI);
  stepGameState(s);
  assert.equal(u.spottedBySeveria,true);
});

test('a live grenade lands at the original position if the crew moves and does not create craters',()=>{
  const {s,u,gun}=skirmish();
  run(s,2,'GRENADE_THROW');
  assert.equal(u.grenades,0);
  const p=s.projectiles[0];
  place(gun,0,145);
  u.holdFire=true;
  const ev=run(s,2,'EXPLOSION').find(e=>e.kind==='grenade');
  assert.deepEqual([ev.x,ev.z],[p.aimX,p.aimZ]);
  assert.equal(gun.hp,gun.maxHp);
  assert.equal(gun.suppression,0);
  assert.equal(s.craters.length,0);
});

test('no automatic throw near friendlies, during hold fire or while pinned',()=>{
  for(const reason of ['ally','hold','pinned','smoke']) {
    const {s,u,gun,ally}=skirmish('orelia','scout',reason==='ally');
    gun.holdFire=true;
    if(ally) ally.holdFire=true;
    if(reason==='hold') u.holdFire=true;
    if(reason==='pinned') u.suppression=75;
    if(reason==='smoke') s.smokes.push({x:0,z:182,radius:5,maxRadius:5,density:1,ttl:300,maxTtl:300});
    assert.ok(!run(s,2).some(e=>e.type==='GRENADE_THROW'),reason);
    assert.equal(u.grenades,1);
  }
});

test('a paired assault covers a single throw and both teams enter after detonation',()=>{
  const {s,u,gun,ally}=skirmish('orelia','scout',true);
  const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
  place(gun,b.x,b.z-7,Math.PI);
  place(u,b.x-3,b.z+20,Math.PI);
  place(ally,b.x+3,b.z+22,Math.PI);
  gun.holdFire=u.holdFire=ally.holdFire=true;
  stepGameState(s,[{...order(gun,'GARRISON',b.x,b.z,b.id),facingYaw:Math.PI}]);
  stepGameState(s,[{...order(u,'ASSAULT',b.x,b.z,b.id),unitIds:[u.id,ally.id]}]);
  let covering=false, detonated=false, throws=0;
  for(let i=0;i<15*SIM_TICK_RATE;i++) {
    stepGameState(s);
    covering ||= [u,ally].some(a=>a.assaultSupport?.hold);
    throws += s.events.filter(e=>e.type==='GRENADE_THROW').length;
    if(s.events.some(e=>e.kind==='grenade' && e.type==='EXPLOSION')) detonated=true;
    if(!detonated) assert.ok(!u.garrisonBuildingId && !ally.garrisonBuildingId);
    if(u.garrisonBuildingId && ally.garrisonBuildingId) break;
  }
  assert.ok(covering && detonated);
  assert.equal(throws,1);
  assert.equal(u.grenades+ally.grenades,1);
  assert.deepEqual(b.garrisonIds.sort(),[u.id,ally.id].sort());
  assert.equal(u.hp,u.maxHp);
  assert.equal(ally.hp,ally.maxHp);
});

test('the grenade arc follows the visible thrower without revealing unseen squads or trailing smoke',async()=>{
  const { BattleRenderer }=require('./battleRenderer.js');
  const { Group }=await import('three');
  const {s,u}=skirmish();
  run(s,2,'GRENADE_THROW');
  const r=Object.assign(Object.create(BattleRenderer.prototype),{
    vfxGroup:new Group(), _unitRecords:new Map([[u.id,{root:{visible:true}}]]), _projectileRecords:new Map()
  });
  r._initVfxShaders();
  r._spawnContrailPuff=()=>assert.fail('grenade emitted a missile contrail');
  const p=s.projectiles[0];
  for(let i=0;i<10;i++) {
    r._syncLiveProjectiles({projectiles:[p,{...p,attackerId:'hidden',id:'hidden'}]});
    assert.equal(r._projectileRecords.size,1);
    assert.deepEqual(r._projectileRecords.get(p.id).group.position.toArray(),[p.x,p.y,p.z]);
    stepGameState(s);
  }
  r._syncLiveProjectiles({projectiles:[]});
  assert.equal(r.vfxGroup.children.length,0);
});

test('a scout withholds the frag if another team will run through its blast',()=>{
  const {s,u,gun,ally}=skirmish('orelia','scout',true);
  place(ally,0,186,Math.PI);
  ally.speed=5;
  ally.vz=-5;
  gun.holdFire=ally.holdFire=true;
  stepGameState(s,[order(ally,'FAST_MOVE',0,145)]);
  const events=run(s,1,'MUZZLE_FLASH');
  assert.ok(events.some(e=>e.type==='MUZZLE_FLASH' && e.unitId===u.id));
  assert.ok(ally.z-gun.z>8 && ally.z-gun.z+ally.vz*1.3<6);
  assert.equal(u.grenades,1);
});

test('a newly ordered assault stacks short of a live friendly frag and continues after impact',()=>{
  const {s,u,gun,ally}=skirmish('orelia','scout',true);
  place(ally,0,184,Math.PI);
  gun.holdFire=ally.holdFire=true;
  run(s,2,'GRENADE_THROW');
  assert.equal(u.grenades,0);
  stepGameState(s,[order(ally,'ASSAULT',0,145)]);
  assert.equal(ally.order,'ASSAULT');
  assert.ok(run(s,2,'EXPLOSION').some(e=>e.kind==='grenade'));
  assert.equal(ally.z,184);
  assert.equal(ally.hp,ally.maxHp);
  run(s,1);
  assert.ok(ally.z<184);
});

const closeOrder = (u, gun) => ({...order(u,'ASSAULT',gun.x,gun.z),targetUnitId:gun.id,closeContact:true});

for (const side of ['orelia','severia']) {
  test(side+' closes to frag range instead of sprinting through a spotted infantry position',()=>{
    const {s,u,gun,ally}=skirmish(side,'scout',true);
    place(u,0,204,Math.PI);
    place(ally,8,213,Math.PI);
    gun.holdFire=u.holdFire=ally.holdFire=true;
    stepGameState(s);
    const plan=contactAssaultPlan(s,side,[ally,u],gun);
    assert.equal(plan.lead,u);
    assert.deepEqual(plan.cover,[ally]);
    assert.deepEqual(contactAssaultPlan(s,side,[ally,u],gun,true).cover,[]);
    const cmd=closeOrder(u,gun);
    const legacy=structuredClone(s);
    stepGameState(legacy,[{...cmd,closeContact:undefined}]);
    stepGameState(s,[cmd,{...order(ally,'FIRE',gun.x,gun.z),targetUnitId:gun.id}]);
    const copy=structuredClone(s);
    const events=run(s,8);
    run(copy,8);
    run(legacy,8);
    assert.equal(computeStateHash(s),computeStateHash(copy));
    assert.ok(events.some(e=>e.unitId===ally.id && e.type==='TRACER'));
    // The crew can break in either direction. Measure from the ordered position.
    assert.ok(u.z-175>=8 && u.z-175<=16, String(u.z));
    assert.equal(events.filter(e=>e.type==='GRENADE_THROW' && e.unitId===u.id).length,1);
    assert.equal(u.waypoints.length,0);
    assert.equal(u.order,'IDLE');
    assert.equal(u.speed,0);
    assert.ok(legacy.units.find(t=>t.id===u.id).z < u.z-3);
    assert.equal(ally.z,213);
  });
}

test('a contact assault requires a visible opponent and never pursues into smoke',()=>{
  const {s,u,gun}=skirmish();
  place(u,0,209,Math.PI);
  u.holdFire=gun.holdFire=true;
  stepGameState(s);
  stepGameState(s,[closeOrder(u,gun)]);
  run(s,.5);
  assert.ok(u.waypoints[0].contactId);
  s.smokes.push({x:0,z:185,radius:5,maxRadius:5,density:1,ttl:300,maxTtl:300});
  run(s,1);
  assert.equal(u.waypoints.length,0);
  assert.equal(u.targetUnitId,null);
  assert.ok(u.z>199);
  assert.equal(contactAssaultPlan(s,u.faction,[u],gun),null);
  stepGameState(s,[order(u,'MOVE',9,221),closeOrder(u,gun)]);
  assert.equal(u.order,'MOVE');
  assert.ok(s.events.some(e=>e.reason==='NO_CONTACT'));
});

test('a spent team fires short of the enemy, then resumes the queued route',()=>{
  const {s,u,gun}=skirmish();
  u.grenades=0;
  u.holdFire=gun.holdFire=true;
  stepGameState(s);
  stepGameState(s,[closeOrder(u,gun),{...order(u,'MOVE',0,211),queue:true}]);
  assert.equal(u.pose,'crouched');
  assert.equal(u.z,190);
  assert.ok(u.ammo<u.maxAmmo);
  run(s,1);
  assert.equal(u.z,190);
  run(s,3);
  assert.ok(u.z>191);
  assert.equal(u.order,'MOVE');
});

test('a flanking observer cannot draw an assault team into a fresh smoke screen',()=>{
  const {s,u,gun,ally}=skirmish('orelia','scout',true);
  place(u,0,210,Math.PI);
  place(ally,18,175,-Math.PI/2);
  u.holdFire=gun.holdFire=ally.holdFire=true;
  stepGameState(s);
  stepGameState(s,[closeOrder(u,gun)]);
  run(s,.5);
  s.smokes.push({x:0,z:190,radius:6,maxRadius:6,density:1,ttl:300,maxTtl:300});
  stepGameState(s);
  assert.equal(gun.spottedByOrelia,true);
  assert.equal(u.waypoints.length,0);
  assert.equal(u.targetUnitId,null);
  assert.ok(s.events.some(e=>e.reason==='BLOCKED'));
  assert.equal(contactAssaultPlan(s,u.faction,[u],gun),null);
  assert.equal(contactAssaultPlan(s,u.faction,[u,ally],gun).lead,ally);
});

for (const side of ['orelia','severia']) {
  test(side+' commander only closes on a spotted, isolated gun with a covered flank',()=>{
    const {computeAiCommands}=require('./aiCommander.js');
    const {s,u,gun,ally}=skirmish(side,'scout',true);
    place(u,0,200,Math.PI);
    place(ally,9,205,Math.PI);
    gun.weaponYaw=Math.PI;
    s.tick=35*55-(side==='orelia'?5:22);
    s.factions[side].tactics.lastCounterTick=s.tick; // isolate the local response from the broader counterattack
    s.timeSec=s.tick/SIM_TICK_RATE;
    const spotted=side==='orelia'?'spottedByOrelia':'spottedBySeveria';
    const plan=()=>computeAiCommands(s,side);
    const assaults=()=>plan().filter(c=>c.closeContact);
    gun[spotted]=true;
    const pair=plan().filter(c=>c.targetUnitId===gun.id);
    assert.deepEqual(pair.map(c=>[c.orderType,c.unitIds[0]]),[['ASSAULT',u.id],['FIRE',ally.id]]);
    assert.equal(pair[0].closeContact,true);
    gun[spotted]=false;
    assert.equal(assaults().length,0);
    gun[spotted]=true;
    gun.weaponYaw=0;
    assert.equal(assaults().length,0);
    gun.weaponYaw=Math.PI;
    ally.holdFire=true;
    assert.equal(assaults().length,0);
    ally.holdFire=false;
    s.pendingStrikes.push({faction:side,strikeKind:'he',x:gun.x,z:gun.z});
    assert.equal(assaults().length,0);
    s.pendingStrikes=[];
    s.units.push({...gun,id:'escort',x:8,crewWeapon:null});
    assert.equal(assaults().length,0);
  });
}

test('Shift assault through smoke without a pending route keeps the garrison and Hold Fire',()=>{
  const {s,u,gun,ally}=skirmish('orelia','scout',true);
  const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
  place(u,b.x,b.z-7);
  place(ally,b.x+9,b.z-32);
  place(gun,b.x,b.z-32);
  gun.holdFire=u.holdFire=ally.holdFire=true;
  stepGameState(s,[order(u,'GARRISON',b.x,b.z,b.id)]);
  s.smokes.push({x:b.x,z:b.z-15,radius:6,maxRadius:6,density:1,ttl:300,maxTtl:300});
  stepGameState(s);
  assert.equal(u.garrisonBuildingId,b.id);
  assert.equal(u.holdFire,true);
  assert.equal(gun.spottedByOrelia,true);
  assert.equal(contactAssaultBlocked(s,u.faction,[u],gun,true),true);
  assert.equal(contactAssaultPlan(s,u.faction,[u],gun,true),null);
  stepGameState(s,[{...closeOrder(u,gun),queue:true}]);
  assert.ok(s.events.some(e=>e.reason==='BLOCKED'));
  assert.equal(u.garrisonBuildingId,b.id);
  assert.equal(u.holdFire,true);
  assert.equal(u.waypoints.length,0);
});

test('Shift assault after a real flank move can wait for the new approach angle',()=>{
  const {s,u,gun,ally}=skirmish('orelia','scout',true);
  place(u,0,210,Math.PI);
  place(ally,18,175,-Math.PI/2);
  u.holdFire=gun.holdFire=ally.holdFire=true;
  s.smokes.push({x:0,z:190,radius:6,maxRadius:6,density:1,ttl:300,maxTtl:300});
  stepGameState(s,[order(u,'MOVE',18,196)]);
  assert.equal(contactAssaultBlocked(s,u.faction,[u],gun,true),false);
  assert.equal(contactAssaultPlan(s,u.faction,[u],gun,true).lead,u);
  stepGameState(s,[{...closeOrder(u,gun),queue:true}]);
  assert.equal(u.order,'MOVE');
  assert.equal(u.waypoints.at(-1).contactId,gun.id);
});
