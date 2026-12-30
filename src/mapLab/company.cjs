'use strict';
const assert=require('node:assert/strict');
const load=require('node:path').resolve(process.argv[2],'sim.cjs');
const field=require(load);
for(const id of ['plain','veyra']){
  const m=field(id);
  assert.throws(()=>m.create(2026,23),/Unknown force/);
  for(const size of m.sizes){
    const g=m.battle(2026,size),{s,wings}=g;
    assert.equal(g.blue().length,size);
    assert.equal(s.units.length,size*2);
    assert.equal(new Set(wings.flatMap(w=>w.ids)).size,size*2);
    assert(wings.every((w,i)=>w.ids.length===g.inPlay(i).length));
    assert(s.units.every(u=>m.getSpeedMultiplierAt(u.x,u.z,u)>0));
    assert(!g.command(wings[0].ids,999,999));
    assert(!g.command(wings.at(-1).ids,12,12));
    if(id==='plain')continue;
    assert(!g.command(wings[1].ids,0,0));
    const issue=(i,v,append=false)=>assert(g.command(wings[i].ids,g.sites[v].x,g.sites[v].z,'MOVE',append));
    g.step();g.step();
    const opponent=g.queued.find(q=>q.faction!=='orelia');
    assert(opponent);
    issue(1,'B');issue(1,'C',true);issue(1,'D',true);
    const path=m.projectRoutes(s,g.queued);
    for(const u of g.inPlay(1)){
      const turns=path.get(u.id).filter(q=>q.facingYaw!==null);
      assert.equal(turns.length,3);
      turns.forEach((p,i)=>{
        const v=g.sites['BCD'[i]];
        assert(Math.hypot(p.x-v.x,p.z-v.z)<v.radius);
      });
    }
    assert(g.undo()&&g.undo()&&g.undo()&&!g.undo());
    assert.deepEqual(g.queued,[opponent]);
    assert(g.command(wings[1].ids,-145,-95,'SMOKE'));
    assert(!g.command(wings[1].ids,-145,-65,'SMOKE'));
    assert(g.undo());
    issue(0,'B');issue(1,'B');
    // Isolate mobility. Run simCore directly, suppressing fire and scenario AI.
    const west=[...g.inPlay(0),...g.inPlay(1)];
    assert.equal(west.length,9);
    for(const u of s.units)u.holdFire=true;
    g.queued.shift();
    let tick=0;
    while(tick<4200&&west.some(u=>u.z<=0)){
      m.stepGameState(s,g.queued.splice(0));tick++;
    }
    assert(!g.undo());
    assert.equal(s.stats.oreliaCasualties,0);
    assert(west.every(u=>u.alive&&u.z>0));
    console.log(size+' vs '+size+' · legal deployment, route preview, undo, smoke. West arcade clear at '+(tick/30).toFixed(1)+'s.');
  }
}
for(const id of ['orchard','yard'])assert.throws(()=>field(id).battle(2026,24),/Unknown force/);
