'use strict';
// Run after node build.mjs "$OUT". Use the real simulation with controlled
// casualties and positions to isolate precisely the last playable formation.
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const seed=2026;
function advance(g,ticks){
  for(let i=0;i<ticks&&!g.result;i++)g.step();
}
function put(a,g,u,k){
  const {x,z}=g.sites[k];
  a.place(g.s,u,x,z);
}
for(const [field,posts] of [['plain','WE'],['gate','AC'],['veyra','ABD'],['estate','ABD']]){
  const a=load(field);
  const sizes=field==='gate'?[0]:[0,14,18,24];
  for(const size of sizes){
    const start=()=>{
      const g=a.battle(seed,size);
      if(size)assert.equal(g.blue().length,size);
      for(const t of g.column||[])t.u.alive=false;
      // No hostiles can clear a post or end the battle by attrition.
      g.s.units=g.blue().filter(u=>!u.isVehicle&&u.variant!=='engineer').slice(0,posts.length);
      for(const [i,u] of g.s.units.entries())put(a,g,u,posts[i]);
      return g;
    };
    const short=start();
    short.s.units.pop();
    short.step();
    assert.equal(short.result,'Withdrawal',field+' short at '+size);
    const exact=start();
    advance(exact,1400);
    assert.equal(exact.result,'Victory',field+' minimum at '+size);
    const rally=start(),guard=rally.s.units.at(-1);
    Object.assign(guard,{morale:8,moraleState:'Routed'});
    rally.step();assert.equal(rally.result,'',field+' may rally');
    Object.assign(guard,{morale:80,moraleState:'Stable'});
    put(a,rally,guard,posts.at(-1));
    advance(rally,1400);assert.equal(rally.result,'Victory');
  }
  console.log(field,'short, exact and recoverable garrisons passed',sizes);
}
{
  const a=load('estate'),g=a.battle(seed,24);
  g.s.units=g.blue().concat(g.column.map(t=>t.u));
  for(const u of g.s.units)u.holdFire=true;
  const tug=g.column[0];
  g.alarm=1;g.step();
  tug.u.suppression=95;g.step();
  assert.equal(tug.u.moraleState,'Panicked');
  for(const [i,k] of [...'ABD'].entries())put(a,g,g.blue()[i],k);
  advance(g,450);
  assert(g.waitingOnRamp);
  advance(g,5400);
  assert.equal(g.result,'Victory');
  assert.equal(tug.sent,1);
  assert.equal(tug.state,'Clear');
  assert.equal(g.veyra.disabled,2);
  console.log('Interrupted tractor returned to the ramp by',g.s.tick);
}
{
  const a=load('plain');
  for(const longPlain of [false,true]){
    const g=a.battle(seed,18,{longPlain});
    const tank=g.blue().find(u=>u.isVehicle),mechanic=g.blue().find(u=>u.variant==='engineer');
    g.s.units=[tank,mechanic,...(longPlain?g.attached:[])];
    // The two outgoing cyclists cannot hold the posts at the finish.
    Object.assign(tank,{immobilized:true,crewOut:true});
    g.step();assert(!g.result,'Engineers can restore the hull');
    mechanic.alive=false;g.step();
    assert.equal(g.result,'Withdrawal');
  }
  const g=a.battle(),[tank,second]=g.blue().filter(u=>u.isVehicle);
  g.s.units=[tank,second];
  put(a,g,tank,'W');put(a,g,second,'E');tank.immobilized=true;
  g.step();assert.equal(g.result,'Victory','A fixed guard already on site still counts');
}
{
  const a=load('right'),g=a.battle();
  assert(g.confirm(['Pine','Saw'],['Pine','Saw']));
  g.queued.length=0;
  g.s.units=g.blue().filter(u=>['Bison','Heath'].includes(u.call));
  const [tank,foot]=g.s.units;
  tank.immobilized=true;
  put(a,g,tank,'L');put(a,g,foot,'A');
  advance(g,600);assert(!g.manual);
  put(a,g,foot,'T');g.step();assert(g.action(),'Last mobile team can signal both posts');
  assert.equal(g.phase,2);
}
{
  const a=load('last'),g=a.battle();
  const tank=g.blue().find(u=>u.isVehicle),foot=g.blue()[0];
  assert(tank);
  g.s.units=[tank,foot];g.phase=1;
  tank.immobilized=true;
  put(a,g,tank,'A');put(a,g,foot,'W');g.step();assert(!g.manual);
  put(a,g,foot,'J');g.step();assert(g.action(),'Last mobile guard can signal both roads');
}
{
  const a=load('right'),g=a.battle();
  g.confirm(['Pine','Saw'],['Pine','Saw']);g.queued.length=0;
  g.phase=5;g.clearAt=1;g.s.units=g.blue();
  const [tank,foot,ready]=g.s.units;
  tank.immobilized=true;
  Object.assign(foot,{morale:20,moraleState:'Panicked'});
  assert(g.comeHome());
  const n=g.queued.length;
  assert(!g.command([tank.id],12,6));
  assert(!g.command([foot.id],12,6));
  assert(!g.command([ready.id],NaN,6,'SMOKE'));
  assert(!g.command([ready.id],12,6,'BOMB'));
  assert.equal(g.queued.length,n);assert.equal(g.orders.length,0);
  assert(g.command([tank.id,foot.id,ready.id],12,6));
  assert.deepEqual(g.queued.at(-1).unitIds,[ready.id]);
  assert.deepEqual(g.orders.at(-1)[1],[ready.id]);
  assert(g.undo());assert.equal(g.queued.length,n);
  g.step();Object.assign(foot,{morale:80,moraleState:'Stable'});
  advance(g,89);
  assert(g.queued.some(q=>q.unitIds?.includes(foot.id)&&q.x===g.sites.X.x),'Rejected order preserves automatic recall');
}
console.log('Fixed guards, recoverable hulls, couriers, solo signals, blocked orders and recall passed');
{
  const a=load('light');
  for(const state of ['stranded','posted','regrouping']){
    const g=a.battle(seed,0,{through:true}),one=g.blue()[0];
    put(a,g,one,'W');g.step();
    g.inPlay(6)[0].ammo=0;g.step();
    g.inPlay(7)[0].abandoned=true;g.step();assert(g.action());
    const tank=g.inPlay(3)[0];
    g.s.units=[one,tank];g.queued.length=0;g.phase=4;
    put(a,g,one,'J');put(a,g,tank,state==='stranded'?'W':'P');
    if(state==='regrouping')Object.assign(tank,{morale:10,moraleState:'Routed'});
    else tank.immobilized=true;
    g.step();
    if(state==='stranded'){assert.equal(g.result,'Withdrawal');continue}
    assert(!g.result);
    if(state==='regrouping'){
      Object.assign(tank,{morale:80,moraleState:'Stable'});
      tank.waypoints=[];put(a,g,tank,'P');
    }
    advance(g,600);assert.equal(g.result,'Victory');assert.equal(g.guard,'Bison');
  }
  console.log('Two Roads stranded, posted and rallying Bison passed');
}
