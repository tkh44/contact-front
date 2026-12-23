const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'axle';
require('./runSimCli.js');
const { BattleRenderer } = require('./battleRenderer.js');
const { drawUnitPlates } = require('./unitPlates.js');
const { fuelTruck, churchExterior } = require('./axleModels.js');
const { createGameState } = require('./simCore.js');
const { buildings } = require('./axleData.js');

test('tanker pivots stay on the road and the parish landmark fits its authored plot', async () => {
  const THREE = await import('three');
  const {truck,wheels} = fuelTruck(1);
  assert.equal(wheels.length,6);
  assert.equal(new Set(wheels.map(wheel=>wheel.geometry)).size,1);
  const box = new THREE.Box3().setFromObject(truck);
  assert.ok(box.min.y>=0 && box.min.y<.02);
  assert.ok(box.max.z-box.min.z>7 && box.max.z-box.min.z<9);
  assert.ok(box.max.x-box.min.x<3.5);
  const church=buildings.find(b=>b.kind==='church');
  const bounds=new THREE.Box3().setFromObject(churchExterior());
  const size=bounds.getSize(new THREE.Vector3());
  assert.ok(Math.abs(bounds.max.y-church.height)<1);
  assert.ok(Math.abs(size.x-church.width)<1 && Math.abs(size.z-church.depth)<2);
});

test('truck plates preview queued dispatches and distinguish delivered vehicles from wrecks', () => {
  const state=createGameState({autoStartBattle:true,seed:2026});
  const [truck]=state.units.filter(u=>u.isConvoy);
  assert.ok(truck);
  const view=Object.assign(Object.create(BattleRenderer.prototype),{
    playerFaction:'orelia',camHeight:125,_hoverWorld:{},_plateHits:[],
    plannedOrders:[{cmd:'CONVOY',unitId:truck.id,action:'east'}],
    worldToScreen:()=>({visible:true,x:400,y:300}),
    _unitRecords:new Map([[truck.id,{unitData:truck,root:{visible:true,position:{x:0,y:1,z:0}}}]])
  });
  const ctx=new Proxy({measureText:text=>({width:text.length*8})},{get:(o,k)=>o[k]??(()=>{})});
  drawUnitPlates(view,ctx,[],900,600);
  assert.equal(view._plateHits[0].label,'Plan · East');
  assert.equal(view._plateHits[0].callsign,'T1');
  assert.equal(truck.route,null);
  truck.alive=false;
  truck.convoyStatus='lost';
  assert.equal(view._isUnitVisibleToPlayer(truck,state),true);
  truck.convoyStatus='delivered';
  assert.equal(view._isUnitVisibleToPlayer(truck,state),false);
});
