const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {createGameState,stepGameState,computeStateHash}=require('./simCore.js');
const {computeAiCommands}=require('./aiCommander.js');

function defense(side,visible=true,cycle=29){
  const state=createGameState({seed:2031,budget:5000,oreliaLoadout:['otf_rifle','otf_rifle','otf_tank'],
    campaign:{chapter:4,fuel:2,roster:['rifle','rifle','tank'].map((role,i)=>({
      name:'Unit '+i,typeId:'otf_'+role,soldiers:role==='tank'?1:10,hp:role==='tank'?100:1000
    }))},autoStartBattle:true});
  state.tick=13+35*cycle;
  state.timeSec=state.tick/30;
  for(const u of state.units.filter(u=>u.faction==='orelia')) Object.assign(u,{x:17,z:6+side*33,spottedBySeveria:visible});
  return state;
}
const orders=s=>computeAiCommands(s,'severia');
const pair=s=>orders(s).filter(cmd=>cmd.unitIds?.includes('severia_8')||cmd.unitIds?.includes('severia_9'));
test('return column takes the opposite berm only after confirmed pressure',()=>{
  for(const side of [-1,1]){
    const s=defense(side),hash=computeStateHash(s),cmds=pair(s);
    assert.equal(hash,computeStateHash(s));
    assert.equal(cmds.length,4);
    const goals=cmds.filter(c=>c.queue);
    assert.equal(goals.length,2);
    assert.ok(goals.every(c=>Math.sign(c.z-6)===-side&&Math.hypot(c.x-12,c.z-6)<38));
    stepGameState(s,cmds);
    for(const u of s.units.filter(u=>['severia_8','severia_9'].includes(u.id))) {
      assert.ok(u.waypoints.length);
      assert.equal(Math.sign(u.waypoints.at(-1).z-6),-side);
    }
  }
});
test('unseen positions, isolated sightings and occupied teams do not commit the reserve',()=>{
  const normal=pair(defense(-1,false));
  assert.equal(normal.length,2);
  assert.deepEqual(normal,pair(defense(1,false)));
  const s=defense(1,false);
  s.units[0].spottedBySeveria=true;
  assert.deepEqual(normal,pair(s));
  assert.deepEqual([],pair(defense(1,true,18)));
  s.units.find(u=>u.id==='severia_8').waypoints.push({x:-22,z:7});
  assert.equal(pair(s).length,1);
});
test('the screen follows observed pressure and does not stack on active smoke',()=>{
  const smoke=s=>orders(s).filter(c=>c.strikeKind==='smoke');
  for(const side of [-1,1]){
    const s=defense(side,true,19);
    const [call]=smoke(s);
    assert.equal(Math.sign(call.z-6),side);
    s.pendingStrikes.push({...call});
    assert.deepEqual(smoke(s),[]);
    s.pendingStrikes=[];
    s.smokes.push({...call,ttl:500});
    assert.deepEqual(smoke(s),[]);
  }
});
test('the two reserve squads can reach either berm before a 90-second hold expires',()=>{
  for(const side of [-1,1]) {
    const s=defense(side,true,19);
    for(const unit of s.units)unit.holdFire=true;
    const plan=pair(s);
    assert.equal(plan.length,4);
    stepGameState(s,plan);
    const arrived=new Set();
    for(let i=0;i<90*30 && arrived.size<2 && !s.done;i++){
      stepGameState(s);
      for(const u of s.units) if(['severia_8','severia_9'].includes(u.id) &&
        Math.sign(u.z-6)===-side && Math.hypot(u.x-12,u.z-6)<38) arrived.add(u.id);
    }
    assert.equal(arrived.size,2);
  }
});
