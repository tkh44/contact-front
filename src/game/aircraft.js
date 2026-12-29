import * as THREE from 'three';
import { getElevationAt } from './mapData.js';
import { GUN_PASS } from './airSupport.js';
import { SIM_TICK_RATE } from './simCore.js';

// Local +Z is forward. Build the entire painted airframe as a single mesh.
// Cross-sections describe the changing width and camber along each nacelle.
function airframe(hog, faction) {
  const positions = [], colors = [];
  const paint = new THREE.Color();
  function quad(color, a,b,c,d) {
    paint.setHex(color);
    for (const p of [a,b,c,a,c,d]) {
      positions.push(...p);
      colors.push(paint.r,paint.g,paint.b);
    }
  }
  function hull(color, x,y, sections) {
    let prev;
    for (const [z,w,h=w,dy=0] of sections) {
      const ring = [];
      for (let i=0; i<12; i++) {
        const a = i*Math.PI/6;
        ring.push([x+w*Math.cos(a), y+dy+h*Math.sin(a), z]);
      }
      if (prev) for (let i=0; i<12; i++) {
        const j=(i+1)%12;
        quad(color,prev[i],prev[j],ring[j],ring[i]);
      }
      prev=ring;
    }
  }
  // Two tapered chords, with thickness. Rotate the section for upright fins.
  function panel(color, a,b, thick=.12, fin=false) {
    const chord = ([x,y,z1,z2]) => [[-1,z1],[1,z1],[1,z2],[-1,z2]].map(([s,z]) =>
      fin ? [x+s*thick,y,z] : [x,y+s*thick,z]);
    const p=chord(a), q=chord(b);
    quad(color,...p);
    quad(color,...q);
    for(let i=0;i<4;i++) quad(color,p[i],q[i],q[(i+1)%4],p[(i+1)%4]);
  }
  const skin=hog ? 0x84938c : 0x8999a6, light=hog ? 0xb4bbb0 : 0xbdc9d1;
  const camo=hog ? 0x465954 : 0x485963, steel=0x323938, dark=0x11181c;
  const stripe=faction==='severia' ? 0xc14428 : 0xe6b342;
  if (hog) {
    hull(skin,0,0,[[-8,0,0,.55],[-7,.43,.51,.5],[-2,.85,1],[3,.94,1.12],[6.8,.76,.88],[7.7,.38,.42,-.15],[7.8,0]]);
    hull(steel,0,-.32,[[7.45,.2],[8.28,.19],[8.28,0]]);
  } else {
    hull(skin,0,0,[[-7,0],[-6,1.1,.45],[-3,1.6,.87],[.7,1.5,.93],[4,.83,.84],[6.8,.59,.57],[9,0,0,-.2]]);
    hull(camo,0,0,[[6.75,.61,.59],[8.98,.03,.03,-.2]]);
  }
  const canopy=hog ? 4.9 : 3.65;
  hull(camo,0,.72,[[canopy-4,.1,.45],[canopy-1,.72,.79],[canopy+1.55,.48,.31]]);
  hull(0x17313c,0,.84,[[canopy-1.55,.46,.37],[canopy-.57,.63,.93],[canopy+.57,.56,.83],[canopy+1.65,.19,.1]]);
  hull(light,0,.84,[[canopy+.36,.6,.9],[canopy+.47,.59,.89]]);
  for (const s of [-1,1]) {
    if (hog) {
      panel(skin,[0,-.24,-2,1.7],[s*4,-.24,-2,1.7],.19);
      panel(light,[s*4,-.24,-2,1.7],[s*8.9,.27,-1.96,.84]);
      panel(camo,[s*4,-.24,-2.05,-1.22],[s*8.86,.27,-2,-1.34],.13);
      panel(stripe,[s*8,.19,-1.99,1.02],[s*8.42,.23,-1.99,.96],.133);
      hull(camo,s*3.5,-.49,[[-2,.05],[.9,.52,.6],[1.81,.41],[2.2,0]]);
      panel(light,[0,.55,-8.06,-6.13],[s*3.38,.55,-8.06,-6.46]);
      panel(camo,[s*3.35,-.13,-8.3,-6.3],[s*3.35,2.64,-8.14,-6.77],.1,true);
      panel(stripe,[s*3.35,2.28,-8.18,-6.68],[s*3.35,2.55,-8.15,-6.73],.11,true);
      panel(camo,[0,.5,-4.9,-2.3],[s*1.94,1,-4.9,-2.3]);
      hull(steel,s*1.92,1.26,[[-5.93,0],[-5.93,.71],[-4.78,.92]]);
      hull(light,s*1.92,1.26,[[-5.19,.83],[-4.42,1],[-2.1,1],[-1.84,.96],[-1.84,.79]]);
      hull(camo,s*1.92,1.26,[[-4.68,.965],[-4.35,1.02],[-4.12,1.02]]);
      hull(steel,s*1.92,1.26,[[-2.29,1.02],[-2.1,1.02]]);
      hull(dark,s*1.92,1.26,[[-2.16,0],[-2.16,.72],[-1.84,.8]]);
      hull(steel,s*1.92,1.26,[[-2.2,.28],[-1.71,.04]]);
    } else {
      panel(skin,[s*.68,0,-3.7,4.29],[s*6.42,.03,-4.46,-2.9],.17);
      panel(camo,[s*1.4,.18,-3.87,-2.37],[s*6.36,.2,-4.49,-3.97],.03);
      panel(camo,[s*1.22,.2,-2.24,1.51],[s*3.45,.2,-1.65,-.29],.036);
      panel(light,[s*1.3,.18,2.22,3.54],[s*6.44,.22,-3.22,-2.86],.036);
      panel(stripe,[s*5.63,.24,-4.36,-1.92],[s*5.97,.24,-4.4,-2.36],.033);
      panel(light,[s*.62,0,-7.97,-4.08],[s*3.87,-.16,-7.76,-6.54]);
      panel(camo,[s*1.31,.42,-7.1,-2.32],[s*2.44,3.25,-7.16,-5.6],.1,true);
      panel(stripe,[s*2.22,2.73,-7.15,-5],[s*2.36,3.08,-7.17,-5.41],.12,true);
      hull(skin,s*.94,-.16,[[-6.44,.77],[-3,.95],[.37,.89],[2.5,.65]]);
      hull(dark,s*.94,-.16,[[2.5,.65],[2.51,0]]);
      hull(steel,s*.94,-.16,[[-7.67,.55],[-6.36,.8]]);
      hull(0xe28950,s*.94,-.16,[[-7.65,.51],[-7.89,0]]);
    }
    for (const x of hog ? [5.18,6.53,8.72] : [3.58,6.4]) {
      const z=hog ? -.15 : x>5 ? -3.5 : -1;
      hull(light,s*x,-.29,[[z-1.38,0],[z-1.38,.145],[z+1.1,.145],[z+1.65,0]]);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors:true,side:THREE.DoubleSide,roughness:.63,metalness:.21,transparent:true
  }));
}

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
    : [[.88,4.2],[6.5,-2.8],[6.5,-4.5],[1.65,-4.1],[3.88,-6.5],[3.88,-7.8]];
  const outline=[[0,hog ? 8 : 9],...half,...half.slice().reverse().map(([x,z])=>[-x,z])];
  const shape=new THREE.Shape(outline.map(([x,z])=>new THREE.Vector2(x,z)));
  const mesh=new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({
    color:0x10151a,side:THREE.DoubleSide,transparent:true,depthWrite:false
  }));
  mesh.userData.outline=mesh.geometry.attributes.position.clone();
  mesh.frustumCulled=false;
  return mesh;
}

function projectShadow(renderer,shadow,plane,root,opacity) {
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

function createPass(renderer,strike) {
  const hog=strike.flight==='strafe';
  const root=new THREE.Group();
  const plane=airframe(hog,strike.faction);
  const shadow=groundShadow(hog);
  const trails=[wake(),wake()];
  const rounds=[];
  for(let i=0;i<(hog?4:2);i++) {
    const round=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),
      hog ? new THREE.MeshBasicMaterial({color:new THREE.Color(4,2,.48)}) :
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
      const y=getElevationAt(x+along*dx-wing*dz,z+along*dz+wing*dx);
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
  const speed=hog ? 72 : 130;
  const turn=t-(hog ? 1.18 : -.28);
  const u=turn/.36;
  const slope=hog ? .25 : .29;
  target.position.set(0, (hog ? 17 : 22)+speed*slope*.36*Math.log(Math.cosh(u)),
    (t+(hog ? -1.35 : .1))*speed);
  const bank=THREE.MathUtils.smoothstep(turn,.05,1.3);
  let pitch=-Math.atan(slope*Math.tanh(u));
  if(hog) {
    const track=THREE.MathUtils.smoothstep(t,-.56,0)*(1-THREE.MathUtils.smoothstep(t,burstSeconds,1.78));
    const lead=burstOffset(Math.min(t,burstSeconds))-target.position.z;
    pitch=THREE.MathUtils.lerp(pitch,Math.atan2(target.position.y,Math.max(35,lead)),track);
  }
  target.rotation.set(pitch,0,.74*bank-.36*THREE.MathUtils.smoothstep(-turn,.7,2));
}

const point=new THREE.Vector3(), aim=new THREE.Vector3(), sample=new THREE.Object3D();
function animate(renderer,pass,strike,t) {
  const {root,plane,trails,rounds,hog}=pass;
  const {x,z,dx,dz}=strike;
  root.position.set(x,pass.floor,z);
  root.rotation.y=Math.atan2(dx,dz);
  const scale=1+.85*THREE.MathUtils.smoothstep(renderer.camHeight ?? 100,140,670);
  plane.scale.setScalar(scale);
  pose(plane,hog,t);
  point.copy(plane.position).applyQuaternion(root.quaternion).add(root.position);
  const range=renderer.activeCamera?.position.distanceTo(point) ?? 100;
  const opacity=THREE.MathUtils.smoothstep(range,13,34)*THREE.MathUtils.smoothstep(t,-3,-2.6)
    *(1-THREE.MathUtils.smoothstep(t,2.05,2.5));
  plane.material.opacity=opacity;
  plane.visible=opacity>0;
  for (const trail of trails) trail.material.opacity=opacity;
  projectShadow(renderer,pass.shadow,plane,root,opacity);
  for(let i=0;i<=samples;i++) {
    const age=i/samples;
    pose(sample,hog,t-age*.46);
    for(let side=0;side<2;side++) {
      const pos=trails[side].geometry.attributes.position;
      point.set((side*2-1)*(hog ? 1.92 : .94),hog ? 1.26 : -.16,hog ? -5.85 : -7.78)
        .multiplyScalar(scale).applyQuaternion(sample.quaternion).add(sample.position);
      const r=(.42+age*1.15)*scale;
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
      ray.scale.setScalar((i===0 ? .29+.35*Math.cos(t*137)**2 : .14)*scale);
      ray.scale.z=i===0 ? 1.24 : 2.9;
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

export function syncAircraft(renderer,state) {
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
      flights.set(strike.id,pass=createPass(renderer,strike));
    }
    pass.live=true;
    animate(renderer,pass,strike,t);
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
