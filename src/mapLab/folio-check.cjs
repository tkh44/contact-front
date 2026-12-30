'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {readFileSync}=require('node:fs');
const dir=resolve(process.argv[2]);
const {validBook,shiftTickets,chapters}=require(resolve(dir,'journey.cjs'));
const {pocket,examples,sceneText,roadScenes,roadSeats}=Function('shiftTickets','ticketNames',
  readFileSync(resolve(__dirname,'itinerary.js'),'utf8')+'\nreturn {pocket,examples,sceneText,roadScenes,roadSeats}'
)(shiftTickets,require(resolve(dir,'middle.json'))[7].parcel.map(p=>p.name));
for(const [i,file] of ['middle','drain','rush'].entries()){
  const rows=require(resolve(dir,file+'.json'));
  assert(validBook(rows));
  const snapshot=JSON.stringify(rows);
  assert.deepEqual(pocket(rows),examples[i]);
  for(let j=0;j<10;j++){
    assert.equal(chapters[j][0],rows[j].key);
    const script=sceneText(j,pocket(rows.slice(0,j+1)));
    assert.deepEqual(script,sceneText(j,examples[i]));
    assert(!/undefined|NaN|null/.test(script.join(' ')));
  }
  assert.equal(JSON.stringify(rows),snapshot);
  assert.equal(roadSeats(examples[i][7][2]).filter(p=>p.state==='Safe').length,[5,6,3][i]);
  console.log(file,'ten exact reports and every partial reading');
}
assert.equal(new Set(roadScenes.map(row=>row[1])).size,10);
for(let mask=1;mask<64;mask++){
  const rows=structuredClone(examples[0]);
  rows[7][2]=mask.toString(2).padStart(6,'0');
  const [,,story,line]=sceneText(7,rows);
  const people=roadSeats(rows[7][2]);
  const lost=people.filter(p=>p.state==='Lost');
  const ending=sceneText(9,rows).join(' ');
  for(const p of lost){
    assert(line.includes(p.name));assert(!story.includes(p.name.split(' ')[0]));
  }
  if(!lost.length)assert(ending.includes('on wages'));
  else assert(ending.includes(lost[0].name));
}
console.log('63 winning ticket patterns and three endings passed');
