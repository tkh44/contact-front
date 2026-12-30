'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path'),out=resolve(process.argv[2]);
const load=require(resolve(out,'sim.cjs'));
const api=require(resolve(out,'journey.cjs'));
const {chapters,validBook,receipt,readBook,keepBook,selectRoute,routeField}=api;
const long=process.argv.includes('--long');
const journey=selectRoute(long);
const carried=(g,w,route,mode='MOVE')=>{
  const units=g.inPlay(w).map(u=>u.id);
  if(!units.length)return;
  for(const [j,k] of [...route].entries()){
    const v=g.sites[k];
    assert(g.command(units,v.x,v.z,mode,!!j));
  }
};
function until(g,pred,max=900){
  while(!g.result&&!pred(g)&&g.s.tick<max*30)g.step();
  assert(pred(g),JSON.stringify([g.s.tick,g.goal,g.result,g.history.at(-1)]));
}
function complete(g){until(g,g=>g.result==='Victory')}
function run({order='lamp',open=false,bomb=false,middle=false}){
  let rows=[];
  function file(g,key,size=0){
    assert.equal(chapters[rows.length][0],key);
    assert.equal(g.result,'Victory');
    rows.push(receipt(g,key,size));
    assert(validBook(rows));
    rows=JSON.parse(JSON.stringify(rows));
    assert(validBook(rows));
    console.log(rows.length,key,g.s.tick,rows.at(-1).note);
    return rows.at(-1).parcel;
  }
  const start=(key,entry=null,n=0)=>load(key).battle(2026,n,entry);
  assert(validBook([]));assert(!validBook([null]));
  const light=start('light',long?{through:true}:null);
  assert.throws(()=>receipt(light,'light',0));
  carried(light,0,'W');until(light,g=>g.phase===1);
  carried(light,1,'M','SMOKE');until(light,g=>g.phase===2);
  carried(light,3,'HS');until(light,g=>g.manual);light.action();light.step();
  if(long){
    const north=process.argv.includes('--north');
    const startTick=light.s.tick;
    while(!light.result&&light.s.tick<30*450){
      if(light.s.tick===startTick){
        for(let i=0;i<5;i++)carried(light,i,i===(north?3:4)?north?'N':'P':'J');
      }else if((light.s.tick-startTick)%1350===0){
        const roll=light.rollCall();
        if(!roll.some(r=>r.lane&&!r.problem)){
          const relief=[4,3,0,2,1,5].map(i=>roll[i]).find(r=>!r.stay&&!r.problem&&!r.lane);
          if(relief)carried(light,relief.i,north?'N':'P');
        }
        if(!light.posted('J'))for(const r of light.rollCall()){
          if(!r.out&&!r.lane&&!r.held)carried(light,r.i,'J');
        }
      }
      light.step();
    }
    assert.equal(light.exit,north?'N':'P');
  }else for(let i=0;i<5;i++)carried(light,i,'J');
  complete(light);file(light,'light');
  const fuel=start('anne');
  if(order==='lamp')fuel.recover();
  for(const [i,d] of [[1,order==='lamp'?'W':'E'],[2,'C'],[3,'E'],[4,'E']])carried(fuel,i,d);
  assert(fuel.dispatch(2,'east'));
  if(order==='lamp'){until(fuel,g=>g.recovered&&g.s.tick>=2700);assert(fuel.dispatch(1,'west'))}
  else assert(fuel.dispatch(3,'east'));
  complete(fuel);assert.throws(()=>receipt(fuel,'anne',0));assert(fuel.choose(order));file(fuel,'anne');
  const field=start('plain',long?{longPlain:true}:null,long?18:0);
  assert(field.plan(long?'ends':open?'ride':'draw'));
  until(field,g=>g.commitAt);
  if(long){
    until(field,g=>g.card);
    assert(field.districtOrder(2));assert(field.districtOrder(0,true));assert(field.districtOrder(1,true));
  }else if(!open)assert(field.answer());
  complete(field);file(field,'plain',long?18:0);
  const town=start('siversk',rows[1].parcel);
  assert(town.plot(order==='lamp'?'flats':'crossing'));
  until(town,g=>g.call);
  if(town.first==='F')carried(town,town.carrier?1:0,town.required);
  complete(town);file(town,'siversk');
  const day=start('shift');day.shelter=rows[3].parcel.lamp;
  carried(day,1,'L');if(open)carried(day,2,'P');
  until(day,g=>g.manual&&(!open||g.latch));day.action();file(day,'shift');
  const fort=start('estate',null,long?24:18);
  assert(fort.plan('guard'));
  if(bomb)assert(fort.command(fort.wings[0].ids,486,-423,'BOMB'));
  until(fort,g=>g.recall);
  const circuit=long&&process.argv.includes('--circuit');
  if(circuit){
    assert(fort.longTurn());until(fort,g=>g.s.tick===g.followAt);
  }
  assert(fort.countermarch(!circuit));complete(fort);file(fort,'estate',long?24:18);
  if(circuit)assert.equal(rows[5].order.circuit[1].length,4);
  const gate=start('gate',rows[5].parcel);
  assert(gate.plot('wings'));complete(gate);file(gate,'gate');
  const night=start('dusk',rows[4].parcel);assert.equal(night.latch,open);
  if(middle){
    carried(night,2,'S');until(night,g=>g.s.tick===600);
    carried(night,0,'PS');carried(night,1,'PS');
  }else if(open)for(let i=0;i<3;i++)carried(night,i,'S');
  else {carried(night,1,'WTS');until(night,g=>g.safe);assert(night.recallGuard())}
  complete(night);file(night,'dusk');
  const departure=start('right',rows[6].parcel);
  assert.equal(departure.lodge.hp,gate.lodge.hp);
  assert.equal(departure.s.craters.length,gate.s.craters.length);
  const escorts=['Pine','Saw'];assert(departure.confirm(escorts,escorts));
  carried(departure,2,'A');carried(departure,3,'T');
  while(!departure.result&&departure.s.tick<27000){
    if(departure.manual)assert(departure.action());
    if(departure.clearAt&&!departure.called){
      assert(departure.load('Heath'));assert(departure.comeHome());
    }
    if(departure.canRescue)departure.rescue();
    departure.step();
  }
  file(departure,'right');
  const last=start('last',{...rows[8].parcel,district:rows[2].parcel});
  assert.equal(last.lead,'Heath');assert(last.plan('J',true));
  while(!last.result&&last.s.tick<27000){
    if(last.manual){
      if(last.phase===3)carried(last,1,'W');
      assert(last.action());
    }
    if(last.canRescue)last.rescue();
    if(last.ada&&!last.called)last.comeHome();
    last.step();
  }
  console.log(last.s.tick,last.result,last.message,'early',last.early,'lane',last.lane);
  file(last,'last');
  assert(!validBook(rows.slice(1)));assert(!validBook(rows.concat(rows[9])));
  assert.equal(rows[4].parcel.shelter,order==='lamp');
  assert.equal(rows[5].parcel.disabled,bomb?1:2);
  assert.equal(rows[7].parcel.filter(p=>p.state==='Safe').length,middle?5:open?3:6);
  if(middle)assert.equal(rows[7].parcel[5].state,'Lost');
  if(process.argv.includes('--record')){
    const name=circuit?'circuit.json':long?'long.json':middle?'middle.json':open?'rush.json':'drain.json';
    require('node:fs').writeFileSync(resolve(out,name),JSON.stringify(rows));
  }
  // Only the review namespace is permitted here. Simulate a bad log,
  // a successful refresh, a denied write and a denied read.
  let item='{';
  const key='contact-front.review.two-bells.1'+(long?'.long':'');
  const keys=[];
  global.sessionStorage={
    getItem(k){keys.push(k);return item},
    setItem(k,value){keys.push(k);item=value},
    removeItem(k){keys.push(k);item=null}
  };
  readBook();assert(journey.broken);assert.deepEqual(journey.rows,[]);
  keepBook(rows);assert(!journey.broken);assert(journey.tab);
  journey.rows=[];readBook();assert.deepEqual(journey.rows,rows);
  assert.throws(()=>keepBook(rows.slice(1)));
  sessionStorage.setItem=k=>{keys.push(k);throw Error('no quota')};
  keepBook(rows.slice(0,4));
  assert.equal(item,null);assert.equal(journey.rows.length,4);assert(!journey.tab);
  sessionStorage.getItem=k=>{keys.push(k);throw Error('storage off')};
  readBook();assert(!journey.tab);assert.equal(journey.rows.length,4);
  assert.deepEqual([...new Set(keys)],[key]);
  const other=selectRoute(!long);
  assert(!validBook(rows));assert(!other.rows.length);
  assert.equal(selectRoute(long),journey);assert(validBook(rows));
  if(long){
    assert.deepEqual(routeField('light'),['light',0,true]);
    assert.deepEqual(routeField('plain'),['plain',18,true]);
    assert.deepEqual(routeField('estate'),['estate',24,false]);
    assert.equal(rows[2].order.sent.filter(Boolean).length,2);
    assert.equal(rows[9].parcel.expected,21);
    for(const i of [0,2,5]){
      const copy=structuredClone(rows);
      delete copy[i].order;
      assert(!validBook(copy));
    }
  }
  console.log(long?'Long':'Standard','complete',JSON.stringify(rows).length,'characters');
}
run(process.argv.includes('--middle')?{open:true,middle:true}:process.argv.includes('--alternate')?{order:'armor',open:true,bomb:true}:{});
