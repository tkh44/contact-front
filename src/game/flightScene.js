import { strafeJet } from './strafeJet.js';
import { strikeJet } from './strikeJet.js';
import { flightPath, GUN_PASS } from './flightPath.js';
import * as THREE from 'three';
import { SIM_TICK_RATE } from './tickRate.js';

// All positions are derived from the impact clock, including the wake. A
// paused battle or a jump backwards in a replay needs no particle history.
const samples=12;
function wake() {
  const geometry=new THREE.BufferGeometry();
  const indices=[], colors=[];
  for (let i=0;i<=samples;i++) {
    for (let j=0;j<4;j++) {
      colors.push(.68,.73,.76,.089*(1-i/samples)**2);
      const a=i*4+j, b=i*4+(j+1)%4;
      if(i) indices.push(a-4,b-4,b,b,a,a-4);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(colors.length/4*3),3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false
  }));
  mesh.frustumCulled=false;
  return mesh;
}

// Keep the shadow legible below the aircraft even on the low dawn sun map.
// Use the terrain mesh height at each vertex so the silhouette follows slopes.
function groundShadow(hog) {
  const half=hog
    ? [[.74,7.4],[1,1.7],[8.9,.88],[8.9,-2],[2.9,-2],[2.8,-5.6],[.56,-5.6],[.56,-6.2],[3.4,-6.2],[3.4,-8]]
    : [[.66,5.4],[1.9,1.7],[5.4,-2.12],[5.4,-3.55],[1.7,-4.23],[3.4,-6.01],[3.4,-7.02],[.7,-7.5]];
  const outline=[[0,hog ? 8 : 8.36],...half,...half.slice().reverse().map(([x,z])=>[-x,z])];
  const shape=new THREE.Shape(outline.map(([x,z])=>new THREE.Vector2(x,z)));
  const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({
    color:0x10151a,side:THREE.DoubleSide,transparent:true,depthWrite:false
  }));
  mesh.userData.outline=mesh.geometry.attributes.position.clone();
  mesh.frustumCulled=false;
  return mesh;
}

function projectShadow(renderer,shadow,plane,root,opacity,getElevationAt) {
  shadow.material.opacity=.39*opacity*(1-THREE.MathUtils.smoothstep(plane.position.y,30,87));
  shadow.visible=shadow.material.opacity>.01;
  if(!shadow.visible) return;
  const outline=shadow.userData.outline;
  const pos=shadow.geometry.attributes.position;
  for(let i=0;i<pos.count;i++) {
    point.set(outline.getX(i),0,outline.getY(i)).multiply(plane.scale)
      .applyQuaternion(plane.quaternion).add(plane.position);
    pos.setXYZ(i,point.x,0,point.z);
    point.applyQuaternion(root.quaternion).add(root.position);
    const bed=renderer._impactGround?.(point.x,point.z);
    const y=Number.isFinite(bed) ? bed : getElevationAt(point.x,point.z);
    pos.setY(i,y-root.position.y+.18);
  }
  pos.needsUpdate=true;
}

function createPass(renderer,strike,getElevationAt) {
  const hog=strike.flight==='strafe';
  const root=new THREE.Group();
  const plane=hog ? strafeJet(strike.faction) : strikeJet(strike.faction);
  const shadow=groundShadow(hog);
  const trails=[wake(),wake()];
  const rounds=[];
  for(let i=0;i<(hog?4:2);i++) {
    const shape=hog && i===0
      ? new THREE.ConeGeometry(1,1,8).rotateX(Math.PI/2).translate(0,0,.5)
      : new THREE.SphereGeometry(1,8,6);
    const round=new THREE.Mesh(shape,
      hog ? new THREE.MeshBasicMaterial({color:new THREE.Color(3.6,1.45,.26),transparent:true}) :
        new THREE.MeshStandardMaterial({color:0x4a503f}));
    rounds.push(round);
    root.add(round);
  }
  root.add(plane,shadow,...trails);
  renderer.unitsGroup.add(root);
  // A run over the gorge may approach from above a higher ridge. Sample
  // the corridor once, lifting the entire track instead of snapping to hills.
  const {x,z,dx,dz}=strike;
  let floor=getElevationAt(x,z);
  for (let frame=-60;frame<=72;frame+=2) {
    pose(sample,hog,frame/SIM_TICK_RATE);
    const along=sample.position.z;
    for (const wing of [-12,0,12]) {
      const across=wing+sample.position.x;
      const y=getElevationAt(x+along*dx-across*dz,z+along*dz+across*dx);
      floor=Math.max(floor,y+15-sample.position.y);
    }
  }
  return {root,plane,shadow,trails,rounds,hog,faction:strike.faction,floor,x,z,dx,dz};
}

// Smoothly blend from descent to climb. During the burst the nose tracks
// the same 48 m line as the impacts, then pitches up on the last tracer.
const burstSeconds=(GUN_PASS.count-1)*GUN_PASS.stepTicks/SIM_TICK_RATE;
const burstOffset=t=>GUN_PASS.length*(t/burstSeconds-.5);

function pose(target,hog,t) {
  const {speed,x,z,yaw}=flightPath(hog,t);
  const turn=t-(hog ? 1.18 : -.28);
  const u=turn/.36;
  const slope=hog ? .22 : .19;
  target.position.set(x,(hog ? 17 : 21)+speed*slope*.36*Math.log(Math.cosh(u)),z);
  const bank=THREE.MathUtils.smoothstep(turn,.05,1.3);
  let pitch=-Math.atan(slope*Math.tanh(u));
  if(hog) {
    const track=THREE.MathUtils.smoothstep(t,-.56,0)*(1-THREE.MathUtils.smoothstep(t,burstSeconds,1.78));
    const lead=burstOffset(Math.min(t,burstSeconds))-target.position.z;
    pitch=THREE.MathUtils.lerp(pitch,Math.atan2(target.position.y,Math.max(35,lead)),track);
  }
  const roll=hog ? .74*bank : .9*THREE.MathUtils.smoothstep(turn,.04,1.02);
  target.rotation.set(pitch,yaw,roll-.24*THREE.MathUtils.smoothstep(-turn,.35,1.65),'YXZ');
}

const point=new THREE.Vector3(), aim=new THREE.Vector3(), sample=new THREE.Object3D();
function animate(renderer,pass,strike,t,getElevationAt) {
  const {root,plane,trails,rounds,hog}=pass;
  const {x,z,dx,dz}=strike;
  root.position.set(x,pass.floor,z);
  root.rotation.y=Math.atan2(dx,dz);
  pose(plane,hog,t);
  point.copy(plane.position).applyQuaternion(root.quaternion).add(root.position);
  // Keep a low pass legible without filling the viewfinder. Limit the
  // projected span, using the actual camera depth even on steep ridges.
  const camera=renderer.activeCamera;
  const height=renderer.camHeight ?? 100;
  const depth=camera?.isPerspectiveCamera ? -point.applyMatrix4(camera.matrixWorldInverse).z : height;
  const span=camera?.isOrthographicCamera ? camera.top-camera.bottom :
    2*Math.tan((camera?.fov ?? 32)*Math.PI/360)*depth/(camera?.zoom || 1);
  const natural=.91+.26*THREE.MathUtils.smoothstep(height,235,720);
  const cap=Math.max(.05,span*.249/(hog?17.8:16.1));
  const scale=renderer.showFullScale ? 1 : natural/Math.pow(1+(natural/cap)**6,1/6);
  plane.scale.setScalar(scale);
  const opacity=THREE.MathUtils.smoothstep(depth,13,32)*THREE.MathUtils.smoothstep(t,-3,-2.6)
    *(1-THREE.MathUtils.smoothstep(t,2.05,2.5));
  plane.material.opacity=opacity;
  plane.visible=opacity>0;
  for (const trail of trails) trail.material.opacity=opacity;
  projectShadow(renderer,pass.shadow,plane,root,opacity,getElevationAt);
  for(let i=0;i<=samples;i++) {
    const age=i/samples;
    pose(sample,hog,t-age*.46);
    for(let side=0;side<2;side++) {
      const pos=trails[side].geometry.attributes.position;
      point.set((side*2-1)*(hog ? 1.92 : .83),hog ? 1.26 : -.16,hog ? -5.85 : -7.12)
        .multiplyScalar(scale).applyQuaternion(sample.quaternion).add(sample.position);
      const r=(.25+age*1.05)*scale;
      pos.setXYZ(i*4,point.x+r,point.y,point.z);
      pos.setXYZ(i*4+1,point.x,point.y+r,point.z);
      pos.setXYZ(i*4+2,point.x-r,point.y,point.z);
      pos.setXYZ(i*4+3,point.x,point.y-r,point.z);
      if(i===samples) pos.needsUpdate=true;
    }
  }
  if(hog) {
    const offset=burstOffset(t);
    const y=getElevationAt(x+dx*offset,z+dz*offset)-root.position.y;
    aim.set(0,y,offset);
    point.set(0,-.32,8.28).multiplyScalar(scale).applyQuaternion(plane.quaternion).add(plane.position);
    for(let i=0;i<rounds.length;i++) {
      const ray=rounds[i];
      ray.visible=t>=0 && t<burstSeconds && opacity>0;
      ray.position.copy(point).lerp(aim,i===0 ? 0 : (i-1+(t*17)%1)/3);
      const flash=.5+.5*Math.cos(t*137);
      ray.scale.setScalar((i===0 ? .075+.13*flash : .083)*scale);
      ray.scale.z=i===0 ? (.23+1.25*flash)*scale : 1.72;
      ray.material.opacity=opacity*(i===0 ? .26+.74*flash : .83);
      ray.quaternion.setFromUnitVectors(forward,direction.subVectors(aim,point).normalize());
    }
  } else {
    const fall=(t+.65)/.65;
    pose(sample,false,-.65);
    for(let i=0;i<rounds.length;i++) {
      const bomb=rounds[i];
      bomb.visible=fall>=0 && fall<1;
      bomb.scale.set(.29,.29,1.25).multiplyScalar(scale);
      bomb.position.set(i ? -2.1 : 2.1,-.82,0).multiplyScalar(scale).add(sample.position);
      bomb.position.x*=1-fall;
      bomb.position.z*=1-fall;
      bomb.position.y=THREE.MathUtils.lerp(bomb.position.y,getElevationAt(x,z)-pass.floor,.42*fall+.58*fall*fall);
      bomb.rotation.x=.19+fall*.44;
    }
  }
}
const forward=new THREE.Vector3(0,0,1), direction=new THREE.Vector3();

function removePass(pass) {
  pass.root.removeFromParent();
  for (const mesh of pass.root.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

export function syncFlightScene(renderer,state,getElevationAt) {
  if(!renderer.unitsGroup) return;
  if(!state.pendingStrikes?.length && !renderer._aircraft?.size) return;
  const flights=renderer._aircraft ??= new Map();
  for(const pass of flights.values()) pass.live=false;
  for(const strike of state.pendingStrikes || []) {
    if(strike.flight!=='jet' && strike.flight!=='strafe') continue;
    const t=(state.tick-strike.impactTick)/SIM_TICK_RATE;
    if(!(t>=-3 && t<2.5)) continue;
    let pass=flights.get(strike.id);
    if(!pass || pass.hog!==(strike.flight==='strafe') || pass.faction!==strike.faction ||
        pass.x!==strike.x || pass.z!==strike.z || pass.dx!==strike.dx || pass.dz!==strike.dz) {
      if(pass) removePass(pass);
      flights.set(strike.id,pass=createPass(renderer,strike,getElevationAt));
    }
    pass.live=true;
    animate(renderer,pass,strike,t,getElevationAt);
  }
  for(const [id,pass] of flights) {
    if(!pass.live) {
      removePass(pass);
      flights.delete(id);
    }
  }
}

export function disposeAircraft(renderer) {
  if (!renderer._aircraft) return;
  for(const pass of renderer._aircraft.values()) removePass(pass);
  renderer._aircraft.clear();
}
