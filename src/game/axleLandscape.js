import { addWorkshop } from './neighborhoods.js';
import * as THREE from 'three';
import { projectedDriver } from './convoyPanel.js';
import { westRoute, eastRoute, buildings, props } from './axleData.js';
import { getGroundElevationAt as ground, getTerrainTypeAt } from './mapData.js';
import { nearEarthwork, EARTHWORKS } from './earthworks.js';
import { parcels } from './farmland.js';

// Short chevrons follow road grade even when the camera is low. Only
// highlight dispatched routes, and leave the road clear for order previews.
export function drawConvoyRoad(ctx,view,state) {
  if (view.inMenu || view.targetingMode || view.camHeight<42) return;
  const trucks=state.units.filter(u=>u.isConvoy && u.alive).map(u=>projectedDriver(u,view.plannedOrders||[]));
  const project=(x,z)=>view.worldToScreen(x,ground(x,z)+.18,z);
  ctx.save();
  ctx.lineJoin='round';
  for (const [name,route] of [['west',westRoute],['east',eastRoute]]) {
    const active=trucks.some(u=>u.route===name);
    for(let i=name==='west'?1:3;i<route.length;i++) {
      const a=route[i-1], b=route[i], dx=b.x-a.x, dz=b.z-a.z;
      const n=Math.max(1,Math.floor(Math.hypot(dx,dz)/30));
      ctx.strokeStyle=(active || (i<=2 && trucks.some(u=>u.route)))?'#abffdbbb':'#fff4c964';
      for(let j=0;j<n;j++){
        const f=(j+.5)/n;
        const x=a.x+f*dx, z=a.z+f*dz;
        const p=project(x,z), q=project(x+dx*.04,z+dz*.04);
        if (!p.visible || !q.visible) continue;
        ctx.save();
        ctx.translate(p.x,p.y);
        ctx.rotate(Math.atan2(q.y-p.y,q.x-p.x));
        ctx.lineWidth=2;
        ctx.beginPath(); ctx.moveTo(-3,-5); ctx.lineTo(2,0);ctx.lineTo(-3,5);ctx.stroke();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

// Build a compact stain mask once in map metres. It occupies the bank
// attribute on this dry map, so there is no additional texture or sampler.
export function blastMask({minX,minZ,width,depth}) {
  const data=new Float32Array(width*depth);
  const stain=(x,z,w,h,k)=>{
    for(let v=Math.floor(z-h);v<=z+h;v++) for(let u=Math.floor(x-w);u<=x+w;u++){
      if (u<minX || v<minZ || u>=minX+width || v>=minZ+depth) continue;
      const d=((u-x)/w)**2+((v-z)/h)**2;
      if (d>=1) continue;
      const i=(v-minZ)*width+u-minX;
      data[i]=Math.max(data[i],k*(1-d));
    }
  };
  for(const p of props) if (p.kind==='wreck_truck') {
    stain(p.x,p.z,10,8,.91);
    stain(p.x-6,p.z-3,11,5,.72);
  }
  for(const b of buildings) if (b.state==='rubbled') {
    stain(b.x,b.z,22,17,.89);
    stain(b.x-12,b.z-4,17,11,.72);
  }
  for(const c of EARTHWORKS) if (c.kind==='crater') {
    stain(c.x,c.z,c.rx*2.35,c.rz*2.4,.95);
    stain(c.x-c.rx,c.z-c.rz*.6,c.rx*2.45,c.rz*1.88,.64);
  }
  return (x,z)=>data[(Math.round(z)-minZ)*width+Math.round(x)-minX] || 0;
}

// Use single-sided leaf triangles and a tilted composite head. The underside
// shows through at steep camera angles, so the leaves need both faces.
function addSunflowers(parent,rand) {
  const pos=[],colors=[],tint=new THREE.Color();
  function tri(a,b,c,hex) {
    pos.push(...a,...b,...c);
    tint.setHex(hex);
    for(let i=0;i<3;i++) colors.push(tint.r,tint.g,tint.b);
  }
  tri([-.055,-.09,0],[.055,-.09,0],[.12,1.72,0],0x787327);
  tri([0,.03,-.05],[0,.03,.05],[.12,1.72,0],0x617424);
  for(let i=0;i<5;i++){
    const y=.46+i*.203, a=i*2.45;
    const tip=[.46*Math.sin(a),y+.1,.46*Math.cos(a)];
    const left=[tip[0]*.56-.155*Math.cos(a),y+.18,tip[2]*.55+.155*Math.sin(a)];
    const right=[tip[0]*.56+.155*Math.cos(a),y+.22,tip[2]*.55-.155*Math.sin(a)];
    tri([.04,y,0],left,right,0x657725);
    tri(left,right,tip,0x899426);
  }
  const face=(i,r)=>[.11+r*Math.cos(i*Math.PI/4),1.68+r*.76*Math.sin(i*Math.PI/4),-r*.65*Math.sin(i*Math.PI/4)];
  for(let i=0;i<8;i++) {
    tri(face(i,.235),face(i+1,.235),[.11,1.68,0],i%2 ? 0xffbb09:0xf8a713);
    tri(face(i,.126),face(i+1,.126),[.11,1.71,.079],0x57351a);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const dummy=new THREE.Object3D();
  for(const [cx,cz,w,h,a,crop] of parcels) {
    if(crop!==3) continue;
    const matrices=[];
    for(let u=-w*.46;u<w*.46;u+=1.67) for(let v=-h*.46;v<h*.46;v+=1.12){
      if(rand()<.26) continue;
      const x=cx+u*Math.cos(a)-v*Math.sin(a)+rand()*.37;
      const z=cz+u*Math.sin(a)+v*Math.cos(a)+rand()*.39;
      if(getTerrainTypeAt(x,z)!=='field' || nearEarthwork(x,z,2) ||
        buildings.some(b=>Math.abs(b.x-x)<b.width*.5+1 && Math.abs(b.z-z)<b.depth*.5+1)) continue;
      dummy.position.set(x,ground(x,z),z);
      dummy.rotation.set(0,.52+rand()*.72,(rand()-.5)*.28);
      dummy.scale.setScalar(.68+rand()*.38);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
    }
    const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);
    mesh.name='Sunflowers';
    mesh.receiveShadow=true;
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
}

// Pre-existing fires are landmark effects only. Their warm, narrow soot
// columns read differently from the white tactical smoke screens.
function addFires(root) {
  const sites=[...props.filter(p=>p.kind==='wreck_truck' && p.x%2===0),
    ...buildings.filter(b=>b.state==='rubbled' && (b.x>0 || b.id==='bldg_choir'))];
  const time={value:0};
  const material=new THREE.ShaderMaterial({
    uniforms:{tick:time},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float tick;
      attribute vec3 variation;
      varying vec2 local;
      varying float heat;
      varying float phase;
      void main(){
        local=uv*2.-1.;
        float seed=variation.x;
        float age=fract(variation.y+tick*.114);
        float size=variation.z;
        phase=seed+tick*.83-age*2.;
        heat=age;
        vec3 p=instanceMatrix[3].xyz;
        p.x-=size*(age*age*21.+sin(age*8.+seed)*age*2.);
        p.y+=size*(age*23.+1.6);
        p.z+=size*(age*6.+sin(age*7.+phase)*age*2.);
        vec4 v=modelViewMatrix*vec4(p,1.);
        v.xy+=position.xy*size*(4.5+age*15.);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 local;
      varying float heat;
      varying float phase;
      float wobble(vec2 p){
        return sin(p.x*5.+sin(p.y*7.2+phase))*cos(4.2*p.y+phase+sin(9.*p.x));
      }
      void main(){
        vec2 p=local;
        float turbulence=wobble(p)+.46*wobble(p*2.57);
        float cloud=1.-smoothstep(.015,.94,dot(p,p)+turbulence*.215);
        float alpha=cloud*min(1.,heat*27.)*(1.-heat)*.55;
        vec3 carbon=mix(vec3(.019,.016,.015),vec3(.22,.198,.179),heat+.18*turbulence);
        float glow=(1.-smoothstep(.03,.16,heat))*cloud;
        gl_FragColor=vec4(carbon+vec3(1.84,.34,.04)*glow,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const count=sites.length*13, geo=new THREE.PlaneGeometry(1,1);
  const attr=new THREE.InstancedBufferAttribute(new Float32Array(3*count),3);
  geo.setAttribute('variation',attr);
  const mesh=new THREE.InstancedMesh(geo,material,count);
  const matrix=new THREE.Matrix4();
  sites.forEach(({x,z,kind},n)=>{
    matrix.makeTranslation(x,ground(x,z)+.4,z);
    for(let i=0;i<13;i++){
      const k=n*13+i;
      mesh.setMatrixAt(k,matrix);
      attr.setXYZ(k,n*1.72,i/13+.17*n,kind==='house'?1.31:.79);
    }
  });
  mesh.name='Parish fires';
  mesh.frustumCulled=false;
  root.add(mesh);
  return time;
}
// Shell-stripped orchard trees and broken joists clustered on the edge of
// already-ruined plots. One instanced batch keeps the through roads clear.
function burntOrchards(parent,rand) {
  const parts=[];
  const basis=new THREE.Object3D();
  const up=new THREE.Vector3(0,1,0);
  const pole=(a,b,r,c)=>{
    const axis=b.clone().sub(a);
    basis.position.lerpVectors(a,b,.5);
    basis.scale.set(r,axis.length,r);
    basis.quaternion.setFromUnitVectors(up,axis.normalize());
    basis.updateMatrix();
    parts.push([basis.matrix.clone(),new THREE.Color(c)]);
  };
  for(const b of buildings.filter(b=>b.state==='rubbled')){
    for(const s of [-1,1]){
      const x=b.x+s*(b.width*.5+2.2), z=b.z+(rand()-.5)*b.depth;
      if(getTerrainTypeAt(x,z)==='asphalt' || nearEarthwork(x,z,1)) continue;
      const base=new THREE.Vector3(x,ground(x,z)-.26,z);
      const top=base.clone().add(new THREE.Vector3(rand()*1.5-.75,3.8+rand()*3.5,rand()-.5));
      pole(base,top,.26,0x3b332b);
      for(let n=0;n<6;n++){
        const a=rand()*Math.PI*2;
        const start=base.clone().lerp(top,.4+.58*rand());
        const end=start.clone().add(new THREE.Vector3(Math.sin(a)*1.38,.65+1.2*rand(),Math.cos(a)*1.4));
        pole(start,end,.13,0x43362c);
        if(n%2) pole(end,end.clone().add(new THREE.Vector3(Math.sin(a+.8),.9,Math.cos(a+.8))),.076,0x302e28);
      }
    }
  }
  const mesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(.41,1,1,6),
    new THREE.MeshLambertMaterial(),parts.length);
  parts.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.name='Burned fruit trees';
  parent.add(mesh);
}

export function addAxleLandscape(group) {
  let seed=53927;
  const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const root=new THREE.Group(), flowers=new THREE.Group();
  root.name='St. Anne parish';
  group.add(root);
  root.add(flowers);
  addWorkshop(root,'freight',ground);
  addSunflowers(flowers,rand);
  burntOrchards(root,rand);
  const time=addFires(root);
  return {
    update(t,height) { time.value=t; flowers.visible=height<190; },
    dispose() {
      const resources=new Set();
      root.traverse(o=>{if(o.isMesh){o.dispose?.();resources.add(o.geometry);resources.add(o.material);}});
      resources.forEach(r=>r.dispose());
      group.remove(root);
    }
  };
}
