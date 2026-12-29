// Wheel centres in the local +Z-forward coordinate system of the exported
// models. The authored wheels, hubs and suspension form one mesh. Keep
// that draw call and animate its rigid parts in the vertex shader.
import * as THREE from 'three';
import { footprints } from './vehicleSuspension.js';

const axles = {
  cavalry: footprints.cavalry.axles.map(z => [.48,z,.50]),
  btr: footprints.btr.axles.map(z => [.54,z,.55]),
  tank: [2.15,1.29,.46,-.405,-1.22,-2.05].map(z => [.39,z,.34])
    .concat([[.50,-2.84,.346],[.52,2.88,.318]]),
  ifv: [2.08,1.22,.41,-.39,-1.18,-2.06].map(z => [.33,z,.28])
    .concat([[.48,2.76,.336],[.48,-2.82,.323]])
};

export function wheelAxes(geometry, type) {
  if (geometry.hasAttribute('aWheel')) return;
  const p = geometry.attributes.position;
  const wheels = new Float32Array(p.count*4);
  // Inboard struts and suspension links stay fixed. Reject the entire
  // triangle at a boundary so a vertex never pulls a strut out of shape.
  const inner = {cavalry:.76,btr:1.05,tank:1.20,ifv:1.11}[type];
  const idx = geometry.index?.array;
  const fixed = new Uint8Array(p.count);
  for (let i=0; i<(idx?.length ?? p.count); i+=3) {
    const a=idx?.[i] ?? i, b=idx?.[i+1] ?? i+1, c=idx?.[i+2] ?? i+2;
    if (Math.min(Math.abs(p.getX(a)),Math.abs(p.getX(b)),Math.abs(p.getX(c))) < inner) {
      fixed[a]=fixed[b]=fixed[c]=1;
    }
  }
  for (let i=0; i<p.count; i++) {
    if (fixed[i]) continue;
    for (const [y,z,r] of axles[type]) {
      if ((p.getZ(i)-z)**2 + (p.getY(i)-y)**2 > (r+.013)**2) continue;
      wheels[4*i]=y;
      wheels[4*i+1]=z;
      wheels[4*i+2]=1/r;
      // The tracks are rigid. Only independent tires need a travel index.
      if (type==='btr' || type==='cavalry') {
        const axle=footprints[type].axles;
        wheels[4*i+3]=axle.indexOf(z)+(p.getX(i)<0?0:axle.length);
      }
      break;
    }
  }
  geometry.setAttribute('aWheel',new THREE.BufferAttribute(wheels,4));
}

// Both tank exports bake the commander's weapon into the optics mesh.
// Split only the index buffer at the swivel race. Keep UVs, normals, the
// material and the unmodified shared GLTF geometry for every other tank.
const stations = new WeakMap();
function rigRoof(model) {
  const equipment=model.getObjectByName('Turret_Weapons_Optics');
  if (!equipment?.isMesh) return null;
  const geo=equipment.geometry;
  let split=stations.get(geo);
  if (!split) {
    const p=geo.attributes.position, indices=geo.index;
    const fixed=[], gun=[];
    for(let i=0;i<(indices?.count ?? p.count);i+=3) {
      const a=indices?.getX(i) ?? i,b=indices?.getX(i+1) ?? i+1,c=indices?.getX(i+2) ?? i+2;
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3;
      const y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
      const z=(p.getZ(a)+p.getZ(b)+p.getZ(c))/3;
      // Turret-local bounds of kord() in tools/gen_armor.py. Leave the
      // bottom ring fixed, cutting at its horizontal seam at y = 1.028.
      const swivel=x>-.99 && x<-.40 && y>1.028 && z>-.48;
      (swivel?gun:fixed).push(a,b,c);
    }
    if (!gun.length || !fixed.length) return null;
    const part=ids=>{
      const sub=new THREE.BufferGeometry();
      for(const [key,attribute] of Object.entries(geo.attributes)) sub.setAttribute(key,attribute);
      sub.setIndex(ids);
      return sub;
    };
    split={station:part(gun),fixed:part(fixed)};
    stations.set(geo,split);
  }
  equipment.geometry=split.fixed;
  const pivot=new THREE.Group();
  pivot.name='Commander_MG';
  pivot.position.set(-.589,1.028,-.068);
  const mesh=new THREE.Mesh(split.station,equipment.material);
  mesh.castShadow=equipment.castShadow;
  mesh.receiveShadow=equipment.receiveShadow;
  mesh.position.copy(pivot.position).negate();
  pivot.add(mesh);
  equipment.add(pivot);
  return pivot;
}

export function trainRoof(rig, worldYaw, turretYaw, firing=false) {
  if (!rig?.roof) return null;
  rig.roof.rotation.y=Number.isFinite(worldYaw) ? worldYaw-turretYaw : 0;
  return firing ? rig.roof.localToWorld(new THREE.Vector3(0,.251,1.532)) : null;
}

export function rigVehicle(model, type) {
  const wheel = model.getObjectByName(type === 'cavalry' ? 'Wheels_4x4' : type === 'btr' ? 'Wheels_8x8' : 'Running_Gear');
  const travel = { value: 0 };
  const compression={value:new Float32Array(8)};
  if (wheel?.isMesh) {
    wheelAxes(wheel.geometry,type);
    wheel.material.onBeforeCompile = shader => {
      shader.uniforms.uTravel=travel;
      shader.uniforms.uCompression=compression;
      shader.vertexShader = 'attribute vec4 aWheel; uniform float uCompression[8]; uniform float uTravel;\n'+shader.vertexShader
        .replace('#include <beginnormal_vertex>', `
          #include <beginnormal_vertex>
          float spin = uTravel * aWheel.z;
          mat2 turn = mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
          objectNormal.yz = turn * objectNormal.yz;
          #ifdef USE_TANGENT
            objectTangent.yz = turn * objectTangent.yz;
          #endif
        `)
        .replace('#include <begin_vertex>', `
          #include <begin_vertex>
          transformed.yz = aWheel.xy + turn * (transformed.yz - aWheel.xy);
          if (aWheel.z>0.) transformed.y += uCompression[int(aWheel.w)];
        `);
    };
  }
  const gun = model.getObjectByName(type === 'cavalry' ? 'Heavy_MG' : type === 'tank' ? 'Cannon_125mm' : 'Autocannon_30mm');
  const muzzle = new THREE.Vector3();
  if (gun) {
    // The 125 mm tube is offset from its pivot by the turret translation.
    // Use the actual muzzle for both flash and tracer at all tactical scales.
    gun.geometry.computeBoundingBox();
    const box = gun.geometry.boundingBox;
    muzzle.set(0,type==='cavalry' ? .25 : (box.max.y+box.min.y)*.5,box.max.z);
  }
  return { model, type, compression: (type==='btr' || type==='cavalry') ? compression : null, travel, gun, roof:type==='tank'?rigRoof(model):null, rest:gun?.position.z, muzzle, recoil:0, tank:type==='tank', x:null, z:null, dustDistance:0 };
}

export function fireGun(rig) {
  if (!rig?.gun) return;
  rig.recoil = rig.tank ? .53 : .19;
  return rig.gun.localToWorld(rig.muzzle.clone());
}

// Use visual displacement, not wall time. The wheels follow braking,
// reversing and sub-tick interpolation and do not turn on track changes
// caused by fog, camera cuts, paused deployment or redeployment.
export function moveVehicle(rig, pos, yaw, dt, scale) {
  const distance = rig.x === null ? 0 : (pos.x-rig.x)*Math.sin(yaw) + (pos.z-rig.z)*Math.cos(yaw);
  rig.x=pos.x;
  rig.z=pos.z;
  if (!dt || Math.abs(distance)>4) return 0;
  rig.travel.value += distance / (rig.model.scale.x * scale);
  if (rig.recoil > 0) {
    const duration = rig.tank ? .53 : .19;
    rig.recoil = Math.max(0,rig.recoil-dt);
    const t = 1 - rig.recoil/duration;
    const kick = t < .14 ? 1-(1-t/.14)**2 : 1-THREE.MathUtils.smoothstep(t,.14,1);
    rig.gun.position.z = rig.rest - (rig.tank ? .36 : rig.gun.name==='Heavy_MG' ? .025 : .104)*kick;
  }
  return distance;
}

// One fixed pool of camera-facing dust billboards for the entire battle.
// Old puffs remain where the wheels passed. Their growth and drift are in
// simulation seconds so a pause freezes the whole wake.
export function vehicleDust(group, capacity=96) {
  const plane = new THREE.PlaneGeometry(1,1);
  const material = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`
      varying vec2 vUv;
      varying vec4 vTint;
      attribute vec4 tint;
      void main() {
        vUv=uv;
        vTint=tint;
        vec4 p=modelViewMatrix*instanceMatrix[3];
        p.xy+=position.xy*instanceMatrix[0][0];
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 vUv;
      varying vec4 vTint;
      void main() {
        vec2 p=vUv*2.-1.;
        float a=1.-smoothstep(.09,1.,dot(p,p));
        float curl=sin(p.y*7.4+sin(p.x*6.3))*sin(p.x*8.4+sin(p.y*5.));
        gl_FragColor=vec4(vTint.rgb,vTint.a*a*(.84+.16*curl));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  tint.setUsage(THREE.DynamicDrawUsage);
  plane.setAttribute('tint',tint);
  const mesh = new THREE.InstancedMesh(plane,material,capacity);
  mesh.name='Road dust';
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count=0;
  group.add(mesh);
  const puffs=Array.from({length:capacity},()=>({life:0}));
  const matrix=new THREE.Matrix4();
  let head=0;
  return {
    mesh,
    add(pos,yaw,distance,terrain,scale) {
      if (!distance || terrain==='water' || terrain==='ford' || terrain==='bridge') return;
      const hard=terrain==='asphalt' || terrain==='urban' || terrain==='cobblestone';
      const mud=terrain==='mud_road';
      for (const side of [-1,1]) {
        const p=puffs[head];
        head=(head+1)%capacity;
        const width=side*(1.1+.42*Math.random())*scale;
        const behind=-2.74*Math.sign(distance)*scale;
        p.x=pos.x+Math.cos(yaw)*width+Math.sin(yaw)*behind;
        p.y=pos.y+.29;
        p.z=pos.z-Math.sin(yaw)*width+Math.cos(yaw)*behind;
        p.drift=side*.45;
        p.life=p.max=(hard ? .79 : 1.36)*(.83+.36*Math.random());
        p.opacity=hard ? .145 : mud ? .28 : .21;
        p.color=hard ? [.32,.31,.28] : mud ? [.30,.20,.105] : [.53,.39,.222];
      }
    },
    update(dt) {
      if (!dt) return;
      let i=0;
      for (const p of puffs) {
        if (p.life<=0 || (p.life-=dt)<=0) continue;
        const age=1-p.life/p.max;
        const size=1.22+age*4.6;
        matrix.makeScale(size,size,size);
        matrix.setPosition(p.x+age*(.85+p.drift),p.y+age*.91,p.z-age*.35);
        mesh.setMatrixAt(i,matrix);
        tint.setXYZW(i,...p.color,p.opacity*(1-age)**1.4);
        i++;
      }
      mesh.count=i;
      if (i) tint.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
    },
    clear() { for(const p of puffs) p.life=0; mesh.count=0; },
    dispose() { group.remove(mesh); mesh.dispose(); material.dispose(); plane.dispose(); }
  };
}
