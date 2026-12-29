const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync}=require('node:child_process');
// Scenario constants bind once per process. Check the actual mesh against
// each map in a fresh module cache, the same way it loads in the browser.
if (process.argv[2] === '--yard') {
  checkYard(process.argv[3]).catch(e=>{console.error(e);process.exitCode=1;});
} else {
  for (const [map,site] of [['axle','freight'],['orchard','mill'],['laurelgate','rental']]) {
    test(map+' workshop clears roads, houses, fieldworks and cover in a single batch',()=>{
      execFileSync(process.execPath,[__filename,'--yard',site],{env:{...process.env,CONTACT_FRONT_MAP:map}});
    });
  }
}

async function checkYard(site) {
  require('./runSimCli.js');
  const {Group}=await import('three');
  const map=require('./mapData.js');
  const {isInsideBuilding}=require('./buildingFootprint.js');
  const {nearRoad}=require('./yardArt.js');
  const {nearEarthwork}=require('./earthworks.js');
  const {hedgeAt}=require('./hedges.js');
  const group=new Group();
  const mesh=require('./neighborhoods.js').addWorkshop(group,site,map.getGroundElevationAt);
  assert.equal(group.children.length,1);
  const geo=mesh.geometry;
  const p=geo.attributes.position;
  assert.equal(geo.attributes.color.count,p.count);
  assert.ok(geo.index.count/3<17000);
  const checked=new Set();
  let low=100,high=0;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i), delta=p.getY(i)-map.getGroundElevationAt(x,z);
    low=Math.min(delta,low);
    high=Math.max(delta,high);
    const id=Math.round(x*8)+','+Math.round(z*8);
    if(checked.has(id)) continue;
    checked.add(id);
    assert.ok(!nearRoad(map,x,z,.12,.12,.5),'road '+x+','+z);
    assert.ok(!nearEarthwork(x,z,.25) && !hedgeAt(x,z,.2),'earthwork '+x+','+z);
    assert.ok(!map.INITIAL_BUILDINGS.some(b=>isInsideBuilding(b,x,z,1)),'house '+x+','+z);
    assert.ok(!map.INITIAL_PROPS.some(b=>Math.hypot(x-b.x,z-b.z)<b.radius+.25),'prop '+x+','+z);
  }
  assert.ok(low>-.32 && low<.04 && high<3.2);
}
