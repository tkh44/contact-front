'use strict';
const assert=require('node:assert/strict');
const a=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('siversk');
const allocations=['armor','lamp','foot'];
const start=(allocation,seed=2026)=>a.battle(seed,0,{allocation});
const own=v=>Object.assign(v,{owner:'orelia',capture:100});
const flag=(g,name)=>g.s.vls.find(v=>v.id===name);
function routes(){
  assert.throws(()=>start('road'));
  assert.throws(()=>a.battle(2026,0,{allocation:'foot',receipts:[{},{}]}));
  assert(a.getSpeedMultiplierAt(-312,0,'infantry')>0);
  assert.equal(a.getSpeedMultiplierAt(-312,0,'tracked'),0);
  for(const x of [0,276])assert(a.getSpeedMultiplierAt(x,0,'tracked')>0);
  for(const x of [-430,-170,130,420])assert.equal(a.getSpeedMultiplierAt(x,a.getRiverZCenter(x),'infantry'),0);
  for(const mode of allocations){
    const g=start(mode),s=g.s;
    assert.equal(g.blue().length,mode==='foot'?11:12);
    assert.equal(g.blue().filter(u=>u.typeId==='otf_ifv').length,mode==='armor'?2:1);
    assert.equal(g.blue().filter(u=>u.typeId==='otf_scout').length,mode==='lamp'?2:1);
    assert.equal(g.required,mode==='armor'?'S':'T');
    assert.equal(g.market.length,3);
    for(const u of s.units)assert(a.free(s,u.x,u.z,u,1),u.id);
    let checks=0;
    for(const u of g.blue())for(const v of Object.values(g.sites)){
      if(v.id==='T'&&u.isVehicle)continue;
      assert(g.command([u.id],v.x,v.z));
      const path=a.projectRoutes(s,[g.queued[0]]).get(u.id),p=path?.at(-1);
      assert(p&&Math.hypot(p.x-v.x,p.z-v.z)<10,u.id+' → '+v.name);
      assert(g.undo());checks++;
    }
    assert(!g.plot('other'));assert(g.plot('crossing'));assert(!g.plot('flats'));
    console.log(mode,checks,'routes, loadout and map controls passed');
  }
}
function rules(){
  for(const mode of allocations){
    const g=start(mode),s=g.s,route=mode==='armor'?'vl1':'vl6';
    const held=flag(g,route),f=flag(g,'vl3');
    const u=g.blue()[0];
    s.units=[u];a.place(s,u,f.x,f.z);own(held);own(flag(g,mode==='armor'?'vl2':'vl4'));
    g.step();assert(!g.result);assert.equal(g.first,g.required);
    f.capture=64.99;g.step();assert.equal(g.result,'Victory');assert.equal(s.tick,2);
    assert.equal(g.farm,false);
    const h=start(mode),v=flag(h,route),foe=h.inPlay(3)[0];
    h.s.vls.forEach(own);
    a.place(h.s,foe,v.x,v.z);h.step();assert(!h.result);assert.equal(v.owner,'orelia');
    assert(!h.held(h.required));assert.match(h.goal,/Clear/);
    h.s.units=h.s.units.filter(u=>u.faction==='orelia');h.step();
    assert.equal(h.result,'Victory');assert(h.farm);
    const k=start(mode);
    for(const id of ['vl3','vl2','vl4','vl7',mode==='armor'?'vl6':'vl1'])own(flag(k,id));
    k.s.units=k.blue();k.step();assert(!k.result);
    assert.equal(k.first,'F');assert.match(k.goal,mode==='armor'?/Steel Span/:/Rail Trestle/);
    k.s.units=[];k.step();assert.equal(k.result,'Withdrawal');
    const lost=start(mode);
    for(const u of lost.blue()){u.morale=0;u.moraleState='Routed'}
    lost.step();assert.equal(lost.result,'Withdrawal');
  }
  console.log('One-team win on the capture tick, occupied friendly site, optional farm, wrong objectives, wipe and rout passed');
}
function report(g){
  return structuredClone([g.s.tick,g.history,g.first,g.goal,g.s.vls,g.queued,
    g.s.units.map(u=>[u.id,u.hp,u.ammo,u.x,u.z,u.waypoints,u.moraleState])]);
}
async function play(mode,plan){
  const g=start(mode);assert(g.plot(plan));
  const initial=g.s.units.map(u=>u.id);
  let state=null;
  while(!g.result&&g.s.tick<30*420){
    const coords=g.market.map(u=>[u.x,u.z]);
    g.step();
    for(const [i,u] of g.market.entries())if(u.alive)assert(Math.hypot(u.x-coords[i][0],u.z-coords[i][1])<2.5);
    if(g.call===g.s.tick){
      assert.equal(g.first,plan==='flats'?'F':g.required);
      assert.deepEqual(initial,g.s.units.map(u=>u.id));
      if(g.reserveCount){
        const [bakery,target]=g.queued;
        assert.equal(bakery.x,g.sites.B.x);assert.equal(target.x,g.sites[g.first].x);
        assert(target.queue);assert(bakery.unitIds.every(id=>g.market.some(u=>u.id===id&&u.alive)));
      }
      state=report(g);
      if(g.first==='F'){
        const v=g.sites[g.required];
        assert(g.command(g.inPlay(g.carrier?1:0).map(u=>u.id),v.x,v.z));
        assert(g.undo());
        assert.deepEqual(report(g),state);
        assert(g.command(g.inPlay(g.carrier?1:0).map(u=>u.id),v.x,v.z));
      }
    }
  }
  assert(state);assert.equal(g.result,'Victory');assert(g.held('F')&&g.held(g.required));
  if(plan==='crossing')assert(g.turn>g.call);
  const replay=await g.retry('market');
  assert.deepEqual(report(replay),state);
  const tick=g.s.tick;g.step();assert.equal(g.s.tick,tick);
  console.log(mode,plan,g.first,'first',g.call,'turn',g.turn,'win',tick,'exact retry');
}
routes();rules();
if(process.argv.includes('--all'))(async()=>{
  for(const allocation of allocations)for(const plan of ['crossing','flats'])await play(allocation,plan);
  const g=start('lamp',2029);g.plot('crossing');
  while(!g.result&&g.s.tick<30*280&&(!g.call||g.held('T')))g.step();
  assert(g.call&&g.turn&&!g.held('T')&&!g.result);
  console.log('Reserve reopened a captured crossing at',g.s.tick);
})().catch(err=>{console.error(err);process.exitCode=1});
