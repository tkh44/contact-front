'use strict';
const assert=require('node:assert/strict');
const load=require(require('node:path').resolve(process.argv[2],'sim.cjs'));
const a=load('last');
const g=a.battle();
const {s}=g;
function road(i,j){
  const length=Math.hypot(i[0]-j[0],i[1]-j[1]);
  const dx=(j[0]-i[0])/length,dz=(j[1]-i[1])/length;
  for(let d=0;d<=length;d+=.25){
    for(let p=-3;p<=3;p+=.5){
      const x=i[0]+d*dx+p*dz,z=i[1]+d*dz-p*dx;
      assert(a.free(s,x,z,'wheeled',1),'Blocked lane at '+[x,z]);
    }
  }
  return length;
}
for(const k of ['J','R']){
  const path=[[369,0],...a.lines.approach,...a.lines[k].slice(1)];
  const length=path.slice(1).reduce((n,q,i)=>n+road(path[i],q),0);
  console.log(k,length-46,'m from mail stop, checked 6 m width plus queue');
}
const blocked=[];
for(let x=0;x<=118;x+=.25){
  assert(a.free(s,x,62,'infantry',0));
  if(!a.getSpeedMultiplierAt(x,62,'wheeled'))blocked.push(x);
}
assert(blocked.length>164);console.log('Wheels stop along z=62 from',blocked[0],'to',blocked.at(-1));
for(const early of [0,1,2]){
  const f=a.battle(2026,0,{early});
  assert.equal(f.blue().length,3+early);
  assert.equal(f.inbound.length,21-early);
  assert.deepEqual(f.wings.slice(0,3).map(w=>w.ids.length),[8,8,8]);
  assert.equal(f.lead,'Bison');
  const reversed=a.battle(2026,0,{early,departure:f.departure.slice().reverse()});
  assert.equal(reversed.lead,'Heath');
  assert.equal(reversed.inPlay(0).at(-1).call,'Heath');
  const missing=a.battle(2026,0,{early,absent:['Pine','Bison','Finch']});
  assert.equal(missing.lead,'Reed');
  assert.equal(missing.manifest.length,21);
  assert(!missing.inbound.some(u=>['Pine','Bison','Finch'].includes(u.call)));
}
assert.throws(()=>a.battle(2026,0,{early:3}),/Invalid departure/);
assert.throws(()=>a.battle(2026,0,{departure:['Bison','Bison']}),/Invalid trunk/);
assert(!g.route('P'));assert(!g.setRally(4,'J'));assert(!g.action());
console.log('Early walkers 0/1/2, reverse departure, three gaps, invalid orders passed');
function signature(g){
  const {s}=g;
  return JSON.stringify([s.tick,g.phase,g.lane,g.history,g.links,g.arrivals,g.chosen,g.pass,
    g.rally,g.cars,g.orders,g.queued,g.early,s.stats,s.units.map(u=>[u.id,u.x,u.z,u.alive,u.hp,u.ammo,u.morale,u.waypoints])]);
}
async function retry(){
  assert(g.plan('J'));
  assert(g.command(g.inPlay(0).map(u=>u.id),0,62));
  assert(g.undo());
  assert(g.setRally(2,'J'));
  const found={};
  while(!g.result&&s.tick<650*30){
    if(s.tick===90){assert(g.route('R'));assert(g.route('J'))}
    if(g.manual)assert(g.action());
    if(g.canRescue)g.rescue();
    if(g.ada&&!g.called)assert(g.comeHome());
    g.step();
    if(g.linkup===s.tick)found.link=signature(g);
    if(g.busAt===s.tick)found.bus=signature(g);
    const cars=g.cars.filter(c=>c.stage!=='in');
    for(const [i,c] of cars.entries()){
      for(const b of cars.slice(0,i))assert(Math.hypot(c.x-b.x,c.z-b.z)>22.999);
      assert(a.free(s,c.x,c.z,'wheeled',1));
    }
  }
  assert.equal(g.result,'Victory');
  assert.equal(g.pass.length,3);
  assert.equal(g.inbound.length,0);
  assert.equal(new Set(g.arrivals.map(v=>v[1])).size,24);
  assert.equal(g.inside.length+g.manifest.filter(u=>!u.alive).length,g.manifest.length);
  const trunk=g.arrivals.filter(([,n])=>g.departure.includes(n)).map(([,n])=>n);
  assert.deepEqual(trunk,g.departure.slice().reverse());
  const initial=signature(g);
  for(const key of ['bus','link']){
    const restored=await g.retry(key);
    assert.equal(signature(restored)===found[key],true,'Replay mismatch at '+key);
    restored.route('R');
    assert.equal(signature(g)===initial,true);
    console.log(key,'retry at',Math.round(restored.s.timeSec),'s, same orders, traffic, units and results');
  }
  console.log(g.message);
}
if(process.argv.includes('--all'))retry().catch(e=>{console.error(e.message.slice(0,250));process.exitCode=1});

// Fixture checks isolate receiving-yard, departure and straggler rules.
// End-to-end runs above rely on regular battlefield positions and orders.
function isolated(){
  const q=a.battle();
  const ours=q.blue(),red=q.s.units.find(u=>u.faction!=='orelia');
  q.s.units=[...ours,red];q.s.tick=9;
  for(const u of q.s.units)u.holdFire=true;
  const put=(u,k)=>{
    u.waypoints=[];u.order='IDLE';
    a.place(q.s,u,q.sites[k].x,q.sites[k].z);
  };
  put(red,'F');ours.forEach(u=>put(u,'A'));
  return {q,ours,red,put};
}
{
  const {q,ours,red,put}=isolated();
  put(red,'P');q.cut=748;q.step();
  assert.equal(q.cut,749);assert(!q.result);
  put(ours[0],'P');q.step();assert.equal(q.cut,0);
  put(ours[0],'A');q.cut=749;q.step();assert.equal(q.result,'Withdrawal');
}
{
  const {q,ours,red,put}=isolated();
  q.s.units=[ours[0],red];q.phase=1;
  put(ours[0],'J');q.step();assert(!q.manual);
  put(ours[0],'W');q.step();assert(q.manual);
  put(red,'J');q.step();assert(!q.manual);
  put(red,'F');q.step();assert(!q.manual);
  put(ours[0],'R');q.route('R');assert(q.manual);
  assert(q.action());assert(!q.action());
}
{
  const {q,ours,put}=isolated();
  q.phase=4;q.ada=q.s.tick;
  for(const u of ours.slice(1))put(u,'P');
  ours[0].morale=23;ours[0].moraleState='Panicked';q.step();
  assert(!q.result);assert.equal(q.farthest.call,ours[0].call);
  ours[0].morale=5;ours[0].moraleState='Routed';q.step();
  assert.equal(q.result,'Withdrawal');
}
{
  const {q,ours,red,put}=isolated();
  q.phase=1;
  put(ours[0],'W');put(ours[1],'J');put(ours[2],'R');
  q.s.units=q.s.units.filter(u=>u!==red);
  assert(q.action());
  put(ours[1],'A');
  for(let i=0;i<900;i++)q.step();
  assert.equal(q.cars[0].stage,'shelter');
  assert.equal(q.cars[0].x,118);assert.equal(q.cars[0].z,0);
  q.route('R');q.step();
  assert.equal(q.cars[0].lane,'R');
  q.route('J');put(ours[1],'J');
  for(let i=0;i<3500&&q.pass.length<2;i++){
    q.step();
    if(q.pass.length===1)assert(!q.busAt);
  }
  assert.equal(q.cars[0].lane,'R');assert.equal(q.cars[1].lane,'J');
  assert.equal(q.pass.length,2);
  assert.deepEqual(q.pass.map(row=>row[1]),['Ward 7','Ward 4']);
  for(let i=0;i<479;i++)q.step();
  assert(!q.busAt);
  q.step();
  assert.equal(q.busAt,q.pass[1][0]+480);
}
console.log('Road closure reset, lone guard, broken contact and changing lanes at shelter passed');

// Sweep the second departure around the point at which two drivers from
// opposite ends of the street reach the red gate at the same instant.
if(process.argv.includes('--all')){
  let n=0,overtook=0;
  for(const k of ['J','R'])for(const delay of [0,1,120,600,900,...Array.from({length:81},(_,i)=>1010+3*i),1550,1700]){
    const test=a.convoy(()=>{});
    const arrivals=[];
    test.roll(2);
    const [one,two]=test.cars;
    let t=0,turn=0;
    while(t++<5400&&arrivals.length<2){
      if(one.lane&&!turn)turn=t;
      test.tick(turn?(k==='J'?'R':'J'):k,!turn||t-turn>=delay,c=>arrivals.push(c.name));
      if(one.stage!=='in'&&two.stage!=='in')assert(Math.hypot(one.x-two.x,one.z-two.z)>22.999);
    }
    assert.equal(arrivals.length,2);
    if(arrivals[0]===two.name)overtook++;
    n++;
  }
  assert(overtook>0&&overtook<n/2);
  console.log(n,'staggered departures with',overtook,'changes of arrival order. No collision or deadlock.');
}
