import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep the GLB's contact surfaces and supports fixed. Only the unsupported
// outer sacks settle, and only cargo above the truck deck buckles.
function damagedMesh(source, variant, sacks) {
  const mesh = source.clone(false);
  const geometry = mesh.geometry = source.geometry.clone();
  const {position, color} = geometry.attributes;
  const side = variant & 1 ? 1 : -1;
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (sacks) {
      if (y <= .22 || side*x <= 1.15) continue;
      const slump = THREE.MathUtils.smoothstep(side*x,1.15,1.8) * (variant < 2 ? .32 : .61);
      const drop = (y-.22)*slump;
      position.setXYZ(i,x,y-drop,z+drop*.16);
    } else {
      if (y <= 1.03) continue;
      const rear = THREE.MathUtils.smoothstep(-z,.25,2.8);
      const crush = (.22+.15*variant)*(.55+.2*side*x+.25*rear);
      const drop = (y-1.03)*crush;
      position.setXYZ(i,x*(1-.23*drop),y-drop,z);
      const soot = 1-.83*crush;
      color.setXYZ(i,color.getX(i)*soot,color.getY(i)*soot,color.getZ(i)*soot);
    }
  }
  geometry.computeVertexNormals();
  geometry.computeTangents();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return mesh;
}

// Match the GLB's open-front parapet, offset high stack and draped net.
// Bake colours into one indexed mesh shared by every overview placement.
function ammoOverview() {
  const parts = [];
  function block(x,y,z,w,h,d,hex,tilt=0) {
    const part = new THREE.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z);
    const tint = new THREE.Color(hex);
    const colors = new THREE.BufferAttribute(new Float32Array(part.attributes.position.count*3),3);
    for (let i=0; i<colors.count; i++) colors.setXYZ(i,tint.r,tint.g,tint.b);
    part.setAttribute('color',colors);
    parts.push(part);
  }
  for (const side of [-1,1]) {
    block(side*1.21,.23,.13,.58,.46,2.37,0x948364);
    block(side*1.21,.47,.04,.46,.1,2.1,0xa08d6a);
  }
  block(0,.25,-1.08,2.95,.5,.59,0x8b795a);
  block(0,.08,.07,1.98,.16,1.7,0x604936);
  block(-.48,.76,-.36,.98,1.22,.81,0x826342);
  block(.49,.61,-.36,.93,.92,.8,0x505238);
  block(0,.38,.47,1.85,.46,.75,0x686540);
  for (const x of [-.69,-.23,.23,.69]) block(x,.39,.47,.062,.48,.77,0x393b2f);
  block(-.45,1.31,-.53,1.33,.09,.81,0x555b39,-.11);
  block(-.45,.88,-1.11,1.33,.09,.93,0x484d32,-1.13);
  const mesh = new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.94
  }));
  mesh.name = 'Ammo_Overview';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const detail = new WeakMap();

export function dressProp(group,clone,p,cache) {
  if (p.kind === 'crates') {
    if (!cache.has('ammo-far')) cache.set('ammo-far',ammoOverview());
    const far = cache.get('ammo-far').clone();
    far.visible = false;
    group.add(far);
    detail.set(group,{near:clone,far});
    return;
  }
  const sacks = p.kind === 'sandbags';
  if (!sacks && p.kind !== 'wreck_truck') return;
  const source = clone.getObjectByName(sacks ? 'cover_sandbags_jute' : 'Flatbed_Cargo');
  if (!source?.isMesh) return;

  // Placement, independent of load order. Four buffers per model at most.
  const hash = Math.imul(Math.round(p.x*100),73856093) ^ Math.imul(Math.round(p.z*100),19349663);
  const variant = (hash >>> 13) & 3;
  const key = p.kind+'-'+variant;
  if (!cache.has(key)) cache.set(key,damagedMesh(source,variant,sacks));
  source.geometry = cache.get(key).geometry;
}

export function updatePropDetail(group,camHeight) {
  const lod = detail.get(group);
  if (!lod) return;
  // Hysteresis keeps the stack steady while zooming around the transition.
  const overview = camHeight > (lod.far.visible ? 140 : 155);
  lod.near.visible = !overview;
  lod.far.visible = overview;
}
