'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {registeredMaps,checkPlans,checkZone,audit}=require('../../scripts/qa/deployment-audit.cjs');

test('deployment discovery includes new maps and flags dropped scenarios',()=>{
  const source=registeredMaps().map(id=>({id}));
  assert.ok(registeredMaps([...source,{id:'extra'}]).includes('extra'));
  assert.throws(()=>registeredMaps(source.filter(m=>m.id!=='orchard')),/Missing scenario orchard/);
  assert.throws(()=>registeredMaps([...source,source[0]]),/Duplicate scenario/);
});

test('missing, duplicate and invalid deployment choices fail before the player sees them',()=>{
  const cards=['ford','bridge','town'].map(id=>({id,label:id,description:'Take the '+id}));
  checkPlans(cards);
  assert.throws(()=>checkPlans(),/three deployment plans/);
  assert.throws(()=>checkPlans(cards.slice(1)),/three deployment plans/);
  for(const field of ['id','label','description']) {
    assert.throws(()=>checkPlans([...cards,{...cards[0],id:'foo',label:'foo',description:'foo',[field]:cards[1][field]}]),/duplicate/);
    assert.throws(()=>checkPlans([{...cards[0],[field]:' '},...cards.slice(1)]),/Missing/);
  }
  const bounds={minX:-480,maxX:480,minZ:-320,maxZ:320};
  checkZone(bounds,bounds);
  for(const zone of [null,{...bounds,minZ:320},{...bounds,maxX:481},{...bounds,minX:NaN}])
    assert.throws(()=>checkZone(zone,bounds),/setup zone/);
});

test('every registered map exercises both sides, the campaign, real projected routes and replay starts',()=>{
  const maps=registeredMaps();
  const rows=audit(maps);
  for(const map of maps) for(const side of ['orelia','severia']) {
    const cases=rows.filter(r=>r.map===map && r.side===side);
    assert.ok(cases.filter(r=>r.force==='balanced' && r.routes.length).length>=3,map+' '+side);
    if(map!=='axle') for(const key of ['mobile','infantry','guns','armor','scouts','tanks','mixed','solo'])
      assert.ok(cases.some(r=>r.force===key),map+' '+side+' '+key);
  }
  require('./runSimCli.js');
  const {missionDefs}=require('./campaign.js');
  missionDefs.forEach((m,i)=>{
    assert.ok(rows.some(r=>r.map===m.mapId && r.force==='ch'+(i+1) && r.routes.length),m.title);
  });
  assert.ok(rows.some(r=>r.force==='ch5-lean'));
  assert.ok(rows.some(r=>r.boarded));
});
