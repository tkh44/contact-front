'use strict';
// Paired trials. Keep the same opponent, mission, support and seed. Changing
// the package can shift later spawns. Use --fixed to control for that effect.
const assert=require('node:assert/strict');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
process.env.CONTACT_FRONT_MAP='siversk';
require('../src/game/runSimCli.js');
const {createGameState,stepGameState,SIM_TICK_RATE:hz,PRESET_LOADOUTS,
  getUnitDefinition,computeStateHash,AREA_FIRE_SECONDS}=require('../src/game/simCore.js');
const {computeAiCommands}=require('../src/game/aiCommander.js');
const {getElevationAt}=require('../src/game/mapData.js');
const {EARTHWORKS}=require('../src/game/earthworks.js');

const packages={
  tank:['otf_tank'],
  vehicles:['otf_btr','otf_recon'],
  guns:['otf_at_gun','otf_at_gun'],
  infantry:['otf_rifle','otf_support','otf_mortar_medium']
};
const cost=list=>list.reduce((sum,id)=>sum+getUnitDefinition(id).cost,0);
function battle(seed,plan,fixed=false) {
  const group=packages[plan];
  assert.equal(cost(group),340);
  const list=PRESET_LOADOUTS.orelia.flatMap(id=>id==='otf_tank'?group:id);
  assert.equal(cost(list),cost(PRESET_LOADOUTS.orelia));
  const s=createGameState({seed,autoStartBattle:true,oreliaLoadout:list});
  const south=s.units.filter(u=>u.faction==='orelia');
  assert.deepEqual(south.map(u=>u.typeId),list.filter(id=>getUnitDefinition(id).category!=='support'));
  const start=list.indexOf(group[0],PRESET_LOADOUTS.orelia.indexOf('otf_tank'));
  const measured=south.slice(start,start+group.length);
  assert.deepEqual(measured.map(u=>u.typeId),group);
  if(fixed){
    const baseline=createGameState({seed,autoStartBattle:true}).units.filter(u=>u.faction==='orelia');
    for (const [index,u] of south.entries()) {
      const local=index-start;
      const origin=baseline[index<start?index:local<group.length?start:index-group.length+1];
      const x=origin.x,z=origin.z+(local>0 && local<group.length ? local===1?10:-10 : 0);
      Object.assign(u,{x,z,y:getElevationAt(x,z)});
    }
  }
  let armorDamage=0,hits=0;
  while(!s.done && s.tick<s.maxTicks) {
    stepGameState(s,[...computeAiCommands(s,'orelia'),...computeAiCommands(s,'severia')]);
    for(const e of s.events)if(e.type==='HULL_DAMAGE' && e.faction==='severia' &&
      measured.some(u=>u.id===e.attackerId)){armorDamage+=e.amount;hits++}
  }
  return {seed,plan,winner:s.winner,seconds:Math.round(s.timeSec),armorDamage,hits,
    enemyLosses:s.stats.severiaCasualties,hash:computeStateHash(s)};
}

function lane(seed,side,terrain,mode,opts={}) {
  const s=createGameState({...opts,seed,autoStartBattle:true,oreliaLoadout:['otf_rifle'],severiaLoadout:['sga_rifle']});
  const gun=s.units.find(u=>u.faction===side),defender=s.units.find(u=>u!==gun);
  const house=s.buildings.find(b=>b.id==='bldg_apt_sq_west');
  const trench=EARTHWORKS.find(w=>w.kind==='trench' && w.x===-292 && w.z===69);
  const {x,z}=terrain==='trench'?trench:terrain==='flat'?house:{x:0,z:115};
  function place(u,x,z,yaw) {
    Object.assign(u,{x,z,y:getElevationAt(x,z),hullYaw:yaw,targetFacingYaw:yaw,holdFire:u===defender});
  }
  const yaw=terrain==='flat'?Math.PI/2:0;
  place(gun,x+53*Math.sin(yaw),z+53*Math.cos(yaw),yaw+Math.PI);
  place(defender,x,z,yaw);
  if (terrain==='flat') {
    defender.garrisonBuildingId=house.id;
    defender.windowYaw=yaw;
    house.garrisonIds.push(defender.id);
  }
  let pin=null,firstLoss=null,peak=0,firstMissionPeak=0;
  const mission={cmd:'ORDER_UNITS',orderType:'FIRE',faction:side,unitIds:[gun.id],x,z};
  for(let tick=0;tick<hz*30&&!s.done;tick++){
    stepGameState(s,mode==='area' && tick%(AREA_FIRE_SECONDS*hz)===0?[mission]:[]);
    if(defender.moraleState==='Pinned')pin??=s.timeSec;
    if(defender.aliveCount<defender.maxCount)firstLoss??=s.timeSec;
    peak=Math.max(peak,defender.suppression);
    if(tick<AREA_FIRE_SECONDS*hz)firstMissionPeak=peak;
  }
  assert.ok(gun.maxAmmo>gun.ammo,'unobstructed firing lane');
  return {seed,side,terrain,mode,firstLoss,pin,peak,firstMissionPeak,damage:defender.maxHp-defender.hp,
    losses:defender.maxCount-defender.aliveCount,bursts:gun.maxAmmo-gun.ammo};
}

// Isolated design experiment only. Do not change the shipping tank. A direct
// 120mm hit degrades the observer for 10s while normal squad spotting continues.
function optics(distance,escort=false,offset=0) {
  const s=createGameState({seed:2026,autoStartBattle:true,
    oreliaLoadout:escort?['otf_tank','otf_scout']:['otf_tank'],severiaLoadout:['sga_tank']});
  const tank=s.units[0],foe=s.units.at(-1);
  for (const unit of s.units) {
    const x=unit===tank?0:unit===foe?distance:25;
    Object.assign(unit,{x,z:90,y:getElevationAt(x,90),holdFire:true});
  }
  stepGameState(s);
  const seenBefore=foe.spottedByOrelia,initial=tank.sightRange;
  s.pendingStrikes.push({strikeKind:'he',faction:'severia',caliberMm:120,x:offset,z:90,
    scatter:0,radius:12,shellsLeft:1,nextShellTick:s.tick+1});
  stepGameState(s);
  const hit=s.events.find(e=>e.type==='HULL_DAMAGE' && e.unitId===tank.id);
  if(hit?.arc==='direct' && hit.source==='mortar_he') tank.sightRange=Math.round(initial*.65);
  const sight=tank.sightRange;
  let blindTicks=0,afterStun=0;
  for(let i=1;i<10*hz;i++){
    stepGameState(s);
    if(!foe.spottedByOrelia){
      blindTicks++;
      if(!tank.stunnedTicks)afterStun++;
    }
  }
  tank.sightRange=initial;
  stepGameState(s);
  return {distance,escort,arc:hit?.arc,seenBefore,sight,blindTicks,afterStun,seenAfter:foe.spottedByOrelia};
}

const mean=(rows,key)=>Number((rows.reduce((n,r)=>n+r[key],0)/rows.length).toFixed(2));
if(!isMainThread)parentPort.postMessage(workerData.seeds.map(seed=>battle(seed,workerData.plan,workerData.fixed)));
else if(require.main===module) {
  const fixed=process.argv.includes('--fixed');
  const count=Number(process.argv.slice(2).find(arg=>arg!=='--fixed')||12);
  assert.ok(Number.isInteger(count) && count>0);
  const seeds=Array.from({length:count},(_,i)=>2026+i*7919);
  const jobs=Object.keys(packages).map(plan=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{seeds,plan,fixed}});
    worker.once('message',rows=>resolve({plan,wins:rows.filter(r=>r.winner==='orelia').length,
      meanSeconds:mean(rows,'seconds'),packageArmorDamage:mean(rows,'armorDamage'),
      meanEnemyLosses:mean(rows,'enemyLosses'),rows}));
    worker.once('error',reject);
  }));
  const lanes=[];
  for(const terrain of ['open','trench','flat'])for(const mode of ['direct','area']){
    const rows=seeds.flatMap(seed=>['orelia','severia'].map(side=>lane(seed,side,terrain,mode)));
    const pinned=rows.filter(r=>r.pin);
    lanes.push({terrain,mode,observations:rows.length,pinned:pinned.length,
      firstMissionPins:pinned.filter(r=>r.pin<=AREA_FIRE_SECONDS).length,
      meanPinSeconds:pinned.length?mean(pinned,'pin'):null,
      losses:mean(rows,'losses'),peak:mean(rows,'peak'),damage:mean(rows,'damage'),bursts:mean(rows,'bursts')});
  }
  Promise.all(jobs).then(packages=>console.log(JSON.stringify({seeds,fixed,lanes,packages,
    opticsTrial:[optics(120),optics(180),optics(180,true),optics(180,false,5)]},null,2)))
    .catch(e=>{console.error(e);process.exitCode=1});
}
module.exports={lane,battle,packages,optics};
