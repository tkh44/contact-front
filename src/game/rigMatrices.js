// Write straight into the palette, skipping the intermediate Matrix4
// and its copy. Keep the same arithmetic order as Three, including signed zero.
function multiply(out, offset, a, b) {
  for (let i=0; i<16; i+=4) {
    const x=b[i], y=b[i+1], z=b[i+2], w=b[i+3];
    out[offset+i]=a[0]*x + a[4]*y + a[8]*z + a[12]*w;
    out[offset+i+1]=a[1]*x + a[5]*y + a[9]*z + a[13]*w;
    out[offset+i+2]=a[2]*x + a[6]*y + a[10]*z + a[14]*w;
    out[offset+i+3]=a[3]*x + a[7]*y + a[11]*z + a[15]*w;
  }
}

// Batched bodies use a rig-local palette. A skipped animation sample only
// changes the GPU instance transform and the rig's independently drawn kit.
// Keep local matrices separate from Object3D so world queries (e.g. a throw)
// can walk up a bone chain without overwriting the shared animation pose.
function makePose(rig, nodes) {
  const local=new Map(), bones=[], paths=[], sockets=[];
  for (const n of nodes) {
    if (n===rig.mesh) continue;
    const relative=n.parent===rig.root ? n.matrix.elements : n.matrix.clone().elements;
    local.set(n,relative);
    if (n.parent!==rig.root) paths.push(relative,local.get(n.parent),n.matrix.elements);
    if (n.isMesh || n===rig.muzzleAnchor || n===rig.launchTip || n===rig.bones?.handR) {
      sockets.push(n.matrixWorld.elements,relative);
    }
  }
  for (const [i,bone] of rig.skeleton.bones.entries()) {
    bones.push(local.get(bone),rig.skeleton.boneInverses[i].elements);
  }
  const data=new Float32Array(rig.skeleton.bones.length*16);
  return {
    data,
    version:0,
    update(changed) {
      if (changed) {
        for(let i=0;i<paths.length;i+=3) multiply(paths[i],0,paths[i+1],paths[i+2]);
        for(let i=0, offset=0;i<bones.length;i+=2, offset+=16) multiply(data,offset,bones[i],bones[i+1]);
        this.version++;
      }
      const world=rig.root.matrixWorld.elements;
      for(let i=0;i<sockets.length;i+=2) multiply(sockets[i],0,world,sockets[i+1]);
    }
  };
}

// Battle rigs have a fixed hierarchy between creation and disposal. Animation
// may run at 10 Hz while the soldier's position and facing update every frame.
// Keep the original local transforms across those skipped animation samples.
export function trackRigMatrices(rig) {
  const {root, mesh, skeleton} = rig;
  if (!root?.isObject3D || !mesh?.isSkinnedMesh || !skeleton || rig.releaseMatrices) return;
  const nodes = [];
  root.traverse(node=>{if(node!==root) nodes.push(node);});
  // Leave unusual imports with custom world transforms to Three.
  if (mesh.children.length || nodes.some(n=>!n.matrixWorldAutoUpdate ||
      n.isSkinnedMesh && n !== mesh)) return;
  if (skeleton.bones.some((bone,i)=>!bone || !skeleton.boneInverses[i])) return;
  // Resolve the immutable hierarchy only once. Three stores the entries
  // in JS arrays even when a bone texture is created or padded later.
  const transforms = [], joints = [];
  for (const n of nodes) {
    if (n!==mesh) transforms.push(n.matrixWorld.elements, n.parent.matrixWorld.elements, n.matrix.elements);
  }
  for (let i=0; i<skeleton.bones.length; i++) {
    joints.push(skeleton.bones[i].matrixWorld.elements, skeleton.boneInverses[i].elements);
  }
  // Clothing and weapon sockets are fixed in the bone frame. Their world
  // matrices still change when the bone moves, but the local ones do not.
  const animated = nodes.filter(n=>n.isBone || n===rig.weaponHolder || n===rig.sockets?.weapon);
  const previous = root.matrixWorld.clone();
  const traverse = root.updateMatrixWorld, update = skeleton.update;
  let first=true, uploaded=false, texture, pose, pendingWorld=false;
  // Inspection, selection and explicit Three skin queries still expect
  // current world matrices on every joint, even between animation samples.
  function refreshWorld() {
    for (let i=0; i<transforms.length; i+=3) {
      multiply(transforms[i],0,transforms[i+1],transforms[i+2]);
    }
    mesh.updateMatrixWorld(true);
    pendingWorld=false;
  }
  if (mesh.parent===root && skeleton.bones.every(n=>nodes.includes(n))) {
    rig.setBatchPose = enabled=>{
      if (enabled) {
        pose ??= makePose(rig,nodes);
        rig.batchPose=pose;
        pose.update(true);
      } else {
        rig.batchPose=null;
        if (pendingWorld) refreshWorld();
      }
    };
  }
  root.updateMatrixWorld = function() {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);
    else this.matrixWorld.copy(this.matrix);
    this.matrixWorldNeedsUpdate=false;
    const changed=first || rig.poseDirty;
    if (!changed && previous.equals(this.matrixWorld)) return;
    previous.copy(this.matrixWorld);
    if (changed) {
      for (const child of first ? nodes : animated) if (child.matrixAutoUpdate && child!==mesh) {
        child.updateMatrix();
        child.matrixWorldNeedsUpdate=false;
      }
    }
    if (rig.batchPose) {
      pose.update(changed);
      pendingWorld=true;
    } else refreshWorld();
    rig.poseDirty=first=uploaded=false;
  };
  skeleton.update = function() {
    if (pendingWorld) refreshWorld();
    if (uploaded && texture===this.boneTexture) return;
    for (let i=0, offset=0; i<joints.length; i+=2, offset+=16) {
      multiply(this.boneMatrices,offset,joints[i],joints[i+1]);
    }
    if (this.boneTexture) this.boneTexture.needsUpdate=true;
    texture=this.boneTexture;
    uploaded=true;
  };
  rig.releaseMatrices=()=>{
    root.updateMatrixWorld=traverse;
    skeleton.update=update;
    rig.setBatchPose=rig.batchPose=rig.releaseMatrices=null;
  };
}
