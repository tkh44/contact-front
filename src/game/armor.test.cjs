'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState, stepGameState, fireSolution, SIM_TICK_RATE:hz} = require('./simCore.js');
const {getElevationAt} = require('./mapData.js');
const {vehicleAssaultPreview} = require('./fieldMap.js');
const {mapFireTarget} = require('./operationsMap.js');
const {blastEffect,vehicleCondition} = require('./armor.js');

function encounter(type='rifle',distance=5,escort=null) {
  const s=createGameState({autoStartBattle:true,seed:7,oreliaLoadout:['otf_'+type],
    severiaLoadout:['sga_tank',...(escort?['sga_'+escort]:[])]});
  s.props=[];
  const [u,t,g]=s.units;
  for (const team of s.units) {
    const z=team===u?190:190-distance;
    Object.assign(team,{x:team===g?10:0,z,y:getElevationAt(0,z),holdFire:true});
  }
  stepGameState(s);
  return {s,u,t,g};
}
function order(u,t,orderType='ASSAULT') {
  return {cmd:'ORDER_UNITS',orderType,faction:u.faction,unitIds:[u.id],targetUnitId:t.id,x:t.x,z:t.z};
}
function run(s,n,...commands) {
  const events=[];
  for(let i=0;i<n;i++) {
    stepGameState(s,i?[]:commands);
    events.push(...s.events);
  }
  return events;
}

// Straight firing lane down the center of the Siversk span. Hold both
// crews until contact, then issue actual commands to the firing side.
function span(south,north,seed=7) {
  const s=createGameState({autoStartBattle:true,seed,oreliaLoadout:['otf_'+south],severiaLoadout:['sga_'+north]});
  const [a,b]=s.units;
  for (const u of [a,b]) {
    const z=u===a?38:-37, yaw=u===a?Math.PI:0;
    Object.assign(u,{x:0,z,y:getElevationAt(0,z),holdFire:true,hullYaw:yaw,targetFacingYaw:yaw,turretYaw:yaw});
  }
  stepGameState(s);
  return {s,a,b};
}

test('either specialist defeats fresh ERA in three frontal hits or two flank hits, with one loss credited',()=>{
  for (const reverse of [false,true]) for (const arc of ['front','side','rear']) {
    const {s,a,b}=reverse?span('tank','atgm'):span('atgm','tank');
    const [gun,tank]=reverse?[b,a]:[a,b];
    const era=tank.eraBlocks, plate=tank.armor.front;
    tank.hullYaw+=arc==='side'?Math.PI/2:arc==='rear'?Math.PI:0;
    tank.targetFacingYaw=tank.hullYaw;
    const events=run(s,15*hz,order(gun,tank,'FIRE'));
    const hits=events.filter(e=>e.type==='HULL_DAMAGE');
    assert.equal(hits.length,arc==='front'?3:2);
    assert.ok(hits.every(e=>e.source==='atgm' && e.arc===arc && e.attackerId===gun.id && e.seconds>0));
    assert.equal(hits.reduce((n,e)=>n+e.amount,0),tank.maxHp);
    assert.equal(hits.at(-1).condition,'destroyed');
    assert.equal(tank.eraBlocks,era-(arc==='rear'?0:hits.length));
    assert.equal(tank.armor.front,plate);
    if (arc==='front') {
      assert.equal(hits[1].condition,'critical');
      assert.ok(hits[1].immobilized && hits[1].hp>0);
    }
    assert.equal(s.factions[gun.faction].stats.killsVehicles,1);
    assert.equal(s.factions[tank.faction].stats.vehiclesLost,1);
  }
});

test('a valid shoulder launch clears both bridge ramps and top attack flies higher than direct attack',()=>{
  const peaks=[];
  for (const reverse of [false,true]) {
    const {s,a,b}=reverse?span('tank','atgm'):span('atgm','tank');
    const [gun,tank]=reverse?[b,a]:[a,b];
    for (const u of [a,b]) {
      u.z=u===a?70:-70;
      u.y=getElevationAt(u.x,u.z);
    }
    stepGameState(s);
    assert.equal(fireSolution(s,gun,tank).reason,null);
    run(s,1,order(gun,tank,'FIRE'));
    let peak=0;
    for (let n=0;n<3*hz && s.projectiles.length;n++) {
      const p=s.projectiles[0];
      assert.ok(p.y>getElevationAt(p.x,p.z));
      assert.ok(Math.abs(Math.hypot(p.vx,p.vy,p.vz)-p.speed)<1e-6);
      peak=Math.max(peak,p.y);
      stepGameState(s);
    }
    assert.ok(tank.hp<tank.maxHp && !s.projectiles.length);
    peaks.push(peak);
  }
  assert.ok(peaks[0]>peaks[1]);
});

test('30mm bounces cannot panic a frontal tank, but rear fire penetrates and a dedicated gun can hurt either arc',()=>{
  for (const type of ['btr','at_gun']) {
    const losses=[];
    for (const rear of [false,true]) {
      const {s,a,b}=span(type,'tank');
      if (rear) b.hullYaw=b.targetFacingYaw=Math.PI;
      const events=run(s,(type==='btr'?7:2)*hz,order(a,b,'FIRE'));
      losses.push(b.maxHp-b.hp);
      if (type==='btr' && !rear) {
        assert.ok(events.some(e=>e.type==='RICOCHET' && e.source==='autocannon'));
        assert.ok(b.suppression<10 && !b.stunnedTicks);
      } else assert.ok(events.some(e=>e.type==='HULL_DAMAGE' && e.source===(type==='btr'?'autocannon':'gun_ap')));
    }
    assert.equal(losses[0]===0,type==='btr');
    assert.ok(losses[1]>losses[0]);
  }
});

test('AP hits report directional hull loss and misses never turn into HE or splash damage',()=>{
  const outcomes=new Set();
  for (let seed=1;seed<=32 && outcomes.size<3;seed++) {
    const {s,a,b}=span('tank','tank',seed);
    const events=run(s,1,order(a,b,'FIRE'));
    const shot=events.find(e=>e.type==='TRACER');
    const hit=events.find(e=>e.type==='HULL_DAMAGE');
    assert.ok(shot && !events.some(e=>e.kind==='tank_he'));
    if (hit) {
      assert.equal(hit.source,'tank_ap');
      assert.equal(hit.arc,'front');
      assert.equal(hit.amount,b.maxHp-b.hp);
      assert.equal(hit.condition,'damaged');
      assert.ok(b.stunnedTicks>0);
      outcomes.add('penetration');
    } else {
      assert.equal(b.hp,b.maxHp);
      if (shot.hit) assert.ok(events.some(e=>e.type==='RICOCHET'));
      else assert.equal(b.suppression,0);
      outcomes.add(shot.hit?'bounce':'miss');
    }
  }
  assert.equal(outcomes.size,3);
});

test('coax bursts suppress exposed infantry during reload without spending shells or delaying the next HE round',()=>{
  for (const reverse of [false,true]) {
    const {s,a,b}=reverse?span('rifle','tank'):span('tank','rifle');
    const [tank,team]=reverse?[b,a]:[a,b];
    const belt=tank.coaxAmmo;
    const events=run(s,4*hz,order(tank,team,'FIRE'));
    const bursts=events.filter(e=>e.type==='TRACER' && e.coax && e.weaponKind==='mg');
    assert.ok(bursts.length>=3 && bursts.length<=4);
    assert.equal(belt-tank.coaxAmmo,bursts.length);
    assert.equal(tank.ammo,tank.maxAmmo-1);
    assert.ok(team.hp<team.maxHp && team.suppression>20);
    assert.ok(run(s,hz).some(e=>e.kind==='tank_he'));
    assert.equal(tank.ammo,tank.maxAmmo-2);
  }
});

test('a rifle screen on the span stops a track charge while an isolated tank loses mobility',()=>{
  for (const screened of [false,true]) {
    const {s,u,t,g}=encounter('rifle',5,'rifle');
    for (const [team,z] of [[u,5],[t,0],[g,-12]]) {
      Object.assign(team,{x:0,z,y:getElevationAt(0,z),holdFire:team===u || team===g && !screened});
    }
    const events=run(s,4*hz,order(u,t));
    assert.equal(t.immobilized,!screened);
    assert.equal(t.hp===t.maxHp,screened);
    assert.equal(events.some(e=>e.reason==='ESCORTED'),screened);
    assert.equal(events.some(e=>e.type==='TRACER' && e.coax),screened);
    assert.equal(t.ammo,t.maxAmmo);
  }
});

test('automatic HE allows for scatter around friendly infantry even when the coax belt runs dry',()=>{
  const {s,u,t,g}=encounter('rifle',75,'scout');
  Object.assign(g,{x:19,z:u.z,y:getElevationAt(19,u.z)});
  Object.assign(t,{holdFire:false,coaxAmmo:1});
  const events=run(s,6*hz);
  assert.equal(t.coaxAmmo,0);
  assert.equal(t.ammo,t.maxAmmo);
  assert.ok(!events.some(e=>e.kind==='tank_he'));
  assert.equal(g.hp,g.maxHp);
});

test('hull damage slows reloads and restored hull strength clears the penalty',()=>{
  const {s,a,b}=span('tank','rifle');
  const cooldowns=[];
  for (const fraction of [.6,.3,.85]) {
    a.hp=a.maxHp*fraction;
    run(s,1,order(a,b,'FIRE'));
    cooldowns.push([vehicleCondition(a),a.weaponCooldown]);
    a.holdFire=true;
    run(s,7*hz);
  }
  assert.deepEqual(cooldowns.map(c=>c[0]),['damaged','critical','operational']);
  assert.ok(cooldowns[1][1]>cooldowns[0][1] && cooldowns[0][1]>cooldowns[2][1] && cooldowns[2][1]>0);
});

test('a squad closes from outside reach, stops short, then disables tracks after three seconds',()=>{
  const {s,u,t}=encounter('rifle',17);
  run(s,1,order(u,t));
  for(let i=0;i<6*hz && !u.assaultTicks;i++) stepGameState(s);
  assert.equal(u.assaultTicks,1);
  assert.ok(Math.hypot(u.x-t.x,u.z-t.z)<=6);
  run(s,3*hz-2);
  assert.equal(t.hp,t.maxHp);
  assert.equal(u.assaultCharges,1);
  const hit=run(s,1).find(e=>e.type==='HULL_DAMAGE');
  assert.equal(hit.source,'charge');
  assert.equal(t.immobilized,true);
  assert.equal(t.hp,t.maxHp-Math.ceil(t.maxHp*.58));
  assert.equal(u.rockets,2);
  assert.equal(u.assaultCharges,0);
  assert.equal(u.assaultTicks,0);
  const rejected=run(s,1,order(u,t),{...order(t,u,'MOVE'),targetUnitId:null,z:t.z-35});
  assert.deepEqual(rejected.filter(e=>e.type==='ORDER_REJECTED').map(e=>e.reason),['NO_CHARGE','IMMOBILIZED']);
  const start=t.z;
  u.holdFire=true;
  t.holdFire=false;
  assert.ok(!run(s,6*hz).some(e=>e.type==='MUZZLE_FLASH'&&e.unitId===t.id));
  assert.ok(run(s,6*hz).some(e=>e.type==='MUZZLE_FLASH'&&e.unitId===t.id));
  assert.equal(t.z,start);
});

test('an engineer can finish damaged armor in two seconds and the kill is counted once',()=>{
  const {s,u,t}=encounter('engineer');
  t.hp=100;
  const events=run(s,2*hz,order(u,t));
  assert.equal(t.alive,false);
  assert.equal(s.factions.severia.stats.vehiclesLost,1);
  assert.equal(events.filter(e=>e.type==='UNIT_DESTROYED').length,1);
});

test('halt, lost contact, suppression, moving out of reach and a late escort all save the charge',()=>{
  for(const reason of ['STOP','NO_CONTACT','ASSAULT_PINNED','MOVED_OFF','ESCORTED']) {
    const {s,u,t,g}=encounter('support',5,'rifle');
    run(s,hz,order(u,t));
    assert.equal(u.assaultTicks,hz);
    if(reason==='NO_CONTACT') t.spottedByOrelia=false;
    if(reason==='ASSAULT_PINNED') u.suppression=70;
    if(reason==='MOVED_OFF') t.z-=8;
    if(reason==='ESCORTED') g.holdFire=false;
    stepGameState(s,reason==='STOP'?[order(u,t,'STOP')]:[]);
    if(reason!=='STOP') assert.ok(s.events.some(e=>e.reason===reason),reason);
    assert.equal(u.assaultTicks,0,reason);
    assert.equal(u.assaultCharges,1,reason);
    assert.equal(t.immobilized,false,reason);
  }
});

test('unseen guards never leak into previews, alert guards stop assaults and pinned guards cannot',()=>{
  const {s,u,t,g}=encounter('scout',5,'rifle');
  const preview=()=>vehicleAssaultPreview(s,u.faction,[u],t);
  g.holdFire=false;
  g.spottedByOrelia=false;
  assert.equal(preview().risk,false);
  assert.ok(run(s,1,order(u,t)).some(e=>e.reason==='ESCORTED'));
  g.spottedByOrelia=true;
  assert.equal(preview().risk,true);
  g.suppression=80;
  g.moraleState='Pinned';
  assert.equal(preview().risk,false);
  g.x=3;
  assert.equal(mapFireTarget({...s,units:[g,t]},u.faction,t.x,t.z),t);
  run(s,3*hz,order(u,t));
  assert.equal(t.immobilized,true);
});

test('engineers can get a disabled vehicle moving again with spare parts',()=>{
  const {s,u,t,g}=encounter('support',5,'engineer');
  run(s,3*hz,order(u,t));
  assert.ok(t.immobilized);
  const parts=g.repairParts;
  u.holdFire=true;
  assert.ok(run(s,8*hz).some(e=>e.type==='MOBILITY_RESTORED'));
  assert.ok(g.repairParts<parts);
  assert.equal(t.immobilized,false);
});

test('rifles get two rockets, scouts get one, even with empty magazines. Crates replace rockets',()=>{
  for(const type of ['rifle','scout']) {
    const {s,u,t}=encounter(type,75);
    const count=type==='rifle'?2:1;
    assert.equal(u.rockets,count);
    Object.assign(u,{ammo:0,reserveUsed:true});
    const events=run(s,6*hz,order(u,t,'FIRE'));
    assert.equal(u.rockets,count-1);
    assert.equal(u.ammo,0);
    assert.ok(events.some(e=>e.type==='HULL_DAMAGE'||e.type==='ROCKET_MISS'));
    if (type==='scout') assert.equal(fireSolution(s,u,t).reason,'NO_ROCKETS');
    Object.assign(u,{ammo:u.maxAmmo,holdFire:true});
    const crate={kind:'crates',ammoRemaining:18,x:u.x,z:u.z};
    s.props.push(crate);
    run(s,hz);
    assert.equal(u.rockets,count);
    assert.equal(crate.ammoRemaining,0);
  }
});

test('a final scout rocket is held on a distant frontal contact, with greater damage on side and rear hits',()=>{
  const damage=[];
  for(const angle of [0,Math.PI/2,Math.PI]) {
    const {s,u,t}=encounter('scout',75);
    u.holdFire=false;
    run(s,4*hz);
    assert.equal(u.rockets,1);
    t.targetFacingYaw=t.hullYaw=angle;
    const hit=run(s,4*hz,order(u,t,'FIRE')).find(e=>e.type==='HULL_DAMAGE');
    assert.ok(hit);
    damage.push(hit.amount);
  }
  assert.ok(damage[0]<damage[1]&&damage[1]<damage[2]);
});

test('both rifle squads conserve their last frontal rocket but can finish an exposed rear with two hits',()=>{
  for (const reverse of [false,true]) for (const rear of [false,true]) {
    const {s,a,b}=reverse?span('tank','rifle'):span('rifle','tank');
    const [team,tank]=reverse?[b,a]:[a,b];
    const era=tank.eraBlocks;
    if (rear) tank.hullYaw=tank.targetFacingYaw=tank.hullYaw+Math.PI;
    const hits=run(s,6*hz,order(team,tank,'FIRE')).filter(e=>e.type==='HULL_DAMAGE');
    assert.equal(hits.length,rear?2:1);
    assert.equal(team.rockets,rear?0:1);
    assert.equal(tank.eraBlocks,rear?era:era-1);
    assert.equal(tank.alive,!rear);
    if (!rear) assert.ok(tank.hp>tank.maxHp*.9);
  }
});

test('direct HE damages the hull, near misses fall off, smoke and distant bursts leave it intact',()=>{
  for(const [kind,offset] of [['he',0],['he',3],['he',9],['smoke',0]]) {
    const {s,t}=encounter('support',75);
    s.pendingStrikes.push({strikeKind:kind,faction:'orelia',x:t.x+offset,z:t.z,caliberMm:60,
      scatter:0,radius:12,shellsLeft:1,nextShellTick:s.tick+1});
    run(s,1);
    const loss=t.maxHp-t.hp;
    if(kind==='smoke'||offset===9) assert.equal(loss,0);
    else if(offset===3) assert.ok(loss>0&&loss<58);
    else assert.equal(loss,58);
    assert.equal(t.stunnedTicks>0,kind==='he'&&offset===0);
  }
  const {t}=encounter();
  t.hullYaw=Math.PI/2;
  assert.equal(blastEffect(t,t.x+3,t.z,82,'mortar_he').direct,true);
  assert.equal(blastEffect(t,t.x,t.z+3,82,'mortar_he').direct,false);
});

test('aimed mortar HE flies to the observed position and a tank can escape after launch',()=>{
  for (const moves of [false,true]) {
    const {s,u,t}=encounter('mortar_light',75);
    const solution=fireSolution(s,u,t);
    assert.ok(solution.scatter<fireSolution(s,u,{x:t.x,z:t.z}).scatter);
    run(s,1,order(u,t,'FIRE'));
    for(let i=0;i<7*hz && u.ammo===u.maxAmmo;i++) stepGameState(s);
    assert.equal(u.ammo,u.maxAmmo-1);
    assert.equal(t.hp,t.maxHp);
    if(moves) t.x+=22;
    run(s,Math.ceil(solution.flightSeconds*hz)+3);
    assert.equal(t.hp<t.maxHp,!moves);
  }
});

test('the AI only commits adjacent infantry against spotted, isolated armor',()=>{
  const {computeAiCommands}=require('./aiCommander.js');
  const {s,u,t,g}=encounter('rifle',5,'scout');
  u.holdFire=false;
  g.holdFire=false;
  const plan=()=>computeAiCommands(s,'orelia').filter(c=>c.targetUnitId===t.id&&c.orderType==='ASSAULT');
  assert.equal(plan().length,0);
  g.holdFire=true;
  t.spottedByOrelia=false;
  assert.equal(plan().length,0);
  t.spottedByOrelia=true;
  t.speed=4;
  assert.equal(plan().length,0);
  t.speed=0;
  const orders=plan();
  assert.equal(orders.length,1);
  assert.deepEqual(orders[0].unitIds,[u.id]);
  run(s,3*hz,...orders);
  assert.ok(t.immobilized);
});

test('lethal off-map HE credits an enemy vehicle loss and never rewards friendly fire',()=>{
  for (const faction of ['orelia','severia']) {
    const {s,t}=encounter('rifle',75);
    t.hp=10;
    s.pendingStrikes.push({strikeKind:'he',faction,x:t.x,z:t.z,caliberMm:120,
      scatter:0,radius:18,shellsLeft:1,nextShellTick:s.tick+1});
    run(s,1);
    assert.equal(t.alive,false);
    assert.equal(s.factions.severia.stats.vehiclesLost,1);
    assert.equal(s.factions[faction].stats.killsVehicles,faction==='orelia'?1:0);
  }
});
