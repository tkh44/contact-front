'use strict';
const assert=require('node:assert/strict');
const engine=require(require('node:path').resolve(process.argv[2],'sim.cjs'))('anne');
const start=()=>engine.battle(2026);
function until(g,condition,max=300){
  const limit=g.s.tick+max*30;
  while(!condition()&&!g.result&&g.s.tick<limit)g.step();
  assert(condition(),JSON.stringify([g.s.tick,g.result,g.history.at(-1)]));
}
function time(g,n){
  const end=g.s.tick+n;
  until(g,()=>g.s.tick===end);
}
function go(g,i,k){
  const {x,z}=g.sites[k];
  assert(g.command(g.inPlay(i).map(u=>u.id),x,z));
}
function routes(){
  const g=start();assert.equal(g.blue().length,5);assert.equal(g.trucks.length,3);
  for(const u of g.s.units)assert(engine.free(g.s,u.x,u.z,u,1));
  for(const [i,w] of g.wings.entries())if(w.friendly){
    for(const v of Object.values(g.sites)){
      const cmd={cmd:'ORDER_UNITS',unitIds:w.ids,orderType:'MOVE',x:v.x,z:v.z,faction:'orelia'};
      const path=engine.projectRoutes(g.s,[cmd]).get(w.ids[0]);
      const u=g.inPlay(i)[0],last=path?.at(-1)||u;
      assert(Math.hypot(last.x-v.x,last.z-v.z)<12,w.name+' to '+v.name);
    }
  }
  for(const [road,line] of Object.entries(g.roads))for(const truck of g.trucks){
    if(truck.committed&&truck.route!==road)continue;
    let prev=truck,distance=0;
    for(const target of line.slice(truck.nextStop)){
      const x=target.x+5*(truck.truckNumber-2),z=target.z;
      const d=Math.hypot(x-prev.x,z-prev.z),n=Math.ceil(4*d);
      for(let j=0;j<=n;j++){
        const px=prev.x+(x-prev.x)*j/n,pz=prev.z+(z-prev.z)*j/n;
        assert(engine.free(g.s,px,pz,truck,1.7),road+' '+truck.truckNumber+' '+px+','+pz);
      }
      prev={x,z};distance+=d;
    }
    console.log(road,truck.truckNumber,Math.round(distance)+' m clear');
  }
}
function recovery(suppression){
  const g=start(),t=g.trucks[0];
  assert(!g.dispatch(1,'west'));assert(g.recover());
  until(g,()=>t.trackService===2);
  g.crew.suppression=suppression;time(g,20);
  assert.equal(t.trackService,2);assert(!g.crew.repairingId);
  if(suppression>80){
    until(g,()=>g.crew.order==="IDLE"&&g.crew.moraleState==="Stable");
    assert.equal(t.trackService,2);assert(g.recover());
  }
  until(g,()=>g.recovered);
  assert(!t.immobilized);assert(!g.recover());assert(!g.dispatch(1,'east'));
  assert(g.dispatch(1,'west'));assert(!g.dispatch(1,'west'));
  assert(g.undo());assert(g.dispatch(1,'west'));g.step();
  assert.equal(t.convoyStatus,'moving');assert(g.dispatch(1,'hold'));g.step();
  assert.equal(t.convoyStatus,'held');assert(!g.dispatch(1,'east'));assert(g.dispatch(1,'west'));
  console.log('Recovery interruption, retained lift, release, undo, hold and road lock passed');
}
function redirect(){
  const g=start(),t=g.trucks[1];
  for(const n of [0,4,null,'1',NaN])assert(!g.dispatch(n,'west'));
  assert(!g.dispatch(2,'hold'));assert(!g.dispatch(2,'north'));assert(g.dispatch(2,'west'));
  until(g,()=>t.convoyStatus==='staged');
  assert.equal(t.waitFor,'Mill Bend');assert(!t.committed);assert(g.dispatch(2,'east'));
  g.step();assert.equal(t.waitFor,'Cottage');
  go(g,2,'C');until(g,()=>t.committed);assert(!g.dispatch(2,'west'));
  console.log('Changed road at the Fork, staged at both bends, then committed');
}
function mark(g,n,delivered){
  const t=g.trucks[n-1];
  t.alive=false;t.convoyStatus=delivered?'delivered':'lost';
  t.route='west';g.s.convoy[delivered?'delivered':'lost']++;
}
function endings(){
  for(const receipt of [false,true])for(const engineers of [false,true]){
    const g=start();mark(g,2,receipt);mark(g,3,false);
    if(!engineers)g.crew.alive=false;
    g.step();
    assert.equal(g.result,engineers?'':receipt?'Victory':'Withdrawal');
    assert.equal(g.allocation,receipt&&!engineers?'foot':undefined);
    assert(!g.choose('lamp'));
    if(!engineers)assert.match(g.trucks[0].stranded,/engineers/);
  }
  const g=start();
  for(const u of g.blue())u.alive=false;
  mark(g,1,false);mark(g,3,true);
  const truck=g.trucks[1];
  for(let mask=0;mask<32;mask++){
    for(const [i,v] of g.s.vls.entries())Object.assign(v,{attacked:false,owner:(mask>>i)&1?'orelia':null});
    const west=(mask&10)===10,east=(mask&20)===20;
    assert.equal(g.viable(truck),!!((mask&1)&&(west||east)));
    g.sites.F.attacked=true;assert(!g.viable(truck));
    truck.committed=true;
    for(const [route,k] of [['west',2],['east',4]]){
      truck.route=route;assert.equal(g.viable(truck),!!(mask&k));
    }
    truck.committed=false;
  }
  for(const v of g.s.vls)Object.assign(v,{capture:100,attacked:false,owner:'orelia'});
  assert(g.dispatch(2,'east'));g.step();assert(!g.result);
  Object.assign(g.sites.E,{capture:0,owner:null});
  Object.assign(g.sites.W,{capture:0,owner:null});
  g.step();assert.equal(g.allocation,'foot');
  console.log('32 gate combinations, stalled wheel, dry pumps and last route closing passed');
}
function pump(){
  const g=start(),[,first,second]=g.trucks;
  for(const t of [first,second]){
    engine.place(g.s,t,315+(t.truckNumber-2)*5,-231);
    Object.assign(t,{arrivalTick:t.truckNumber,route:'east',committed:true,unloadTicks:0,convoyStatus:'queued'});
  }
  Object.assign(g.sites.E,{capture:100,owner:'orelia'});
  time(g,60);assert.equal(first.unloadTicks,60);
  Object.assign(g.sites.E,{capture:0,owner:null});time(g,60);
  assert.equal(first.convoyStatus,'blocked');assert.equal(first.unloadTicks,60);
  assert.equal(second.unloadTicks,0);
  Object.assign(g.sites.E,{capture:100,owner:'orelia'});
  time(g,479);assert.equal(g.receipts.length,0);g.step();
  assert.equal(g.receipts[0].n,2);
  g.step();assert.equal(second.unloadTicks,1);
  console.log('Blocked pump kept 60 ticks, resumed, signed at 540 and handed over to the next driver');
}
async function play(){
  const g=start();
  go(g,3,'W');assert(g.undo());go(g,1,'E');go(g,2,'C');go(g,3,'E');go(g,4,'E');
  assert(g.dispatch(2,'east'));assert(g.dispatch(3,'east'));
  until(g,()=>g.approach);
  const copy=x=>structuredClone([x.s.units,x.s.vls,x.s.stats,x.s.convoy,x.s.smokes,x.queued,x.orders,x.history,x.bearing,x.receipts]);
  const approach=copy(g);
  until(g,()=>g.result);
  assert.equal(g.result,'Victory');assert.equal(g.receipts.length,2);
  assert(g.intact);assert(g.bearing.tick);assert(!g.call);assert.equal(g.s.units[5].moraleState,'Panicked');
  assert(g.receipts[1].tick-g.receipts[0].tick>=540);
  assert(!g.choose('unknown'));assert(g.choose('lamp'));assert(!g.choose('armor'));
  const old=copy(g);
  const restored=await g.retry('approach');
  assert.deepEqual(copy(restored),approach);
  until(restored,()=>restored.result);
  assert.deepEqual(restored.receipts,g.receipts);assert(restored.choose('armor'));
  assert.deepEqual(copy(g),old);
  const d=start();until(d,()=>d.call);
  assert(d.call>90*30);
  const carrier=d.s.units.find(u=>u.typeId==='sga_ifv');const x=carrier.x;
  time(d,150);assert(carrier.x<x);
  console.log('Intercept, queue, both allocations, exact retry and patrol relief at',Math.round(d.call/30)+'s passed');
}
routes();recovery(46);recovery(92);redirect();endings();pump();play().catch(e=>{console.error(e.message.slice(0,400),e.stack.split('\n').filter(l=>l.includes('anne-check')).at(-1));process.exitCode=1});
