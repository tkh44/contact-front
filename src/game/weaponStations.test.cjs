'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash,SIM_TICK_RATE:hz}=require('./simCore.js');
const {getElevationAt}=require('./mapData.js');
const {ROOF_LOAD,fireIfvRound,updateRoofStation}=require('./weaponStations.js');

function lane(type,enemies,side='orelia',battlefieldVersion=1) {
  const south=side==='orelia';
  const state=createGameState({seed:2026,battlefieldVersion,autoStartBattle:true,
    oreliaLoadout:(south?[type]:enemies).map(x=>'otf_'+x),
    severiaLoadout:(south?enemies:[type]).map(x=>'sga_'+x)});
  state.props=[];
  const gun=state.units.find(x=>x.faction===side),foes=state.units.filter(x=>x.faction!==side);
  for(const unit of state.units) {
    const own=unit===gun,angle=unit.faction==='orelia'?Math.PI:0;
    const z=own?(south?190:115):(south?115:190),x=foes.indexOf(unit)>0?25:0;
    Object.assign(unit,{x,z,y:getElevationAt(x,z),holdFire:!own,hullYaw:angle,targetFacingYaw:angle,turretYaw:angle});
  }
  function run(ticks) {
    const events=[];
    for(let i=0;i<ticks&&!state.done;i++) {
      stepGameState(state);
      for(const e of state.events) events.push({...e,t:state.tick});
    }
    return events;
  }
  return {state,gun,foes,run};
}
for (const side of ['orelia','severia']) {
  test(side+' tank engages armor and a separate infantry contact with independent stations',()=>{
    const {gun,state,foes,run}=lane('tank',['tank','rifle'],side);
    const events=run(10*hz);
    const roof=events.filter(e=>e.type==='TRACER' && e.roof);
    assert.ok(roof.length>=6);
    assert.equal(gun.roofAmmo,ROOF_LOAD-roof.length);
    assert.equal(gun.roofTargetId,foes[1].id);
    assert.ok(roof.every(e=>e.caliberMm===12.7 && Math.abs(e.toX-25)<4));
    assert.ok(foes[1].hp<foes[1].maxHp);
    const main=events.filter(e=>e.type==='TRACER' && e.weaponKind==='cannon_125mm');
    assert.equal(main.length,2);
    assert.equal(state.factions[side].stats.shotsFired,roof.length*3+main.length);
    assert.equal(events.filter(e=>e.kind==='tank_ap').length,2);
    assert.ok(Math.abs(gun.roofYaw-gun.turretYaw)>.1);
  });
  test(side+' tracked IFV fires real rounds and selects missiles for heavy armor',()=>{
    const {gun,state,foes,run}=lane('ifv',['rifle'],side);
    const rounds=run(4*hz).filter(e=>e.type==='TRACER');
    assert.ok(rounds.length>=9 && rounds.every(e=>e.caliberMm===30));
    assert.equal(rounds[1].t-rounds[0].t,4);
    assert.equal(rounds[2].t-rounds[1].t,4);
    assert.ok(rounds[3].t-rounds[2].t>=18);
    assert.equal(gun.maxAmmo-gun.ammo,rounds.length);
    assert.equal(state.factions[side].stats.shotsFired,rounds.length);
    assert.ok(foes[0].hp<foes[0].maxHp && foes[0].suppression>20);
    const scout=lane('ifv',['recon'],side);
    scout.run(4*hz);
    assert.equal(scout.gun.atgmAmmo,2);
    assert.ok(scout.foes[0].hp<scout.foes[0].maxHp);
    const heavy=lane('ifv',['tank'],side);
    assert.ok(heavy.run(2*hz).some(e=>e.type==='ATGM_LAUNCH'));
  });
}
test('roof mount cannot bypass crew suppression, line of sight, spotting or safe arcs',()=>{
  const {gun,state,foes}=lane('tank',['rifle']);
  const target=foes[0];
  const step=(changes={},contact={},clear=true)=>{
    const u={...gun,...changes};
    updateRoofStation({...state,units:[{...target,spottedByOrelia:true,...contact}]},u,hz,()=>clear);
    return u.roofTargetId;
  };
  assert.equal(step(),target.id);
  for(const changes of [{holdFire:true},{order:'SNEAK'},{suppression:72},{stunnedTicks:2},{roofAmmo:0},{moraleState:'Routed'}])
    assert.equal(step(changes),null);
  for(const contact of [{spottedByOrelia:false},{alive:false},{isVehicle:true},{z:186},{z:0},{carrierId:'other'}])
    assert.equal(step({},contact),null);
  assert.equal(step({},{},false),null);
});
test('roof accepts supply crates, affects hash, and stays absent in old battles',()=>{
  const {state,gun,run}=lane('tank',['tank']);
  const hash=computeStateHash(state);
  gun.roofAmmo=0;
  assert.notEqual(hash,computeStateHash(state));
  gun.holdFire=true;
  state.props=[{kind:'crates',x:gun.x,z:gun.z,ammoRemaining:8}];
  const events=run(3*hz);
  assert.ok(events.some(e=>e.type==='AMMO_SCAVENGED' && e.roof===8));
  assert.equal(gun.roofAmmo,8);
  assert.equal(state.props[0].ammoRemaining,0);
  assert.equal(lane('tank',['rifle'],'orelia',0).gun.roofAmmo,undefined);
});
test('IFV burst cannot overrun the belt or transfer remaining rounds to a new contact',()=>{
  const gun={ammo:4};
  fireIfvRound(gun,{id:'A'},1,hz);
  assert.equal(gun.burstRemaining,2);
  fireIfvRound(gun,{id:'B'},1,hz);
  assert.equal(gun.burstRemaining,2);
  gun.ammo=1;
  fireIfvRound(gun,{id:'B'},1,hz);
  assert.equal(gun.ammo,0);
  assert.equal(gun.burstTarget,null);
  assert.equal(gun.burstRemaining,0);
  assert.equal(gun.weaponCooldown,.6);
});
