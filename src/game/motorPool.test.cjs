const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');

// Each scenario binds a different terrain module at load.
if(!process.argv[2]) {
  for(const map of ['siversk','orchard','axle','laurelgate']) {
    test(map+' parked lorry clears starting units, supply crates and roads',()=>{
      execFileSync(process.execPath,[__filename,map],{env:{...process.env,CONTACT_FRONT_MAP:map}});
    });
  }
  return;
}
require('./runSimCli.js');
const map=require('./mapData.js');
const {parkLorry}=require('./motorPool.js');
const {nearRoad}=require('./yardArt.js');
const {nearEarthwork}=require('./earthworks.js');
const {hedgeAt}=require('./hedges.js');
const {isInsideBuilding}=require('./buildingFootprint.js');
const {createGameState}=require('./simCore.js');
const state=createGameState({autoStartBattle:true,seed:2026});
const truck=parkLorry(process.argv[2],map.getElevationAt);
assert.equal(truck.children.length,1);
assert.ok(state.props.some(p=>p.kind==='crates' && Math.hypot(p.x-truck.position.x,p.z-truck.position.z)<11));
const [body]=truck.children;
truck.updateMatrixWorld();
const p=body.geometry.attributes.position;
const world=truck.position.clone(),checked=new Set();
let lowest=Infinity;
for(let i=0;i<p.count;i++) {
  const {x,y,z}=world.fromBufferAttribute(p,i).applyMatrix4(body.matrixWorld);
  lowest=Math.min(lowest,y-map.getElevationAt(x,z));
  const cell=Math.round(x*8)+','+Math.round(z*8);
  if(checked.has(cell)) continue;
  checked.add(cell);
  assert.ok(!nearRoad(map,x,z,.12,.12,1) && !map.isWaterAt(x,z),'road or water '+cell);
  assert.ok(!nearEarthwork(x,z,.25) && !hedgeAt(x,z,.2),'earthwork '+cell);
  assert.ok(!state.buildings.some(b=>isInsideBuilding(b,x,z,1)),'building '+cell);
  assert.ok(!state.props.some(a=>Math.hypot(x-a.x,z-a.z)<a.radius+.5),'cover '+cell);
  assert.ok(!state.units.some(u=>Math.hypot(x-u.x,z-u.z)<8),'unit '+cell);
}
assert.ok(lowest>-.08 && lowest<.02);
