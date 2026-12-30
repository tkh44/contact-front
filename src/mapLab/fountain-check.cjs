'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const load=require(resolve(process.argv[2],'sim.cjs'));
function state(g){
  return JSON.stringify([g.s.tick,g.opening,g.alarm,g.regrouped,g.recall,g.circuit,g.orders,g.queued,
    g.s.buildings.map(b=>b.hp),g.history,g.s.stats,g.column.map(a=>[a.state,a.end]),
    g.s.units.map(u=>[u.id,u.x,u.z,u.alive,u.hp,u.ammo,u.moraleState,u.waypoints,u.soldiers.map(a=>a.hp)])]);
}
async function one(n){
  const m=load('estate'),g=m.battle(2026,n),check=new Map();
  assert(!g.plan('test'));assert(g.plan('fountain'));assert(!g.plan('guard'));
  assert.equal(g.orders.length,n===24?11:n===18?9:8);
  const projection=m.projectRoutes(g.s,g.queued);
  for(const tank of g.circuit){
    const path=projection.get(tank.id);
    assert(path.some(a=>a.x>480&&a.z>270));
    assert(path.some(a=>a.x>480&&a.z< -200));
    const end=path.at(-1);
    assert(Math.hypot(end.x-406,end.z+413)<=88);
  }
  const route=new Set(g.circuit.map(t=>t.id)),seen=new Set();
  while(!g.result&&g.s.tick<30*960){
    for(const [key,t] of [['yard',g.regrouped],['bell',g.alarm],['recall',g.recall]]){
      if(g.s.tick===t)check.set(key,state(g));
    }
    if(g.recall===g.s.tick&&g.recall)assert(g.countermarch(n===18));
    g.step();
    for(const u of g.s.units){
      if(!u.alive)continue;
      const limit=Math.max(Math.abs(u.x),Math.abs(u.z));
      assert(limit<624&&limit>200);
      if(route.has(u.id)&&u.x>0&&Math.abs(u.z)<180){
        assert(u.x>475);seen.add(u.id);
      }
    }
  }
  assert.equal(seen.size,g.circuit.length);
  assert(g.pursuit&&g.regrouped&&g.gardens&&g.recall&&g.recall>g.alarm);
  assert.equal(check.size,3);
  if(n){
    assert.equal(g.result,'Victory');assert.equal(g.veyra.disabled,n===18?3:2);
    assert(g.held('A')&&g.held('B')&&g.held('D'));
    for(const [key,copy] of check)assert(state(await g.retry(key))===copy,key+' diverged');
  }
  console.log(n||14,'teams, guards, walls, both tanks along fountain path, recall',g.recall,'end',g.s.tick,g.result||'pending',n?'three checkpoints reproduced':'geometry only');
}
(async()=>{for(const n of process.argv.slice(3))await one(+n)})().catch(e=>{console.error(e.stack.slice(0,480));process.exitCode=1})
