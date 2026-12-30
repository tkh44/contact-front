'use strict';
// Route switching and damaged receipt checks. Use the unedited result of
// journey-check --long --middle --record and its standard counterpart.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]);
const api=require(resolve(dir,'journey.cjs'));
const idle=require(resolve(dir,'middle.json')),long=require(resolve(dir,'long.json'));
const keys=['contact-front.review.two-bells.1','contact-front.review.two-bells.1.long'];
let db=new Map(),readonly=false;
global.sessionStorage={
  getItem(k){assert(keys.includes(k));return db.get(k)},
  setItem(k,v){assert(keys.includes(k));if(readonly)throw Error('full');db.set(k,v)},
  removeItem(k){assert(keys.includes(k));db.delete(k)}
};
for(let n=0;n<=10;n++){
  for(let m=0;m<=10;m++){
    const a=idle.slice(0,n),b=long.slice(0,m);
    api.selectRoute(false);api.keepBook(a);
    if(b.length)assert.throws(()=>api.keepBook(b));
    api.selectRoute(true);api.keepBook(b);
    if(a.length)assert.throws(()=>api.keepBook(a));
    assert.deepEqual(api.selectRoute(false).rows,a);
    assert.deepEqual(api.selectRoute(true).rows,b);
    for(const [i,key] of keys.entries())assert.deepEqual(JSON.parse(db.get(key)),i?b:a);
  }
}
console.log('121 paired campaign positions isolated');
for(const [i,order] of [[0,{guard:'Kestrel',exit:'J'}],[2,{farm:1,sent:'ab'}],[2,{farm:1,sent:[-1,100]}],[5,{recall:0}]]){
  const bad=structuredClone(long);
  bad[i].order=order;
  assert(!api.validBook(bad));
}
readonly=true;
api.keepBook(long.slice(0,3));
assert(!db.has(keys[1]));assert(db.has(keys[0]));
assert.deepEqual(api.selectRoute(false).rows,idle);
assert.deepEqual(api.selectRoute(true).rows,long.slice(0,3));
assert(!api.journey.tab);
console.log('Malformed extended reports rejected. Full storage keeps two separate runs in memory.');

const circuit=require(resolve(dir,'circuit.json'));
const {readFileSync}=require('node:fs');
const read=Function(readFileSync(resolve(__dirname,'itinerary.js'),'utf8')+'\nreturn longScene')();
assert(api.validBook(circuit));
assert.equal(circuit[5].order.circuit[1][3],15546);
assert.match(read(circuit[5]).join(' '),/Tank 2/);
assert(!read(long[5]).length);
for(const row of idle)assert.deepEqual(read(row),[]);
assert.deepEqual(read({}),[]);
assert.match(read(circuit[2]).join(' '),/Finch/);
assert.match(read({...circuit[2],order:{sent:[0,234]}}).join(' '),/Wick/);
assert.match(read(circuit[0]).join(' '),/Bison/);
assert.match(read(long[0]).join(' '),/platform/);
const damaged=structuredClone(circuit);
damaged[5].order.circuit[1][2]=22222;
assert(!api.validBook(damaged));
console.log('Actual four-sector circuit, both hill signals and missing district team change the reading.');
