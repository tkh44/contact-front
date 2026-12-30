'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path'),{readFileSync}=require('node:fs');
const {cuts,playWheel,seekWheel,sceneOf}=Function(readFileSync(resolve(__dirname,'watch.js'),'utf8')+';return {cuts,playWheel,seekWheel,sceneOf}')();
const load=require(resolve(process.argv[2],'sim.cjs'));
const snapshot=g=>JSON.stringify([g.s.tick,g.orders,g.queued,g.history,g.phase,g.result,g.goal,g.s.stats,g.s.craters,g.s.smokes,
  g.s.pendingStrikes,g.s.factions.orelia.offmap,g.s.buildings.map(u=>u.hp),g.s.units.map(u=>[
    u.id,u.alive,u.hp,u.ammo,u.aliveCount,u.suppression,u.moraleState,u.x,u.z,u.targetFacingYaw,u.order,u.waypoints,
    u.soldiers.map(t=>[t.alive,t.hp,t.worldX,t.worldZ])]),g.veyra,g.circuit,g.followAt]);
async function check(n){
  const {battle}=load('estate'),g=battle(2026,n),{marks,end,alarm}=cuts[n];
  const frames=new Set([...marks,alarm,Math.floor(end*.43),end]);
  const recorded=new Map();
  while(true){
    const t=g.s.tick;
    if(frames.has(t))recorded.set(t,snapshot(g));
    if(g.result)break;
    assert(playWheel(g,n));assert(g.s.tick<=end);
  }
  assert.equal(g.result,'Victory');assert.equal(g.s.tick,end);
  assert.equal(g.veyra.disabled,2);
  if(n===18)assert.deepEqual(g.circuit[1].times.map(t=>Math.floor(t/30)),[87,195,300,419]);
  if(n===24)assert.deepEqual(g.circuit[1].times.map(t=>Math.floor(t/30)),[87,195,411,518]);
  assert.equal(g.alarm,alarm);
  assert.deepEqual(marks,[0,Math.min(g.gardens,g.regrouped),n===24?g.alarm:g.gardens,g.recall]);
  assert.equal(recorded.size,frames.size);
  assert(!playWheel(g,n));
  let aborted=false;
  assert.equal(await seekWheel(battle,n,end,()=>{aborted=true;return false}),null);
  assert(aborted);assert(snapshot(g)===recorded.get(end));
  for(const t of [...frames].reverse()){
    const restored=await seekWheel(battle,n,t,()=>true);
    assert(snapshot(restored)===recorded.get(t),'Incorrect restored frame '+t);
    if(marks.includes(t))assert.equal(sceneOf(n,t),marks.indexOf(t));
    if(t===marks[3]){
      assert(!restored.backAt);
      if(n===18){
        assert(restored.countermarch(true,true));assert.equal(restored.backAt,t);
      }else{
        assert(restored.longTurn());assert(!restored.longTurn());assert(restored.undo());
        assert.equal(restored.followAt,undefined);assert(restored.longTurn());
        while(restored.s.tick<restored.followAt)restored.step();
        assert(restored.countermarch(false));assert.equal(restored.backAt,t+2400);
      }
      while(!restored.result&&restored.s.tick<=end)restored.step();
      assert(snapshot(restored)===recorded.get(end),'Default handoff changed the final result');
      const earlier=await restored.retry('recall');
      assert(snapshot(earlier)===recorded.get(t));
      assert(earlier.countermarch(n!==18));
      assert.notDeepEqual(earlier.orders,restored.orders);
      console.log(n,'reopened switchboard and changed the order at tick',t);
    }
  }
  console.log(n,frames.size,'identical states, cancellation and victory verified',end);
}
(async()=>{
 for(const n of [18,24])await check(n);
 for(const t of [-1,null,1.5,13368])await assert.rejects(seekWheel(null,18,t));
})().catch(e=>{console.error(e.message.slice(0,230),e.stack.split('\n').filter(t=>t.includes('watch-check')));process.exitCode=1});
