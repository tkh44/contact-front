const assert=require("node:assert/strict");
const test=require("node:test");
process.env.CONTACT_FRONT_MAP="siversk";
require('./runSimCli.js');
const {createGameState,computeStateHash}=require('./simCore.js');
const {computeAiCommands}=require('./aiCommander.js');
function sample(fuel,spot){
 const s=createGameState({seed:2028,autoStartBattle:true});
 s.campaign={chapter:2,fuel};
 const t=s.vls.find(v=>v.id==='vl6');
 t.owner='severia'; s.tick=13+35*55; s.timeSec=s.tick/30;
 const scout=s.units.find(u=>u.typeId==='sga_scout');
 Object.assign(scout,{x:t.x,z:t.z-5,speed:0,waypoints:[]});
 const foe=s.units.find(u=>u.typeId==='otf_rifle');
 Object.assign(foe,{x:t.x,z:t.z+48,spottedBySeveria:spot});
 return s;
}
const plan=s=>computeAiCommands(s,'severia');
test('Siversk keeps a scout at the trestle when the column needs the foot crossing',()=>{
  const scoutOrder=s=>plan(s).find(c=>c.unitIds?.includes(s.units.find(u=>u.typeId==='sga_scout').id));
  assert.equal(scoutOrder(sample(1,false)),undefined);
  const bridge=sample(2,false);
  const plain=sample(2,false);
  delete plain.campaign;
  assert.ok(scoutOrder(bridge));
  assert.deepEqual(scoutOrder(bridge),scoutOrder(plain));
});
test('a visible push earns help at the required crossing, hidden units reveal nothing',()=>{
  const s=sample(1,false), start=computeStateHash(s);
  const before=plan(s);
  assert.equal(computeStateHash(s),start);
  const enemy=s.units.find(u=>u.typeId==='otf_rifle');
  enemy.x=310;
  assert.deepEqual(plan(s),before);
  const contact=sample(1,true);
  const response=plan(contact).find(c=>c.aiTag==='regroup_counterattack');
  assert.equal(response.objectiveId,'vl6');
  assert.equal(response.unitIds.length,2);
  assert.ok(!before.some(c=>c.aiTag==='regroup_counterattack' && c.objectiveId==='vl6'));
});
