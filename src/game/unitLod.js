import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { unitPixels, unitTier } from './unitDetail.js';

const identity=new THREE.Matrix4();
const clip=new THREE.Matrix4(), frustum=new THREE.Frustum();
const rootPosition=new THREE.Vector3(), transpose=new THREE.Matrix4();
const localPlane=new THREE.Vector4(), bonePlane=new THREE.Vector4();

// Nonnegative normalized skin weights keep blended vertices inside the
// convex hull of the bone-transformed bind boxes. Reject only if *one*
// plane excludes every box. Only check planes that exclude the root.
function outsideView(rig,bindBox) {
  const pose=rig.batchPose, world=rig.root.matrixWorld;
  if (!pose || !pose.data.length || !bindBox || bindBox.isEmpty()) return false;
  rootPosition.setFromMatrixPosition(world);
  const {min,max}=bindBox;
  for (const plane of frustum.planes) {
    if (plane.distanceToPoint(rootPosition)>=0) continue;
    // Pull the plane back through the instance and bone transforms.
    // This preserves world distances under scale without moving 8 corners.
    const n=plane.normal;
    localPlane.set(n.x,n.y,n.z,plane.constant).applyMatrix4(transpose.copy(world).transpose());
    let outside=true;
    for (let i=0;i<pose.data.length;i+=16) {
      const {x,y,z,w}=bonePlane.copy(localPlane).applyMatrix4(transpose.fromArray(pose.data,i).transpose());
      const farthest=w+x*(x>0?max.x:min.x)+y*(y>0?max.y:min.y)+z*(z>0?max.z:min.z);
      if (!(farthest < -.02)) { outside=false; break; } // float32 margin in metres
    }
    if (outside) return true;
  }
  return false;
}

function compatible(a,b) {
  return Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>
    b[k] && b[k].itemSize===a[k].itemSize && b[k].normalized===a[k].normalized &&
      b[k].array.constructor===a[k].array.constructor);
}

let ready = false;
MeshoptSimplifier.ready?.then(()=>{ready=true;},()=>{});

// The source buffers (including UVs, paint and skin weights) are immutable.
// Only the index buffer belongs to this view. Never mutate the GLTF cache.
function reducedGeometry(source, ratio) {
  const positions = source.attributes.position;
  if (!source.index || positions.isInterleavedBufferAttribute ||
      !(positions.array instanceof Float32Array) || source.index.count<900) return source;
  const target = Math.max(96, Math.floor(source.index.count*ratio/3))*3;
  if (target>=source.index.count) return source;
  const [indices] = MeshoptSimplifier.simplifySloppy(source.index.array,
    positions.array, 3, null, target, .045);
  if (indices.length < 72 || indices.length >= source.index.count) return source;
  const view = new THREE.BufferGeometry();
  for (const [name,attr] of Object.entries(source.attributes)) view.setAttribute(name,attr);
  view.setIndex(new THREE.BufferAttribute(indices,1));
  view.boundingBox = source.boundingBox;
  view.boundingSphere = source.boundingSphere;
  return view;
}

function releaseGeometry(view, source) {
  if (view === source) return;
  for (const name of Object.keys(view.attributes)) view.deleteAttribute(name);
  view.dispose();
}

// One row per instance. The standard skinning chunks still blend all four
// weights. The instance matrix moves the root in world space. Fallback rigs
// supply world-space poses with an identity instance matrix.
function skinMaterial(material, palette, bind) {
  material.customProgramCacheKey = ()=>'squad-palette-1';
  material.onBeforeCompile = shader=>{
    shader.uniforms.squadPalette={value:palette};
    shader.uniforms.bindMatrix={value:bind};
    shader.vertexShader=shader.vertexShader.replace('#include <skinning_pars_vertex>', `
      #define USE_SKINNING
      attribute vec4 skinIndex;
      attribute vec4 skinWeight;
      uniform highp sampler2D squadPalette;
      uniform mat4 bindMatrix;
      const mat4 bindMatrixInverse = mat4(1.0);
      mat4 getBoneMatrix(const in float i) {
        int x = 4 * int(i);
        int y = gl_InstanceID;
        return mat4(texelFetch(squadPalette, ivec2(x, y), 0),
                    texelFetch(squadPalette, ivec2(x+1, y), 0),
                    texelFetch(squadPalette, ivec2(x+2, y), 0),
                    texelFetch(squadPalette, ivec2(x+3, y), 0));
      }`);
  };
  return material;
}

class SquadBatch {
  constructor(group, rig, tier, capacity) {
    const source = rig.mesh;
    this.source = source.geometry;
    this.bindBox=this.source.boundingBox?.clone().applyMatrix4(source.bindMatrix);
    this.shadowOnly=[];
    this.stride = rig.skeleton.bones.length * 16;
    this.data = new Float32Array(this.stride*capacity);
    this.rows=[];
    this.versions=[];
    this.palette = new THREE.DataTexture(this.data,this.stride/4,capacity,THREE.RGBAFormat,THREE.FloatType);
    const material = skinMaterial(source.material.clone(),this.palette,source.bindMatrix);
    // Only unhighlighted soldiers share a draw, including the original
    // faction tint. Selection and hover immediately return to the source.
    material.color.setScalar(1.12);
    material.emissiveIntensity=.002;
    const mesh=this.mesh = new THREE.InstancedMesh(
      tier===0 ? this.source : reducedGeometry(this.source,tier===1 ? .34 : .14), material, capacity);
    mesh.name='Field formation '+rig.faction+' '+tier;
    mesh.castShadow=tier===0 ? source.castShadow : tier===1;
    mesh.receiveShadow=true;
    if (mesh.castShadow) mesh.customDepthMaterial=skinMaterial(
      new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}), this.palette,source.bindMatrix);
    // The shadow cache can move the light after scene.onBeforeRender.
    // Append off-camera casters after the color rows and draw both ranges
    // in every shadow pass, including the uncached fallback.
    mesh.onBeforeShadow=()=>{ mesh.count=this.shadowCount; };
    mesh.onAfterShadow=()=>{ mesh.count=this.colorCount; };
    mesh.frustumCulled=false;
    mesh.count=0;
    mesh.raycast=()=>{};
    group.add(mesh);
  }

  add(rig) {
    const row=this.mesh.count++;
    const pose=rig.batchPose;
    this.mesh.setMatrixAt(row,pose ? rig.root.matrixWorld : identity);
    // Visibility, selection and tier changes compact the instance rows.
    // A matching pose revision alone cannot identify the soldier here.
    if (pose && this.rows[row]===pose.data && this.versions[row]===pose.version) return;
    this.rows[row]=pose?.data;
    this.versions[row]=pose?.version;
    this.dirty=true;
    if (!pose) rig.skeleton.update();
    const matrices=pose ? pose.data : rig.skeleton.boneMatrices;
    const offset=row*this.stride;
    // Three may have padded the source into a square per-rig bone texture.
    if (matrices.length===this.stride) this.data.set(matrices,offset);
    else for (let i=0;i<this.stride;i++) this.data[offset+i]=matrices[i];
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
    releaseGeometry(this.mesh.geometry,this.source);
    this.palette.dispose();
  }
}

export class UnitLod {
  constructor(group) {
    this.group=group;
    this.batches=new Map();
    this.variants=new Map();
  }

  // A streamed template can replace placeholders before the next sim tick.
  // Count capacity across both armies. Later casualty removals never resize.
  rebuild(records) {
    let capacity=0;
    for (const rec of records) capacity+=rec.soldierRigs?.length||0;
    if (capacity>this.capacity || !capacity) this.clear();
    this.capacity=Math.max(this.capacity||0,capacity);
  }

  vehicle(rec, tier) {
    const model=rec.rig?.model;
    if (!model || (model===rec.detailModel && tier===rec.detailTier)) return;
    rec.detailModel=model;
    if (!tier && !rec.detailTier) return;
    model.traverse(mesh=>{
      if (!mesh.isMesh || mesh.isSkinnedMesh || !mesh.geometry.index || mesh.userData.privateModel) return;
      if (mesh.fullLayers!=null) mesh.layers.mask=mesh.fullLayers;
      const base=mesh.fullDetailGeometry??=mesh.geometry;
      if (!tier) {
        mesh.geometry=base;
        mesh.castShadow=mesh.fullShadow ?? mesh.castShadow;
        return;
      }
      mesh.fullShadow??=mesh.castShadow;
      const key=base.uuid+'-'+tier;
      let variant=this.variants.get(key);
      if (!variant) {
        variant={base,geometry:reducedGeometry(base,tier===1 ? .36 : .17)};
        this.variants.set(key,variant);
      }
      mesh.geometry=variant.geometry;
      mesh.castShadow=mesh.fullShadow && /Hull_Armor|Turret_Casting|Turret_Cone|Running_Gear|Wheels_|Chassis/.test(mesh.name);
    });
    if (!tier) return;
    // Only co-moving, equally painted parts share a draw. Leave wheel
    // suspension, recoil, roof MG motion and hull/turret wear independent.
    this.combine(model,/^(Hull_Armor|Hull_Details|Hull_ERA_Skirts|Tracks)$/);
    if (rec.turretObj) this.combine(rec.turretObj,/^Turret_(Casting|Cone|ERA|Weapons_Optics|Optics_Smoke)$/);
  }

  combine(parent, match) {
    const parts=parent.children.filter(o=>o.isMesh && o.visible && match.test(o.name) &&
      o.geometry.index && o.matrix.equals(identity) && !o.geometry.attributes.aWheel);
    if (parts.length<2) return;
    const first=parts[0];
    if (parts.some(o=>o.material.map!==first.material.map ||
        !compatible(o.geometry.attributes,first.geometry.attributes))) return;
    const key=parts.map(o=>o.geometry.id).join('/');
    let variant=this.variants.get(key);
    if (!variant) {
      const geometry=mergeGeometries(parts.map(o=>o.geometry));
      if (!geometry) return;
      variant={geometry,merged:true};
      this.variants.set(key,variant);
    }
    first.geometry=variant.geometry;
    first.castShadow=parts.some(o=>o.castShadow);
    for (const part of parts.slice(1)) {
      // Keep children like Commander_MG visible on their original socket.
      part.fullLayers??=part.layers.mask;
      part.layers.mask=0;
    }
  }

  update(view,camera) {
    if (!ready) return;
    this.rebuild(view._unitRecords.values());
    const cull=!camera.isArrayCamera && this.group.matrixWorld.equals(identity) &&
      view.renderer?.shadowMap?.type!==THREE.VSMShadowMap;
    if (cull) {
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
    }
    for (const batch of this.batches.values()) {
      batch.mesh.count=0;
      batch.shadowOnly.length=0;
    }
    let reduced=false;
    for (const rec of view._unitRecords.values()) {
      if (!rec.root.visible) continue;
      const selected=rec.selected || rec.preview || view.inMenu ||
        view._hoverWorld?.hoverUnitId===rec.id || view.rosterHoverId===rec.id;
      // A standard tank is roughly 3.2 times the scaled height of a soldier.
      const metres=rec.isVehicle?rec.bodyGroup.scale.x*2.75:
        (rec.soldierSlots[0]?.scale.x || 1)*1.82;
      const pixels=unitPixels(camera,rec.displayCenter,view._viewH,metres);
      const tier=selected ? 0 : unitTier(pixels,view.camHeight,rec.detailTier,view._modelQuality?.cadence?.tier);
      if (rec.isVehicle) {
        // Building all new index buffers in a single frame can stall a
        // zoom-out. Keep the higher quality until each vehicle's turn.
        // Zooming in or selecting never waits behind this work.
        if (tier > (rec.detailTier ?? 0) && rec.rig?.model) {
          if (reduced) {
            view._redraw=true;
            continue;
          }
          reduced=true;
        }
        this.vehicle(rec,tier);
      } else if (rec.useSkeletalRig) {
        // Keep the exact index buffer and all bone weights at tactical zoom.
        // Reuse the palette path to avoid allocating hundreds of separate
        // bone textures in one frame when leaving the overview.
        const shared=!selected && (tier>0 || view.camHeight >= 65);
        if (!shared && !rec.sharedDraw) { rec.detailTier=tier; continue; }
        rec.sharedDraw=shared;
        for (const rig of rec.soldierRigs) {
          if (Boolean(rig.batchPose)!==shared) rig.setBatchPose?.(shared);
          if (!shared) {
            rig.mesh.layers.mask=rig.fullLayers??rig.mesh.layers.mask;
            continue;
          }
          rig.fullLayers??=rig.mesh.layers.mask;
          rig.mesh.layers.mask=0;
          if (!rec.bodyGroup.visible || !rig.root.visible || !rig.mesh.visible) continue;
          const key=rig.faction+tier;
          let batch=this.batches.get(key);
          if (!batch) {
            batch=new SquadBatch(this.group,rig,tier,this.capacity);
            this.batches.set(key,batch);
          }
          if (cull && outsideView(rig,batch.bindBox)) {
            if (batch.mesh.castShadow) batch.shadowOnly.push(rig);
          } else batch.add(rig);
        }
      }
      rec.detailTier=tier;
    }
    for (const batch of this.batches.values()) {
      batch.colorCount=batch.mesh.count;
      for (const rig of batch.shadowOnly) batch.add(rig);
      batch.shadowOnly.length=0;
      batch.shadowCount=batch.mesh.count;
      batch.mesh.visible=batch.mesh.count>0;
      if (batch.mesh.visible) batch.mesh.instanceMatrix.needsUpdate=true;
      batch.mesh.count=batch.colorCount;
      if (batch.dirty) batch.palette.needsUpdate=true;
      batch.dirty=false;
    }
  }

  clear() {
    for (const batch of this.batches.values()) batch.dispose();
    this.batches.clear();
  }

  dispose() {
    this.clear();
    for (const v of this.variants.values()) {
      if (v.merged) v.geometry.dispose();
      else releaseGeometry(v.geometry,v.base);
    }
    this.variants.clear();
  }
}
