'use strict';
// Run after journey-check.cjs OUT --record and --long --middle --record.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {readFileSync}=require('node:fs');
const dir=resolve(process.argv[2]);
const api=require(resolve(dir,'journey.cjs'));
const pocket=Function('shiftTickets',readFileSync(resolve(__dirname,'itinerary.js'),'utf8')+'\nreturn pocket')(api.shiftTickets);
// The browser concatenates these scripts. Exercise its unexported carryover
// reset without letting our test install any globals in the real client.
const carry=Function(readFileSync(resolve(__dirname,'journey.js'),'utf8')+`
  let riverOrder,fuelSlip,districtRoll,exchangeSlip,entry,fortSlip,gateOrder,dawnRecord,returnRoll,dispatchOrder;
  return rows=>{
    useRows(rows);
    return [riverOrder,districtRoll,exchangeSlip,entry,fortSlip,dawnRecord,returnRoll,dispatchOrder];
  }`)();
const db=new Map();
let denied=false;
global.sessionStorage={
  getItem:k=>db.get(k),
  setItem(k,v){if(denied)throw Error('quota');db.set(k,v)},
  removeItem:k=>db.delete(k)
};
for(const long of [false,true]){
  const rows=require(resolve(dir,long?'long.json':'drain.json'));
  const book=api.selectRoute(long);
  api.keepBook(rows);
  const saved=db.get(book.key);
  assert.equal(pocket(book.rows).length,10);
  const full=carry(rows);
  full[1][0].call='Changed in battle';
  assert.equal(rows[2].parcel[0].call,'Finch');
  for(let n=9;n>=0;n--){
    const prefix=rows.slice(0,n);
    assert.deepEqual(carry(prefix),Array.from({length:8},(_,i)=>
      prefix[i+1]?.parcel??(i===7?{early:1}:null)));
  }
  assert.throws(()=>api.receipt({result:'Victory',through:!long,
    s:{tick:1,stats:{oreliaCasualties:0}}},'light',0),/Wrong route/);
  const reject=(i,edit)=>{
    const copy=structuredClone(rows);
    edit(copy[i].parcel,copy[i]);
    assert.equal(api.validBook(copy),false,rows[i].key+' accepted a corrupt receipt');
    assert.throws(()=>api.keepBook(copy),/Incomplete/);
    assert.deepEqual(book.rows,rows);
    assert.equal(db.get(book.key),saved);
  };
  reject(0,p=>p.pop());
  reject(1,p=>p.receipts=[]);
  reject(1,p=>p.receipts[0].n=p.receipts[1].n);
  reject(2,(p,r)=>r.parcel={...p,length:2});
  reject(2,p=>p[1].members[0]=null);
  reject(3,p=>p.lamp=!p.lamp);
  reject(4,p=>p.shelter=!p.shelter);
  reject(4,p=>p.teams[0].people[0].hp=0);
  reject(5,p=>p.disabled++);
  if(long)reject(5,(_,r)=>r.order.circuit=false);
  reject(6,p=>p.roll.reverse());
  reject(6,p=>p.posts=null);
  reject(6,p=>p.buildings[0].id='obsolete');
  reject(6,p=>p.roll[0].alive=false);
  reject(7,p=>p[1].id=0);
  reject(8,p=>p.absent=[]);
  reject(8,p=>p.departure[0]=p.departure[1]);
  reject(8,p=>p.early=3);
  reject(9,p=>p.roll.teams[0].count=999);
  reject(9,p=>p.roll.before.pop());
  reject(9,p=>p.roll.relief.push({out:'Wick',given:'Sedge'}));
  reject(9,p=>p.roll.lanes.push(p.roll.lanes[0]));
  reject(9,p=>p.roll=null);
  reject(9,p=>{delete p.roll;p.inside=-1});
  for(const invalid of ['{','',JSON.stringify([{key:'light'}])]){
    db.set(book.key,invalid);api.readBook();
    assert(book.broken);assert.deepEqual(book.rows,[]);
    db.set(book.key,saved);api.readBook();
    assert(!book.broken);assert.deepEqual(book.rows,rows);
  }
  db.delete(book.key);api.readBook();
  assert(!book.broken);assert.deepEqual(book.rows,[]);
  db.set(book.key,'{');api.readBook();
  denied=true;
  api.keepBook(rows.slice(0,4));
  assert(!book.tab&&!book.broken);
  assert(!db.has(book.key));
  denied=false;
  api.selectRoute(!long);
  assert.deepEqual(api.selectRoute(long).rows,rows.slice(0,4));
}
console.log('Both journeys rejected corrupt carryover and recovered from stale storage and quota failures.');
