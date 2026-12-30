const {test}=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const gate=process.argv[2]==='--gate';
process.env.CONTACT_FRONT_MAP=gate?'laurelgate':'siversk';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,isInsideBuilding,SIM_TICK_RATE}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');
const {soloRules}=require('./soloRules.js');
const {structureImpact}=require('./buildingDamage.js');
const {assaultGoal}=require('./assaultSupport.js');
const rules=soloRules(process.env.CONTACT_FRONT_MAP);

function order(a,b,type) {
  return {cmd:'ORDER_UNITS',unitIds:[a.id],faction:a.faction,orderType:type,x:b.x,z:b.z,buildingId:b.id};
}

if (gate) {
  for (const chapter of [3,4]) for (const mode of ['panic','route','collapse','assault','manual']) {
    const s=createGameState({...rules,seed:2030,campaign:{chapter},autoStartBattle:true,
      oreliaLoadout:['otf_rifle','otf_rifle']});
    const pair=s.units.filter(u=>u.typeId==='otf_rifle');
    const foe=s.units.find(u=>u.typeId==='sga_rifle');
    const site=s.buildings.find(b=>b.id==='bunker_south_bridge');
    s.units=[...pair,foe];
    for (const b of s.buildings) b.garrisonIds=[];
    Object.assign(foe,{x:site.x+(mode==='assault'?6:-165),z:site.z,holdFire:true,garrisonBuildingId:null,waypoints:[]});
    for (const u of pair) {
      Object.assign(u,{x:site.x,z:site.z,garrisonBuildingId:site.id,holdFire:true,waypoints:[],
        suppression:mode==='panic'||mode==='collapse'?100:0,morale:mode==='route'?1:80,
        moraleState:mode==='collapse'?'Panicked':'Stable'});
      site.garrisonIds.push(u.id);
    }
    site.hp=mode==='collapse'?160:100;
    if (mode==='collapse') {
      // Two bombs on the same tick, while the team is already panicking.
      for(let i=0;i<2;i++) s.pendingStrikes.push({strikeKind:'he',faction:foe.faction,flight:'jet',
        x:site.x,z:site.z,radius:15,scatter:0,caliberMm:120,shellsLeft:1,nextShellTick:1,impactTick:1});
    }
    if (mode==='assault') Object.assign(foe,{order:'ASSAULT',breach:{buildingId:site.id,progress:1},
      waypoints:[{x:site.x,z:site.z,buildingId:site.id,orderType:'ASSAULT'}]});
    stepGameState(s,mode==='manual'?[{cmd:'ORDER_UNITS',faction:'orelia',unitIds:pair.map(u=>u.id),orderType:'FALLBACK'}]:[]);
    stepGameState(s);
    assert.equal(pair.length,2);
    if (mode==='collapse') assert.equal(site.state,'rubbled');
    for(const u of pair) {
      assert.equal(u.garrisonBuildingId,null,mode);
      assert.equal(u.order,'FALLBACK',mode);
      assert.ok(!isInsideBuilding(site,u.x,u.z));
      assert.ok((u.waypoints.at(-1).x-site.x)*(chapter===4?1:-1)>20,mode);
    }
    assert.ok(Math.hypot(pair[0].x-pair[1].x,pair[0].z-pair[1].z)>3,mode);
  }
} else {
  test('two teams take separate exits and retreat toward home in both Gate missions',()=>{
    execFileSync(process.execPath,[__filename,'--gate'],{stdio:'inherit'});
  });

  function house(version=rules.battlefieldVersion) {
    const s=createGameState({...rules,battlefieldVersion:version,seed:2030,autoStartBattle:true,
      oreliaLoadout:['otf_breach'],severiaLoadout:['sga_rifle']});
    const [a,d]=s.units;
    const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
    for (const [u,z,yaw] of [[a,b.z+52,Math.PI],[d,b.z,0]]) {
      Object.assign(u,{x:b.x,z,y:getElevationAt(b.x,z),holdFire:false,waypoints:[],order:'HOLD',
        hullYaw:yaw,windowYaw:yaw,spottedByOrelia:true,spottedBySeveria:true});
    }
    b.garrisonIds=[d.id];
    d.garrisonBuildingId=b.id;
    return {s,b,a,d};
  }

  test('assault keeps a house occupiable, demolition orders and v6 retain lethal HE',()=>{
    for (const [version,type] of [[6,'ASSAULT'],[7,'ASSAULT'],[7,'FIRE']]) {
      const {s,b,a}=house(version);
      if(type==='FIRE') b.hp=70;
      for(let i=0;i<1300 && b.hp && !a.garrisonBuildingId;i++)
        stepGameState(s,i?[]:[order(a,b,type)]);
      if (version===7 && type==='ASSAULT') {
        assert.equal(a.garrisonBuildingId,b.id);
        assert.equal(b.hp,70);
        assert.equal(a.breachCharges,2);
      } else assert.equal(b.state,'rubbled');
    }
  });

  test('the next queued assault does not reserve a target ahead of time',()=>{
    const {a,b}=house();
    a.order='ASSAULT';
    a.waypoints=[{orderType:'ASSAULT',facingYaw:null},{orderType:'ASSAULT',buildingId:b.id,activate:{}}];
    assert.equal(assaultGoal(a),undefined);
    delete a.waypoints[1].activate;
    assert.equal(assaultGoal(a),b.id);
  });

  test('sustained panic breaks a damaged garrison, recovery resets it and intact cover holds',()=>{
    for(const integrity of [1,.5]) {
      const {s,b,a,d}=house();
      a.holdFire=d.holdFire=true;
      b.hp=b.maxHp*integrity;
      const stress=seconds=>{
        for(let i=0;i<seconds*SIM_TICK_RATE;i++) { d.suppression=100; stepGameState(s); }
      };
      stress(2);
      assert.equal(d.garrisonBuildingId,b.id);
      if(integrity===.5) {
        const copy=structuredClone(s);
        copy.units[1].garrisonPanicTicks--;
        assert.notEqual(computeStateHash(copy),computeStateHash(s));
      }
      d.suppression=0;
      stepGameState(s);
      stress(1);
      assert.equal(d.garrisonBuildingId,b.id);
      stress(2);
      assert.equal(d.garrisonBuildingId,integrity===1?b.id:null);
    }
  });

  test('medium mortar can break reinforced concrete while a distant miss does nothing',()=>{
    const b={kind:'bunker'};
    assert.equal(structureImpact(b,'mortar_he',82,6),56);
    assert.equal(structureImpact(b,'mortar_he',82,7),65);
    assert.ok(structureImpact(b,'mortar_he',82,7,{radius:15,distance:4})>0);
    assert.equal(structureImpact(b,'mortar_he',82,7,{radius:15,distance:6}),0);
  });
}
