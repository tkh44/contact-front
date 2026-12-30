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
  let first=true, uploaded=false, texture;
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
    for (let i=0; i<transforms.length; i+=3) {
      multiply(transforms[i],0,transforms[i+1],transforms[i+2]);
    }
    mesh.updateMatrixWorld(true);
    rig.poseDirty=first=uploaded=false;
  };
  skeleton.update = function() {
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
    rig.releaseMatrices=null;
  };
}
