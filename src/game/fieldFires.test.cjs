const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {burnAge,fuelPockets,fireHeat} = require('./fieldFires.js');
const {createGameState,stepGameState,SIM_TICK_RATE} = require('./simCore.js');
const {BattlefieldAtmosphere} = require('./battlefieldAtmosphere.js');
const site={x:8,z:12,kind:'house',y:1,rotY:.62};
async function scene(t) {
  const {Group,Scene}=await import('three');
  const a=new BattlefieldAtmosphere(new Group(),new Group(),new Scene());
  t.after(()=>a.dispose());
  return a;
}

test('a shell records the first collapse tick and subsequent blasts leave it alone',()=>{
  const s=createGameState({seed:2026,autoStartBattle:true});
  const b=s.buildings.find(b=>b.kind==='house');
  b.hp=1;
  function hit(){
    s.pendingStrikes.push({strikeKind:'he',faction:'orelia',caliberMm:120,
      x:b.x,z:b.z,scatter:0,radius:15,shellsLeft:1,nextShellTick:s.tick+1});
    stepGameState(s);
  }
  hit();
  assert.equal(b.state,'rubbled');
  const first=s.tick;
  assert.equal(b.collapsedTick,first);
  hit();
  assert.equal(b.collapsedTick,first);
  assert.equal(burnAge(s.tick,first,SIM_TICK_RATE),1/SIM_TICK_RATE);
});

test('only freshly collapsed flammable sites ignite and fuel stays in the rotated footprint',()=>{
  for(const age of [null,131]) assert.deepEqual(fuelPockets(site,9,19,age),[]);
  for(const extra of [{concrete:true},{kind:'trestle'}])
    assert.deepEqual(fuelPockets({...site,...extra},9,19,0),[]);
  assert.equal(burnAge(0,18,30),null);
  assert.equal(burnAge(180,undefined,30),null);
  const pockets=fuelPockets(site,9,19,0);
  assert.deepEqual(pockets,fuelPockets(site,9,19,25));
  assert.equal(pockets.length,3);
  const c=Math.cos(site.rotY),s=Math.sin(site.rotY);
  for(const p of pockets) {
    const x=p.x-site.x,z=p.z-site.z;
    assert.ok(Math.abs(c*x+s*z)<4.5 && Math.abs(-s*x+c*z)<9.5);
    assert.equal(fireHeat(p,0),0);
    assert.ok(fireHeat(p,8)>.7);
    assert.equal(fireHeat(p,87),0);
  }
});

test('nearby fires share lights, pause in place and cool after replay seeks',async t=>{
  const a=await scene(t);
  for(let i=0;i<12;i++) a.registerRuinedBuilding(i,{...site,x:i*15},14,12,6);
  for(let i=0;i<180;i++) a.update(1/30,site);
  assert.equal(a.getStats().lights,3);
  assert.ok(a.smoke.count<=280 && a.embers.count<=180);
  assert.ok(a.smoke.slots.some(p=>p.heat<0));
  const before=a.getStats();
  a.update(0,{x:450,z:200});
  assert.deepEqual(a.getStats(),before);
  a.update(170,site);
  assert.equal(a.getStats().lights,0);
  assert.equal(a.smoke.count,0);
  a.clear();
  const ruin=a.registerRuinedBuilding('old',site,14,12,170);
  assert.equal(ruin.pockets.length,0);
  a.registerRuinedBuilding('old',site,14,12,0);
  a.update(.1,site);
  assert.equal(a.smoke.count,0);
  const wreck=a.registerWreck('old vehicle',site,{age:180});
  assert.equal(wreck.stage,'haze');
  a.update(.1,site);
  assert.equal(a.getStats().lights,0);
  a.clear();
  a.registerRuinedBuilding('old',site,14,12,5);
  a.update(.2,site);
  assert.ok(a.getStats().lights>0);
});
