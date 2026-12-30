const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');
const {soloRules}=require('./soloRules.js');
const {concreteImpact}=require('./buildingDamage.js');
const {drawFireLanes}=require('./fieldMap.js');

const rules=soloRules('laurelgate');
const sites=['bunker_south_bridge','bunker_lodge_gate'];
const options={...rules,seed:2030,autoStartBattle:true,oreliaLoadout:['otf_tank','otf_mortar_he','otf_mortar_he']};
const bunker=(s,id)=>s.buildings.find(b=>b.id===id);

function fixture(id,role='tank') {
  const s=createGameState({...options,oreliaLoadout:['otf_'+role]});
  const b=bunker(s,id),a=s.units[0],d=s.units.find(u=>u.id===b.garrisonIds[0]);
  // Isolate the weapon without bypassing reload, aiming, dispersion or morale.
  s.units=[a,d];
  d.ammo=d.rockets=0;
  const z=b.z+(role.startsWith('mortar')?95:35);
  Object.assign(a,{x:b.x,z,y:getElevationAt(b.x,z),turretYaw:Math.PI,hullYaw:Math.PI,holdFire:true,weaponYaw:Math.PI});
  const fire={cmd:'ORDER_UNITS',faction:a.faction,unitIds:[a.id],orderType:'FIRE',x:b.x,z:b.z,buildingId:id};
  return {a,b,d,s,fire};
}

for(const id of sites) {
  test(id+' · an aimed tank order drops the cracked roof and vacates all stations',()=>{
    const {s,a,b,d,fire}=fixture(id);
    assert.equal(b.hp,270);
    assert.equal(d.typeId,'sga_rifle');
    assert.ok(Math.abs(d.cover-.6516)<.001);
    const labels=[];
    drawFireLanes(new Proxy({},{get:()=>()=>{}}),s,[a],[],{x:b.x,z:b.z},
      (x,z)=>({x,y:z,visible:true}),(_,label)=>labels.push(label),a.faction);
    assert.match(labels.at(-1),/STRUCTURE 54%.*2 DIRECT HITS/);
    const events=[];
    for(let i=0;i<370 && b.hp;i++) {
      stepGameState(s,i===0?[fire]:[]);
      events.push(...s.events.filter(e=>e.buildingId===id && e.impactFaction===a.faction));
    }
    assert.equal(b.state,'rubbled');
    assert.deepEqual(events.map(e=>e.stage),[3,4]);
    assert.equal(d.garrisonBuildingId,null);
    assert.deepEqual(b.garrisonIds,[]);
  });
  test(id+' · autocannon fire can finish concrete below the old limit',()=>{
    const {s,b,d,fire}=fixture(id,'ifv');
    b.hp=3;
    for(let i=0;i<160 && b.hp;i++) stepGameState(s,i?[]:[fire]);
    assert.equal(b.hp,0);
    assert.equal(d.garrisonBuildingId,null);
    assert.deepEqual(b.garrisonIds,[]);
  });
}

test('panic forces a fallback from critical concrete even if panic preceded the hit',()=>{
  const {s,b,d}=fixture(sites[0]);
  d.suppression=100;
  stepGameState(s);
  assert.equal(d.moraleState,'Panicked');
  assert.equal(d.garrisonBuildingId,b.id);
  b.hp=140;
  stepGameState(s);
  assert.equal(d.garrisonBuildingId,null);
  assert.equal(d.order,'FALLBACK');
  assert.ok(d.waypoints.length);
  assert.ok(!s.events.some(e=>e.unitId===d.id && e.type==='MORALE_CHANGE'));
});

test('concrete responds to near misses and distinguishes air support from a mortar',()=>{
  const hit=(kind,mm,jet=false,d=0)=>concreteImpact(kind,mm,jet,d,15);
  assert.ok(hit('mortar_he',82,true)>hit('mortar_he',82));
  assert.ok(hit('mortar_he',82)>hit('mortar_he',60));
  assert.ok(hit('strafe',30)>0 && hit('strafe',30)<hit('mortar_he',60));
  assert.equal(hit('grenade',40),0);
  assert.ok(hit('tank_he',125,false,2)>hit('tank_he',125,false,4));
  assert.equal(hit('tank_he',125,false,6),0);
});

test('field return restores prior integrity and collapse instead of applying opening damage twice',()=>{
  const buildings=sites.map((id,i)=>({id,hp:i?0:411}));
  const s=createGameState({...options,campaign:{chapter:4,buildings}});
  assert.equal(bunker(s,sites[0]).hp,411);
  assert.equal(bunker(s,sites[1]).state,'rubbled');
});

test('new and archived Gate missions replay their recorded airstrike and concrete rules',()=>{
  for(const version of [4,rules.battlefieldVersion]) {
    const opts={...options,battlefieldVersion:version};
    const s=createGameState(opts),rec=createReplayRecorder(opts),b=bunker(s,sites[0]);
    assert.equal(b.hp,version===4?500:270);
    assert.equal(bunker(s,'bunker_north_gate').hp,500);
    assert.equal(bunker(s,'bunker_east_knob').hp,200);
    for(let i=0;i<510;i++) {
      const cmds=i%300===0?[{cmd:'CALL_OFFMAP',faction:'orelia',strikeKind:'he',flight:'jet',x:b.x,z:b.z}]:[];
      if(cmds.length) rec.record(s.tick+1,cmds);
      stepGameState(s,cmds);
    }
    assert.equal(rec.initialOpts.battlefieldVersion,version);
    const replay=stepReplayPlayback(rec.finalize(s),s.tick);
    assert.equal(computeStateHash(replay),computeStateHash(s));
    assert.ok(version===4?b.hp>0:b.hp<270);
  }
});
