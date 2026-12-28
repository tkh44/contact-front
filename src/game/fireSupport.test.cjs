const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {mortarSupport}=require('./fireSupport.js');
const {CommandPlan}=require('./commandPlan.js');
const {createGameState,stepGameState,fireSolution,computeStateHash,SIM_TICK_RATE:hz}=require('./simCore.js');

const he='MORTAR_HE',smoke='MORTAR_SMOKE';
function setup(faction='orelia') {
  const roster=tag=>['mortar_light','mortar_medium','rifle','field_gun','mortar_he','mortar_smoke']
    .map(role=>tag+'_'+role);
  const state=createGameState({autoStartBattle:true,oreliaLoadout:roster('otf'),severiaLoadout:roster('sga')});
  const [light,medium,rifle,gun]=state.units.filter(u=>u.faction===faction);
  for(const crew of [light,medium])Object.assign(crew,{x:0,z:200,weaponYaw:Math.PI});
  const ask=(mode=he,point=null,orders=[])=>mortarSupport(state,faction,orders,mode,point);
  return {state,faction,light,medium,rifle,gun,ask};
}

for(const side of ['orelia','severia']) {
  test(side+' support counts only its own two mortars and chooses by actual min/max range',()=>{
    const {state,ask,light,medium}=setup(side);
    assert.deepEqual(ask(),{crew:light,ready:2,total:2,solution:null,reason:null});
    for(const mode of [he,smoke]){
      for(const [d,expected] of [[44.99,null],[45,light],[64.99,light],[320,light],[320.01,medium],[420,medium],[420.01,null]]){
        const aim={x:0,z:200-d};
        const res=ask(mode,aim);
        assert.equal(res.ready,2);
        assert.equal(res.total,2);
        assert.equal(res.crew,expected);
        if(expected){
          assert.equal(res.reason,null);
          assert.deepEqual(res.solution,fireSolution(state,expected,aim,mode===he?'FIRE':'SMOKE_FIRE'));
        }else{
          assert.equal(res.solution,null);
          assert.match(res.reason,d<45?/minimum/i:/beyond/i);
        }
      }
    }
  });
}

test('the preview is pure and fixed even when the pointer was snapped to an enemy vehicle',()=>{
  const {ask,state}=setup();
  const before=structuredClone(state);
  const order=Object.freeze({cmd:'CALL_OFFMAP',faction:'orelia',strikeKind:'he'});
  const aim=Object.freeze({id:'severia_3',x:0,z:87,isVehicle:true,speed:0});
  const orders=Object.freeze([order]);
  const result=ask(he,aim,orders);
  assert.equal(result.solution.target.id,undefined);
  assert.ok(result.solution.target.area);
  assert.deepEqual(result.solution,fireSolution(state,result.crew,{x:0,z:87},'FIRE'));
  assert.deepEqual(state,before);
  assert.deepEqual(ask(he,aim,orders),result);
  assert.equal(ask(he,{x:NaN,z:3}).crew,null);
  assert.equal(ask(he,{x:0,z:Infinity}).ready,2);
});

test('dead, mounted and abandoned tubes never count, and off-map charges do not create a crew',()=>{
  const {state,ask,light,medium}=setup();
  assert.ok(state.factions.orelia.offmap.he>0 && state.factions.orelia.offmap.smoke>0);
  light.alive=false;
  medium.carrierId='truck';
  assert.equal(ask().total,0);
  medium.carrierId=null;
  medium.abandoned=true;
  const none=ask(smoke);
  assert.ok(!none.crew && !none.ready && !none.total && none.reason);
  assert.equal(ask('OFFMAP_HE').crew,null);
});

test('movement, setup, hold, active missions, incapacitation and reload cannot be silently overridden',()=>{
  const {ask,light,medium}=setup();
  medium.abandoned=true;
  for(const mutation of [
    {waypoints:[{x:10,z:45}]},{order:'MOVE'},{speed:.06},{setupTicks:1},{reloadTicks:1},
    {handoffTicks:1},{holdFire:true},{fireOrder:{roundsLeft:1}},{targetUnitId:'severia_1'},
    {autoTargetId:'severia_1'},{stunnedTicks:8},{boardTargetId:'truck'},
    ...['Panicked','Pinned','Routed'].map(moraleState=>({moraleState}))
  ]){
    const original={...light};
    Object.assign(light,mutation);
    for (const mode of [he,smoke]){
      const result=ask(mode,{x:0,z:100});
      assert.deepEqual([result.crew,result.ready,result.total,result.solution],[null,0,1,null],JSON.stringify(mutation));
      assert.ok(result.reason);
    }
    Object.assign(light,original);
  }
  assert.equal(ask().crew,light);
});

test('each outstanding order reserves one tube until undo or drain, independently of ammo type',()=>{
  const {ask,light,medium}=setup();
  const plan=new CommandPlan(),point={x:0,z:100};
  const command=(crew,orderType)=>({cmd:'ORDER_UNITS',unitIds:[crew.id],faction:crew.faction,orderType,...point});
  plan.add(command(light,'FIRE'));
  assert.equal(ask(smoke,point,plan.commands).crew,medium);
  plan.add(command(medium,'SMOKE_FIRE'));
  assert.equal(ask(he,point,plan.commands).ready,0);
  plan.undo();
  assert.equal(ask(he,point,plan.commands).crew,medium);
  plan.add(command(medium,'MOVE'));
  assert.equal(ask(smoke,point,plan.commands).ready,0);
  const unsent=plan.drain();
  assert.equal(ask(he,point,unsent).ready,0);
  assert.equal(ask(he,point,plan.commands).ready,2);
  assert.equal(ask(he,point,[{...command(light,'FIRE'),faction:'severia'}]).ready,2);
});

test('prefer safe dispersion, then full pairs, time to first impact and a stable ID',()=>{
  const {state,light,medium,rifle,ask}=setup();
  const point={x:0,z:100};
  const pick=()=>ask(he,point).crew;
  assert.equal(pick(),light);
  state.units.reverse();
  assert.equal(pick(),light);
  light.z=211;
  assert.equal(pick(),medium);
  light.ammo=1;
  assert.equal(pick(),medium);
  // 18m clips the medium tube's HE dispersion, outside the light tube's.
  Object.assign(rifle,{x:18,z:100});
  assert.equal(pick(),light);
  assert.equal(ask(smoke,point).crew,medium);
  light.moraleState='Cowering';
  assert.equal(pick(),medium,'a stressed light mortar now also puts the rifle team at risk');
  assert.ok(ask(he,point).solution,'danger-close manual fire remains available with a warning');
});

test('smoke and HE use separate inventories, even when the crew has one round left',()=>{
  for(const mode of [he,smoke]){
    const {state,light,medium,ask}=setup();
    for(const u of state.units)if(u!==light) u.holdFire=true;
    light.ammo=mode===he?1:0;
    light.crewSmoke=mode===smoke?1:0;
    medium.ammo=medium.crewSmoke=0;
    const aim={x:0,z:110};
    assert.equal(ask(mode===he?smoke:he,aim).ready,0);
    const {crew}=ask(mode,aim);
    assert.equal(crew,light);
    const cmd={cmd:'ORDER_UNITS',faction:'orelia',unitIds:[crew.id],orderType:mode===he?'FIRE':'SMOKE_FIRE',
      ...aim,targetUnitId:null,queue:false};
    const support=structuredClone(state.factions.orelia.offmap);
    const shots=[];
    stepGameState(state,[cmd]);
    assert.equal(crew.fireOrder.roundsLeft,1);
    assert.equal(ask(mode,aim).ready,0);
    for(let t=0;t<6*hz;t++){
      stepGameState(state);
      shots.push(...state.events.filter(e=>e.type==='CREW_FIRE'));
    }
    assert.equal(shots.length,1);
    assert.equal(shots[0].smoke,mode===smoke);
    assert.equal(crew.ammo+crew.crewSmoke,0);
    assert.deepEqual(state.factions.orelia.offmap,support);
  }
});

test('support cannot target in deployment or after the battle, and previews consume no RNG',()=>{
  const {state,ask}=setup();
  for(const patch of [{phase:'deploy'},{phase:'battle',done:true}]) {
    Object.assign(state,patch);
    const hash=computeStateHash(state);
    assert.equal(ask(he,{x:0,z:106}).crew,null);
    assert.equal(computeStateHash(state),hash);
  }
});

test('the support picker protects an outlying rifleman when the team marker is beyond both envelopes',()=>{
  const {light,medium,rifle,ask}=setup();
  light.ammo=1;
  const aim={x:0,z:100};
  Object.assign(rifle,{x:24,z:100});
  const soldier=rifle.soldiers[0];
  Object.assign(soldier,{worldX:18,worldZ:100});
  assert.equal(ask(he,aim).crew,light);
  soldier.alive=false;
  assert.equal(ask(he,aim).crew,medium);
});
