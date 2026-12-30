const assert = require('node:assert/strict');
const {test} = require('node:test');
require('./runSimCli.js');
const {hudPath} = require('./hudClip.js');

function path(points, closed=false) {
  const calls=[];
  hudPath({beginPath(){},moveTo:(x,y)=>calls.push(['M',x,y]),
    lineTo:(x,y)=>calls.push(['L',x,y]),closePath:()=>calls.push(['Z'])},points,closed);
  return calls;
}

function project(x,y,w=1) {
  return {x:(1+x/w)*500,y:(1-y/w)*250,width:1000,height:500,
    clip:[x,y,w-.2,w],visible:w>=.1};
}

test('preserve original in-frame vertices and map projections',()=>{
  const a=project(.6,-.4), b=project(.5,0);
  assert.deepEqual(path([a,b]),[['M',800,350],['L',750,250]]);
  assert.deepEqual(path([{x:0,y:4},{x:12,y:14}]),[['M',0,4],['L',12,14]]);
});

test('a camera crossing cannot reflect a dashed line or join two disconnected runs',()=>{
  assert.deepEqual(path([project(0,0,-1),project(0,1,-1)]),[]);
  const calls=path([project(0,0),project(1,0,0),project(.5,0)]);
  assert.deepEqual(calls.map(c=>c[0]),['M','L','M','L']);
  assert.ok(calls.every(([,x,y])=>x>=500 && x<=1031 && y===250));
  assert.ok(calls[1][1]>1000);
});

test('a huge ring can surround the viewport or miss it entirely',()=>{
  const around=[[-10,-10],[-10,10],[10,10],[10,-10]];
  const area=path(around.map(([x,y])=>project(x,y)),true);
  assert.equal(area.length,5);
  for(const [,x,y] of area.slice(0,4)){
    assert.ok(Math.abs(Math.abs(x-500)-530)<.001);
    assert.ok(Math.abs(Math.abs(y-250)-265)<.001);
  }
  assert.deepEqual(path(around.map(([x,y])=>project(x+40,y)),true),[]);
});
