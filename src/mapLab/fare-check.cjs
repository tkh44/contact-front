'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const dir=resolve(process.argv[2]);
const {validBook,shiftTickets,fareBook,fareExample}=require(resolve(dir,'journey.cjs'));
const drain=require(resolve(dir,'drain.json')),rush=require(resolve(dir,'rush.json'));
for(const [rows,expected,last] of [[drain,6,'Dove'],[rush,3,'Swift']]){
  assert(validBook(rows));
  const roll=rows[9].parcel.roll;
  assert.equal(roll.teams.length+roll.absent.length+roll.before.length,24);
  const before=JSON.stringify(rows);
  const reading=fareBook(roll,rows[7].parcel);
  assert.deepEqual(fareExample(expected===3),reading);
  assert.equal(reading.count,expected);assert.equal(reading.last,last);
  assert.equal(roll.lanes[2].name,'District Six');
  assert.equal(reading.roll.teams.length,rows[9].parcel.inside);
  assert.equal(JSON.stringify(rows),before);
  assert.equal(fareBook(roll,null).count,null);
  const previous=structuredClone(rows);
  delete previous[9].parcel.roll;
  assert(validBook(previous));
}
const people=drain[7].parcel;
for(let i=0;i<64;i++){
  const crew=people.map(p=>({...p,state:i&(1<<p.id)?'Safe':'Lost'})).reverse();
  const report=fareBook(drain[9].parcel.roll,crew);
  assert.equal(report.count,crew.filter(p=>p.state==='Safe').length);
  assert.deepEqual(report.tickets.map(t=>t.name),people.map(p=>p.name));
  for(const t of report.tickets)assert.equal(t.punched,!!(i&(1<<t.id)));
  if(i===63)assert.match(report.seat,/wages/);
  else assert(report.seat.includes(report.missing[0].name));
}
for(const bad of [people.slice(1),people.concat(people[1]),[...people.slice(0,5),people[0]],
    [{...people[0],name:'Stranger'},...people.slice(1)],[{...people[0],state:'On duty'},...people.slice(1)]]){
  assert.throws(()=>shiftTickets(bad));
  const log=structuredClone(drain);log[7].parcel=bad;assert(!validBook(log));
}
const roll=drain[9].parcel.roll;
for(const x of [{lanes:roll.lanes.slice(1)},{teams:[]},{before:[roll.teams[0].call]}]){
  assert.throws(()=>fareBook({...roll,...x},people));
}
console.log('2 filed campaigns, 64 seat patterns, missing sheet and malformed rolls passed');
