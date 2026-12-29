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
    for (const child of nodes) {
      if (child===mesh) {
        // Also refresh the attached skin's inverse bind matrix.
        mesh.updateMatrixWorld(true);
        continue;
      }
      if (changed && child.matrixAutoUpdate) child.updateMatrix();
      child.matrixWorld.multiplyMatrices(child.parent.matrixWorld,child.matrix);
      child.matrixWorldNeedsUpdate=false;
    }
    rig.poseDirty=first=uploaded=false;
  };
  skeleton.update = function() {
    if (uploaded && texture===this.boneTexture) return;
    update.call(this);
    texture=this.boneTexture;
    uploaded=true;
  };
  rig.releaseMatrices=()=>{
    root.updateMatrixWorld=traverse;
    skeleton.update=update;
    rig.releaseMatrices=null;
  };
}
