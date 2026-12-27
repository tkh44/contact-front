const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash,
  SIM_TICK_RATE:hz,RELAY_FIRE_SECONDS,RELAY_LINK_RANGE,fireSolution,canEngage,hasClearShot,
  getUnitDefinition}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');

const place=(u,x,z)=>Object.assign(u,{x,z,y:getElevationAt(x,z),holdFire:true});
const cloud=(x=0,z=150,radius=14)=>({x,z,radius,maxRadius:radius,density:1,maxTtl:900,ttl:600});
function drill({side='orelia',role='rifle',link='command',target='rifle',opts={},smoke=true}={}) {
  const south=side==='orelia';
  const initial={seed:2026,autoStartBattle:true,...opts,
    oreliaLoadout:south?['otf_'+role,'otf_'+link]:['otf_'+target],
    severiaLoadout:south?['sga_'+target]:['sga_'+role,'sga_'+link]};
  const s=createGameState(initial);
  const [gun,obs]=s.units.filter(u=>u.faction===side),foe=s.units.find(u=>u.faction!==side);
  place(gun,0,190);place(obs,45,164);place(foe,0,115);
  if(smoke) s.smokes.push(cloud());
  stepGameState(s);
  const direct={cmd:'ORDER_UNITS',faction:side,unitIds:[gun.id],orderType:'FIRE',
    targetUnitId:foe.id,x:foe.x,z:foe.z};
  const preview=()=>fireSolution(s,gun,foe);
  const fire=()=>stepGameState(s,[direct]);
  return {s,gun,obs,foe,direct,preview,fire,initial};
}

for(const side of ['orelia','severia'])for(const [link,label] of [['command','Drone'],['recon','Recon']]){
  test(side+' '+label+' relays directed rifle and MG suppression for exactly four seconds',()=>{
    for(const role of ['rifle','support']){
      const {s,gun,obs,foe,preview,fire}=drill({side,link,role});
      const oldHash=computeStateHash(s);
      assert.ok(!canEngage(s,gun,foe) && !hasClearShot(s,gun,foe) && hasClearShot(s,obs,foe));
      assert.deepEqual([preview().reason,preview().relay,preview().radius],[null,label,12]);
      assert.equal(oldHash,computeStateHash(s),'hover has no side effects');
      const start=s.tick,ammo=gun.ammo,grenades=gun.grenades,rockets=gun.rockets;
      let shots=0,peak=0;
      for(let i=0;i<4*hz;i++){
        if(!i) fire(); else stepGameState(s);
        const o=gun.fireOrder;
        assert.equal(o?.relay,label);
        assert.equal(o.observerId,obs.id);
        assert.equal(o.untilTick,start+RELAY_FIRE_SECONDS*hz);
        assert.equal(o.targetUnitId,null);
        assert.equal(gun.autoTargetId,null);
        assert.equal(fireSolution(s,gun,o).relay,label);
        for(const e of s.events)if(e.type==='TRACER'){
          shots++;
          assert.ok(!e.hit && e.unitId===gun.id);
        }
        peak=Math.max(peak,foe.suppression);
        assert.equal(foe.hp,foe.maxHp);
        assert.equal(s.projectiles.length,0);
      }
      assert.ok(shots>=5 && shots<=11 && peak>10 && peak<58);
      assert.deepEqual([gun.ammo,gun.grenades,gun.rockets],[ammo-shots,grenades,rockets]);
      stepGameState(s);
      assert.equal(gun.fireOrder,null);
    }
  });
}

test('only a new directed order can authorize a relay, never auto, terrain fire or an interrupted clear focus',()=>{
  const {s,gun,foe,direct}=drill();
  gun.holdFire=false;
  for(let i=0;i<3*hz;i++)stepGameState(s);
  assert.equal(gun.ammo,gun.maxAmmo);
  const area={...direct,targetUnitId:null};
  assert.equal(fireSolution(s,gun,area).reason,'BLOCKED');
  stepGameState(s,[area]);
  assert.ok(!gun.fireOrder && s.events.some(e=>e.type==='ORDER_REJECTED'));
  s.smokes.length=0;
  stepGameState(s,[direct]);
  assert.equal(gun.fireOrder.targetUnitId,foe.id);
  const ammo=gun.ammo;
  s.smokes.push(cloud());
  stepGameState(s);
  assert.equal(gun.fireOrder,null);
  assert.equal(gun.ammo,ammo);
  assert.ok(s.events.some(e=>e.reason==='BLOCKED'));
});

test('the radio requires an active allied observer within the command radius and an independent sight line',()=>{
  assert.equal(RELAY_LINK_RANGE,55);
  for(const tag of ['otf','sga'])assert.equal(getUnitDefinition(tag+'_command').commandRadius,RELAY_LINK_RANGE);
  const {s,gun,obs,foe,preview}=drill();
  place(obs,55,190);
  assert.equal(preview().relay,'Drone');
  for(const change of [{x:55.01},{alive:false},{carrierId:'transport'},{stunnedTicks:1},
    {moraleState:'Routed'},{moraleState:'Pinned'},{moraleState:'Panicked'},{faction:foe.faction},
    {x:0,z:184},{sightRange:30}]){
    const old={...obs};
    Object.assign(obs,change);
    assert.equal(preview().reason,'BLOCKED',JSON.stringify(change));
    Object.assign(obs,old);
  }
  foe.spottedByOrelia=false;
  assert.equal(preview().reason,'NO_CONTACT');
  assert.equal(gun.ammo,gun.maxAmmo);
  assert.equal(s.smokes.length,1);
  assert.equal(drill({link:'scout'}).preview().reason,'BLOCKED');
});

test('no relay for heavy weapons, non-rifle teams, vehicles or a second screen',()=>{
  for(const role of ['atgm','tank','btr','breach','command','engineer','scout','at_gun','mortar_light']){
    const {preview}=drill({role});
    assert.equal(preview().relay,undefined,role);
  }
  for(const target of ['tank','ifv','recon'])assert.equal(drill({target}).preview().relay,undefined);
  for(const sm of [cloud(0,186),cloud(0,118),cloud(0,165),cloud()]){
    const {s,preview}=drill();
    s.smokes.push(sm);
    assert.equal(preview().reason,'BLOCKED');
    if(sm.z!==150) {
      s.smokes.shift();
      assert.equal(Boolean(preview().relay),sm.z===165);
    }
  }
});

test('a smoke cloud cannot mask a second solid blocker, ridge or deep woodland',()=>{
  const {s,gun,obs,foe,preview}=drill();
  const wall={id:'wall',x:0,z:136,width:4,depth:4,height:10,rotY:0};
  s.buildings.push(wall);
  assert.ok(hasClearShot(s,obs,foe));
  assert.equal(preview().reason,'BLOCKED');
  wall.state='rubbled';
  assert.equal(preview().relay,'Drone');
  gun.y-=10;
  assert.equal(preview().reason,'BLOCKED');
  gun.y+=10;
  // The road in the central lane is a clearing. Shift the entire exercise
  // onto grass before adding a thick stand of trees along the shooter's ray.
  for(const u of s.units) place(u,u.x-400,u.z);
  s.smokes[0].x-=400;
  s.forests=[];
  assert.equal(preview().relay,'Drone');
  s.forests=[{x:-400,z:145,radius:17}];
  assert.ok(hasClearShot(s,obs,foe));
  assert.equal(preview().reason,'BLOCKED');
});

test('relay freezes the point, cannot chase a withdrawal and ends on lost link or smoke',()=>{
  for(const stop of ['range','smoke','sight','stacked']){
    const {s,gun,obs,foe,fire}=drill();
    fire();
    const x=foe.x,z=foe.z;
    place(foe,25,115);
    for(let i=0;i<hz;i++){
      stepGameState(s);
      assert.deepEqual([gun.fireOrder.x,gun.fireOrder.z],[x,z]);
      assert.equal(gun.autoTargetId,null);
      for(const e of s.events)if(e.type==='TRACER')assert.ok(Math.abs(e.toX-x)<=7);
    }
    assert.equal(foe.suppression,0);
    const ammo=gun.ammo;
    if(stop==='smoke')s.smokes.length=0;
    if(stop==='range')place(obs,80,160);
    if(stop==='sight')place(obs,1,185);
    if(stop==='stacked')s.smokes.push(cloud(0,170));
    stepGameState(s);
    assert.ok(!gun.fireOrder && gun.ammo===ammo);
  }
});

test('replay and resume restore the fixed point and earlier tapes preserve a blocked shot',()=>{
  const {initial,s,gun,direct}=drill();
  const rec=createReplayRecorder(initial);
  assert.equal(rec.initialOpts.relayVersion,2);
  const before=structuredClone(s);
  rec.record(s.tick+1,[direct]);
  stepGameState(s,[direct]);
  const midHash=computeStateHash(s);
  const mid=stepReplayPlayback(JSON.parse(JSON.stringify(rec.toJSON())),s.tick,before);
  assert.equal(computeStateHash(mid),midHash);
  assert.deepEqual(mid.units[0].fireOrder,gun.fireOrder);
  for(let i=0;i<2*hz;i++)stepGameState(s);
  const resumed=stepReplayPlayback(rec.finalize(s),s.tick,structuredClone(mid));
  assert.equal(computeStateHash(resumed),computeStateHash(s));
  const old={autoStartBattle:true,ruleset:3,combatVersion:2,garrisonVersion:2};
  for(const opts of [old,createReplayRecorder(old).initialOpts]){
    const legacy=drill({opts});
    assert.equal(legacy.s.relayVersion,1);
    legacy.fire();
    assert.ok(!legacy.gun.fireOrder && legacy.s.events.some(e=>e.reason==='BLOCKED'));
  }
});

test('first relayed burst gives half normal area pressure and spends the same ammo',()=>{
  for(const role of ['support','rifle']){
    const relay=drill({role}),clear=drill({role,smoke:false});
    relay.fire();
    stepGameState(clear.s,[{...clear.direct,targetUnitId:null}]);
    assert.ok(clear.foe.suppression>0);
    assert.equal(relay.foe.suppression,clear.foe.suppression*.5);
    assert.equal(relay.gun.ammo,clear.gun.ammo);
    assert.equal(relay.foe.hp,relay.foe.maxHp);
  }
});

test('smoke at a garrison does not waive the second ray out of the actual aperture',()=>{
  const {s,gun,obs,foe,preview}=drill();
  const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
  place(gun,-34,91); place(obs,11,99); place(foe,-24,126);
  s.smokes=[cloud(-29,105,8)];
  stepGameState(s,[{cmd:'ORDER_UNITS',faction:gun.faction,unitIds:[gun.id],orderType:'GARRISON',
    x:b.x,z:b.z,buildingId:b.id}]);
  assert.equal(gun.garrisonBuildingId,b.id);
  assert.equal(preview().relay,'Drone');
  s.buildings.push({id:'corner',x:-33,z:93.6,width:.44,depth:.44,height:13,rotY:0});
  assert.ok(hasClearShot(s,obs,foe));
  assert.equal(preview().reason,'BLOCKED');
});

test('a second concealed team in the beaten zone does not take suppression or leak its position',()=>{
  const {s,foe,obs,fire}=drill();
  const other=structuredClone(foe);
  other.id='severia_2';
  place(other,10,115);
  s.units.push(other);
  s.buildings.push({id:'outbuilding',x:27.5,z:139.5,width:2,depth:2,height:10,rotY:0});
  stepGameState(s);
  assert.ok(hasClearShot(s,obs,foe) && !hasClearShot(s,obs,other));
  const remembered=other.lastKnownPos.orelia?.tick;
  fire();
  assert.ok(foe.suppression>0);
  assert.equal(other.suppression,0);
  assert.equal(other.spottedByOrelia,false);
  assert.equal(other.lastKnownPos.orelia?.tick,remembered);
});

test('a relayed burst cannot borrow the next window to suppress behind a wall',()=>{
  const {s,gun,obs,foe,fire,preview}=drill();
  const {firingPort}=require('./garrison.js');
  const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
  const other=structuredClone(foe);
  other.id='severia_2';
  s.units.push(other);
  place(gun,-34,91); place(obs,11,99); place(foe,-17,126); place(other,-27,126);
  s.smokes=[cloud(-29,105,8)];
  stepGameState(s,[{cmd:'ORDER_UNITS',faction:gun.faction,unitIds:[gun.id],orderType:'GARRISON',
    x:b.x,z:b.z,buildingId:b.id}]);
  const port=firingPort(b,foe);
  assert.notEqual(port.x,firingPort(b,other).x);
  s.buildings.push({id:'corner',x:port.x+(other.x-port.x)*.2,z:97.2,width:.44,depth:.44,height:13,rotY:0});
  assert.equal(preview().relay,'Drone');
  assert.equal(fireSolution(s,gun,other).relay,'Drone','a separate order could use another window');
  fire();
  assert.ok(foe.suppression>0);
  assert.equal(other.suppression,0);
});
