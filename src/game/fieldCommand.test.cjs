const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash}=require('./simCore.js');
const {vehicleFile,followingLimit}=require('./fieldCommand.js');
const opts={seed:2026,autoStartBattle:true,oreliaLoadout:['otf_tank','otf_ifv','otf_btr'],
  playerFaction:'orelia',movementVersion:2,battlefieldVersion:1};
test('mixed armor keeps road order, slows behind the lead and clears the junction',()=>{
  const state=createGameState(opts);
  const units=state.units.filter(u=>u.faction==='orelia');
  units.forEach((u,i)=>Object.assign(u,{x:0,z:[216,202,230][i],hullYaw:Math.PI}));
  const file=vehicleFile(state,units,0,85,false);
  assert.deepEqual(units.map(u=>file.get(u.id).z),[96,85,107]);
  const cmd={cmd:'ORDER_UNITS',unitIds:units.map(u=>u.id),orderType:'MOVE',faction:'orelia',x:0,z:85};
  let minGap=Infinity;
  for(let i=0;i<1100;i++) {
    stepGameState(state,i?[]:[cmd]);
    minGap=Math.min(minGap,units[0].z-units[1].z,units[2].z-units[0].z);
  }
  assert.ok(minGap>=7.5,'closest approach '+minGap);
  units.forEach(u=>assert.ok(Math.abs(file.get(u.id).z-u.z)<.4,u.id+' at '+u.z));
});
test('oncoming, parked and adjacent vehicles leave the passing lane open',()=>{
  const s=createGameState(opts);
  const [a,b]=s.units;
  Object.assign(a,{x:0,z:0});
  Object.assign(b,{x:0,z:9,vx:0,vz:2,waypoints:[{x:0,z:80}]});
  const limit=()=>followingLimit({units:[a,b]},a,0,1,12);
  assert.equal(limit(),2);
  b.x=6;assert.equal(limit(),12);
  b.x=0;b.waypoints[0].z=-10;assert.equal(limit(),12);
  b.waypoints=[];assert.equal(limit(),12);
});
test('field rules survive a JSON replay while pre-upgrade tapes stay on their original rules',()=>{
  const s=createGameState(opts),r=createReplayRecorder(opts);
  const orders=[{cmd:'ORDER_UNITS',unitIds:s.units.filter(u=>u.faction==='orelia').map(u=>u.id),orderType:'MOVE',faction:'orelia',x:0,z:88}];
  r.record(1,orders);
  for(let i=0;i<400;i++) stepGameState(s,i===0?orders:[]);
  const tape=JSON.parse(JSON.stringify(r.finalize(s)));
  assert.equal(tape.initialOpts.battlefieldVersion,1);
  assert.equal(computeStateHash(stepReplayPlayback(tape,s.tick)),computeStateHash(s));
  assert.equal(createGameState({...opts,battlefieldVersion:undefined}).battlefieldVersion,undefined);
});
