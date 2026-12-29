const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {syncAircraft,disposeAircraft}=require('./aircraft.js');
const {SIM_TICK_RATE}=require('./simCore.js');

const strike={id:'air',x:4,z:15,dx:.8,dz:-.6,faction:'orelia',impactTick:3*SIM_TICK_RATE};
async function rig() {
  const {Group}=await import('three');
  return {unitsGroup:new Group(),camHeight:118};
}

function frame(renderer,flight,dt) {
  const event=Object.freeze({...strike,flight});
  syncAircraft(renderer,{tick:event.impactTick+dt,pendingStrikes:[event]});
  return renderer._aircraft.get(event.id);
}

test('jet releases both stores, crosses before impact, climbs and banks away',async()=>{
  const r=await rig();
  const {plane,rounds,shadow,root}=frame(r,'jet',-22);
  assert.ok(rounds.every(b=>!b.visible));
  frame(r,'jet',-12);
  const release=rounds[0].position.clone();
  assert.ok(rounds.every(b=>b.visible));
  assert.ok(plane.position.z<0);
  frame(r,'jet',-1);
  assert.ok(plane.position.z>0 && plane.rotation.x<0);
  assert.ok(rounds[0].position.y<release.y && rounds[0].position.z>release.z);
  const direction=root.getWorldDirection(plane.position.clone());
  assert.ok(Math.abs(direction.x-strike.dx)<1e-6 && Math.abs(direction.z-strike.dz)<1e-6);
  assert.ok(shadow.visible);
  const altitude=plane.position.y;
  frame(r,'jet',24);
  assert.ok(rounds.every(b=>!b.visible));
  assert.ok(plane.position.y>altitude && plane.rotation.z>.35);
});

test('gun burst ends at 1.2 seconds and seeking rebuilds the same flight and wake',async()=>{
  const r=await rig();
  const pass=frame(r,'strafe',-1);
  assert.ok(pass.rounds.every(b=>!b.visible));
  frame(r,'strafe',18);
  const snapshot=()=>[pass.plane.position.toArray(),pass.rounds.map(b=>b.position.toArray()),
    ...pass.trails.map(t=>Array.from(t.geometry.attributes.position.array))];
  const mid=snapshot();
  assert.ok(pass.rounds.every(b=>b.visible));
  frame(r,'strafe',36);
  assert.ok(pass.rounds.every(b=>!b.visible));
  assert.equal(frame(r,'strafe',18),pass);
  assert.deepEqual(snapshot(),mid);
  assert.ok(mid.flat(Infinity).every(Number.isFinite));
});

test('ordinary shelling stays on the ground and concurrent passes clean up on seek and teardown',async()=>{
  const r=await rig();
  frame(r,undefined,0);
  assert.equal(r.unitsGroup.children.length,0);
  syncAircraft(r,{tick:90,pendingStrikes:[{...strike,flight:'jet'},{...strike,id:'gun',flight:'strafe'}]});
  assert.equal(r.unitsGroup.children.length,2);
  let disposed=0,expected=0;
  for(const root of r.unitsGroup.children) for(const mesh of root.children) {
    for(const resource of [mesh.geometry,mesh.material]) {
      expected++;
      resource.addEventListener('dispose',()=>disposed++);
    }
  }
  frame(r,'jet',6);
  assert.equal(r.unitsGroup.children.length,1);
  disposeAircraft(r);
  disposeAircraft(r);
  assert.equal(r.unitsGroup.children.length,0);
  assert.equal(disposed,expected);
  frame(r,'jet',0);
  syncAircraft(r,{tick:0});
  assert.equal(r.unitsGroup.children.length,0);
});

test('both aircraft respect the close camera span cap and bank onto a curved exit path',async()=>{
  const {PerspectiveCamera}=await import('three');
  for(const flight of ['jet','strafe']) {
    const r=await rig();
    const cam=r.activeCamera=new PerspectiveCamera(32,16/9,1.5,1100);
    cam.position.set(4,68,15);
    cam.lookAt(4,0,15);
    cam.updateMatrixWorld();
    const {plane,root}=frame(r,flight,flight==='jet'?-3:34);
    root.updateMatrixWorld();
    const p=plane.geometry.attributes.position;
    const point=plane.position.clone();
    let low=Infinity,high=-Infinity;
    for (let i=0;i<p.count;i++) {
      point.fromBufferAttribute(p,i).applyMatrix4(plane.matrixWorld).project(cam);
      low=Math.min(low,point.x);
      high=Math.max(high,point.x);
    }
    assert.ok(high-low<.39 && high-low>.11);
    frame(r,flight,62);
    assert.ok(plane.position.x < -2 && plane.rotation.y<0 && plane.rotation.z>.4);
  }
});
