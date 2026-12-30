const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('./runSimCli.js');
globalThis.self??=globalThis;
globalThis.createImageBitmap??=async()=>({width:1024,height:1024,close(){}});
const {GLTFLoader}=require('three/addons/loaders/GLTFLoader.js');
const {createSoldierRig,updateSoldierRig,extractSoldierRigTemplate,disposeSoldierRig}=require('./soldierRig.js');
const {trackRigMatrices}=require('./rigMatrices.js');

for (const faction of ['orelia','severia']) test(faction+' retained matrices exactly match animated bones, weapons and uniforms',async()=>{
  const {Group}=await import('three');
  const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models/field_'+faction+'.glb'));
  const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const template=extractSoldierRigTemplate(gltf,faction);
  for (const role of ['rifle','atgm']) {
    const normal=createSoldierRig(template,faction,role),cached=createSoldierRig(template,faction,role);
    const scene=new Group();
    scene.add(normal.root,cached.root);
    trackRigMatrices(cached);
    assert.ok(cached.releaseMatrices,cached.root.type+' '+cached.mesh.children.length);
    for(let frame=0;frame<90;frame++) {
      const move=frame>=10 && frame<36;
      if(frame===66) scene.rotation.y=.45;
      for(const rig of [normal,cached]){
        if(move) {
          rig.root.position.x+=.03;
          rig.root.rotation.y+=.015;
        }
        updateSoldierRig(rig,{dt:frame===11?0:1/60,camHeight:frame<60?300:40,stance:move?'walk':'idle',
          speed:move?2:0,firing:frame===20,aimYaw:.4,alive:frame<68});
      }
      scene.updateMatrixWorld(true);
      for(const rig of [normal,cached]) rig.skeleton.update();
      assert.deepEqual(cached.skeleton.boneMatrices,normal.skeleton.boneMatrices);
      assert.deepEqual(cached.mesh.bindMatrixInverse.elements,normal.mesh.bindMatrixInverse.elements);
      assert.deepEqual(cached.muzzleAnchor.matrixWorld.elements,normal.muzzleAnchor.matrixWorld.elements);
    }
    for(const rig of [normal,cached]) disposeSoldierRig(rig);
  }
});

for (const faction of ['orelia','severia']) test(faction+' optimized clips preserve every joint, socket and muzzle through blends',async t=>{
  const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models/field_'+faction+'.glb'));
  const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const template=extractSoldierRigTemplate(gltf,faction);
  const original={...template,clipMap:new Map(gltf.animations.map(clip=>[clip.name,clip]))};
  const names=['idle','walk','sprint','crouch_idle','crouch_aim','crawl','pinned_duck','idle','death'];
  let maxError=0;
  for (const [name,clip] of template.clipMap) {
    assert.ok(clip.tracks.length < original.clipMap.get(name).tracks.length);
    assert.ok(clip.tracks.some(track=>track.name==='hips.position'));
    assert.ok(clip.tracks.some(track=>track.name==='weapon_mount.position'));
  }
  for(const role of ['rifle','gunner','atgm']) {
    const pair=[createSoldierRig(original,faction,role),createSoldierRig(template,faction,role)];
    trackRigMatrices(pair[1]);
    const matrices=pair.map(rig=>{
      const world=[];
      rig.root.traverse(node=>world.push(node.matrixWorld.elements));
      return world;
    });
    for (let frame=0;frame<30*names.length;frame++) {
      const stance=names[Math.floor(frame/30)];
      for (const rig of pair) {
        rig.root.position.set(frame*.03,-.9,72);
        rig.root.scale.setScalar(2.3);
        rig.root.rotation.y=frame*.007;
        updateSoldierRig(rig,{dt:1/60,camHeight:45,stance,lean:.015,aimYaw:.58,
          speed:stance==='walk'?2:stance==='sprint'?4:0,braced:frame<20,firing:frame===4,
          reloadProgress:(frame%30)/30,alive:stance!=='death'});
        rig.root.updateMatrixWorld(true);
        if(frame===16) rig.skeleton.computeBoneTexture();
        rig.skeleton.update();
      }
      for(let i=0;i<matrices[0].length;i++) {
        for(let j=0;j<16;j++) maxError=Math.max(maxError,Math.abs(matrices[0][i][j]-matrices[1][i][j]));
      }
      const [a,b]=pair.map(rig=>rig.skeleton.boneMatrices);
      for(let i=0;i<a.length;i++) maxError=Math.max(maxError,Math.abs(a[i]-b[i]));
    }
    for(const rig of pair) disposeSoldierRig(rig);
  }
  t.diagnostic('Maximum matrix entry difference '+maxError);
  assert.ok(maxError<=.00002);
});

for (const faction of ['orelia','severia']) test(faction+' local palette tracks movement between pose samples and returns to inspection',async t=>{
  const {Group,Matrix4,OrthographicCamera,Vector3}=await import('three');
  const {MeshoptSimplifier}=require('three/addons/libs/meshopt_simplifier.module.js');
  const {UnitLod}=require('./unitLod.js');
  await MeshoptSimplifier.ready;
  const data=fs.readFileSync(path.resolve(__dirname,'../../assets/models/field_'+faction+'.glb'));
  const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'');
  const template=extractSoldierRigTemplate(gltf,faction);
  const camera=new OrthographicCamera(-100,100,100,-100,1,600);
  const scene=new Group(), group=new Group(), lod=new UnitLod(scene);
  scene.add(group);
  const records=new Map(), view={camHeight:300,_viewH:960,_unitRecords:records};
  const product=new Matrix4(),instance=new Matrix4();
  let maxDelta=0;
  const compare=(a,b)=>{
    for (let i=0;i<16;i++) maxDelta=Math.max(maxDelta,Math.abs(a[i]-b[i]));
  };
  for (const role of ['rifle','atgm']) {
    const normal=createSoldierRig(template,faction,role), rig=createSoldierRig(template,faction,role);
    trackRigMatrices(rig);
    group.add(normal.root,rig.root);
    const rec={id:'one',root:group,bodyGroup:group,displayCenter:new Vector3(),useSkeletalRig:true,
      soldierSlots:[rig.root],soldierRigs:[rig]};
    records.set(rec.id,rec);
    let reused=0;
    for(let f=0;f<94;f++) {
      rec.selected=f>=42 && f<45;
      view.camHeight=f>=75?33:300;
      group.rotation.y=.025*f;
      group.position.set(.31*f,.02*f,-16);
      for(const r of [normal,rig]) {
        r.root.scale.setScalar(1.5+.004*f);
        r.root.rotation.y=-.11*f;
        updateSoldierRig(r,{dt:1/60,camHeight:view.camHeight,speed:f>18?2:0,aimYaw:.5,firing:f===31});
      }
      scene.updateMatrixWorld(true);
      const batch=lod.batches.get(faction+'2'), version=batch?.palette.version;
      lod.update(view,camera);
      normal.skeleton.update();
      for(let j=0;j<rig.kitMeshes.length;j++)
        compare(normal.kitMeshes[j].matrixWorld.elements,rig.kitMeshes[j].matrixWorld.elements);
      compare(normal.muzzleAnchor.matrixWorld.elements,rig.muzzleAnchor.matrixWorld.elements);
      if(rig.launchTip) compare(normal.launchTip.matrixWorld.elements,rig.launchTip.matrixWorld.elements);
      if (rec.selected || view.camHeight===33) {
        assert.ok(!rig.batchPose);
        rig.skeleton.update();
        assert.deepEqual(rig.skeleton.boneMatrices,normal.skeleton.boneMatrices);
      } else {
        assert.ok(rig.batchPose);
        const current=lod.batches.get(faction+'2');
        assert.equal(current.mesh.count,1);
        if (version===current.palette.version) reused++;
        current.mesh.getMatrixAt(0,instance);
        for(let i=0;i<rig.skeleton.bones.length;i++) {
          product.fromArray(current.data,i*16).premultiply(instance);
          compare(product.elements,normal.skeleton.boneMatrices.subarray(i*16,i*16+16));
        }
      }
    }
    assert.ok(reused>30,'unchanged poses must retain palette uploads while moving');
    group.clear();
    for(const r of [normal,rig]) disposeSoldierRig(r);
  }
  lod.dispose();
  t.diagnostic('Maximum world-space matrix error '+maxDelta);
  assert.ok(maxDelta < .00001);
});
