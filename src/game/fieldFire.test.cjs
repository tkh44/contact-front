const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');

// Each map is selected once at module load. Exercise the actual solo start
// and combat loop in a clean module graph for each one.
if (process.argv[2] !== '--map') {
  for (const map of ['siversk','orchard','axle','laurelgate']) {
    test(map+' · heavy weapons, garrison fallback and archived field rules', () => {
      execFileSync(process.execPath,[__filename,'--map',map],{stdio:'inherit'});
    });
  }
} else {
  const map=process.env.CONTACT_FRONT_MAP=process.argv[3];
  require('./runSimCli.js');
  const {createGameState,stepGameState,fireSolution}=require('./simCore.js');
  const {soloRules}=require('./soloRules.js');
  const {getElevationAt}=require('./mapData.js');
  const {drawFireLanes}=require('./fieldMap.js');
  const rules=soloRules(map);
  const archived=map==='laurelgate' ? 5 : 4;
  const start=(version=rules.battlefieldVersion)=>createGameState({...rules,battlefieldVersion:version,
    campaign:map==='axle'?{chapter:1}:undefined,seed:2030,autoStartBattle:true,oreliaLoadout:['otf_ifv','otf_breach','otf_tank'],severiaLoadout:['sga_rifle']});
  const initial=start();
  assert.equal(initial.battlefieldVersion,8);
  const sites=initial.buildings.filter(b=>b.garrisonable && !b.passable && b.hp>0);
  const house=sites.find(b=>b.kind==='house' && b.hp===b.maxHp && b.hp>148 && b.hp<=240);
  function fixture(id,role='ifv',version) {
    const s=start(version);
    const b=[...s.buildings,...s.fieldPosts].find(b=>b.id===id);
    const a=s.units.find(u=>u.typeId==='otf_'+role);
    const d=s.units.find(u=>u.typeId==='sga_rifle');
    s.units=[a,d,...s.units.filter(u=>u.isConvoy)];
    for (const site of s.buildings) site.garrisonIds=[];
    Object.assign(d,{x:b.x,z:b.z,y:getElevationAt(b.x,b.z),garrisonBuildingId:b.id,
      holdFire:true,ammo:0,rockets:0,waypoints:[]});
    b.garrisonIds=[d.id];
    const fire={cmd:'ORDER_UNITS',unitIds:[a.id],faction:'orelia',orderType:'FIRE',x:b.x,z:b.z,buildingId:b.id};
    for (const [dx,dz] of [[0,35],[0,-35],[35,0],[-35,0]]) {
      const x=b.x+dx,z=b.z+dz,yaw=Math.atan2(-dx,-dz);
      Object.assign(a,{x,z,y:getElevationAt(x,z),hullYaw:yaw,turretYaw:yaw,holdFire:true});
      if (!fireSolution(s,a,fire).reason) break;
    }
    return {s,b,d,a,fire};
  }

  for (const site of [...sites,...initial.fieldPosts]) {
    const {s,b,d}=fixture(site.id);
    if (!b.passable) b.hp=.2*b.maxHp;
    d.suppression=100;
    d.moraleState='Panicked';
    stepGameState(s);
    assert.equal(d.garrisonBuildingId,null,site.id);
    assert.deepEqual(b.garrisonIds,[]);
    assert.equal(d.order,'FALLBACK');
    assert.ok(d.waypoints.length);
    if (b.passable) assert.ok(Math.hypot(d.x-b.x,d.z-b.z)<1,'walk out of the open post');
  }

  for (const version of [archived,6,rules.battlefieldVersion]) {
    const {s,b,a,fire}=fixture(house.id,'ifv',version);
    const ammo=a.ammo;
    for(let i=0;i<100;i++) stepGameState(s,i?[]:[fire]);
    assert.ok(a.ammo<ammo);
    assert.equal(b.hp<house.hp,version>=6);
    const f=fixture(house.id,'breach',version);
    const charges=f.a.breachCharges;
    assert.equal(fireSolution(f.s,f.a,f.fire).breachShot,version>=6);
    for(let i=0;i<95;i++) stepGameState(f.s,i?[]:[f.fire]);
    assert.equal(f.a.breachCharges,charges-(version>=6?1:0));
    assert.equal(f.b.hp,house.hp-(version>=6?120:0));
    const jet=fixture(house.id,'tank',version);
    for(const faction of ['orelia','severia']) {
      jet.s.pendingStrikes.push({strikeKind:'he',faction,flight:'jet',x:jet.b.x,z:jet.b.z,
        radius:15,scatter:0,caliberMm:faction==='orelia'?82:120,shellsLeft:1,nextShellTick:1,impactTick:1});
      stepGameState(jet.s);
      if (faction==='orelia') assert.equal(jet.b.hp,house.hp-(version>=6?130:48));
    }
    assert.equal(jet.b.hp,version>=6?0:house.hp-148);
    assert.equal(jet.b.state==='rubbled',version>=6);
  }

  const {s,b,a,fire}=fixture(house.id,'tank');
  const labels=[];
  drawFireLanes(new Proxy({},{get:()=>()=>{}}),s,[a],[],fire,
    (x,z)=>({x,y:z,visible:true}),(_,label)=>labels.push(label),a.faction);
  assert.match(labels.at(-1),/STRUCTURE 100%.*2 DIRECT HITS/);
  for(let i=0;i<380 && b.hp;i++) stepGameState(s,i?[]:[fire]);
  assert.equal(b.state,'rubbled');
  assert.deepEqual(b.garrisonIds,[]);
}
