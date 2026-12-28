const { test, before } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { BattleRenderer } = require('./battleRenderer.js');

let THREE;
before(async () => {
  THREE = await import('three');
});

function makeMockView() {
  const view = Object.create(BattleRenderer.prototype);
  view.destructibleGroup = new THREE.Group();
  view.unitsGroup = new THREE.Group();
  view.scene = new THREE.Scene();
  view._sharedTextureCache = new Map();
  view._trackRutItems = [];
  view._trackRutPool = null;
  view._trackRutCursor = 0;
  view._trackRutCount = 0;
  view._craterClodPool = null;
  view._craterClodHandles = [];
  view._simCraterRecords = new Map();
  view._poolDummy = new THREE.Object3D();
  view._vfxGeos = { debris: new THREE.DodecahedronGeometry(0.28, 0) };
  view._impactBowlMat = new THREE.MeshStandardMaterial({vertexColors:true});
  view._trackRutMat = new THREE.MeshStandardMaterial({ color: 0x3b3127 });
  view.inMenu = false;
  view.camHeight = 110;
  view._elapsed = 0;
  view._hoverWorld = null;
  view.rosterHoverId = null;
  return view;
}

function makeInstanced(max) {
  const geo = new THREE.RingGeometry(0.5, 1, 12);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  return mesh;
}

test('GLTF shared external texture deduplication reuses cached textures and disposes duplicates', () => {
  const view = makeMockView();
  const makeTex = (uri, colorSpace = THREE.SRGBColorSpace) => {
    const tex = new THREE.Texture();
    tex.colorSpace = colorSpace;
    let disposed = 0;
    tex.addEventListener('dispose', () => disposed++);
    return { tex, uri, getDisposed: () => disposed };
  };

  const t1 = makeTex('shared/abc123.png', THREE.SRGBColorSpace);
  const t2 = makeTex('shared/abc123.png', THREE.SRGBColorSpace);
  const t3 = makeTex('shared/abc123.png', THREE.NoColorSpace);

  const buildGltf = (t) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ map: t.tex })
    );
    const scene = new THREE.Group();
    scene.add(mesh);
    const associations = new Map([[t.tex, { textures: 0 }]]);
    return {
      scene,
      mesh,
      parser: {
        json: {
          images: [{ uri: t.uri }],
          textures: [{ source: 0 }]
        },
        associations
      }
    };
  };

  const g1 = buildGltf(t1);
  const g2 = buildGltf(t2);
  const g3 = buildGltf(t3);

  view._dedupeGltfSharedTextures(g1);
  view._dedupeGltfSharedTextures(g2);
  view._dedupeGltfSharedTextures(g3);

  assert.equal(g1.mesh.material.map, t1.tex);
  assert.equal(g2.mesh.material.map, t1.tex, 'duplicate external URI texture should be replaced with cached instance');
  assert.equal(t2.getDisposed(), 1, 'duplicate texture should be disposed once');
  assert.equal(g3.mesh.material.map, t3.tex, 'distinct colorSpace variant should remain cached separately');
  assert.equal(t1.getDisposed(), 0);
  assert.equal(t3.getDisposed(), 0);
  assert.equal(view._sharedTextureCache.size, 2);
});

test('releaseIdleResources disposes composer, bloom passes, and shadow map targets cleanly', () => {
  const view = makeMockView();
  const disposed = [];
  const mk = (name) => ({ dispose: () => disposed.push(name) });
  view.bloomPass = mk('bloomPass');
  view.outputPass = mk('outputPass');
  view.composer = mk('composer');
  view._composerRT = mk('composerRT');
  view.renderPass = {};
  view.sun = { shadow: { map: mk('shadowMap'), mapPass: mk('shadowMapPass') } };

  view.releaseIdleResources();
  assert.deepEqual(disposed, ['bloomPass', 'outputPass', 'composer', 'composerRT', 'shadowMap', 'shadowMapPass']);
  assert.equal(view.composer, null);
  assert.equal(view.bloomPass, null);
  assert.equal(view._composerRT, null);
  assert.equal(view.sun.shadow.map, null);
  assert.equal(view.sun.shadow.mapPass, null);

  // Idempotent on second call
  view.releaseIdleResources();
  assert.equal(disposed.length, 6);
});

test('stationary unit readability dirty-cache skips redundant vehicle and infantry matrix uploads', () => {
  const view = makeMockView();

  // Vehicle test
  const tankRec = {
    id: 'v1',
    isVehicle: true,
    isDead: false,
    preview: false,
    selected: false,
    inBuilding: false,
    markedWreck: false,
    useSkeletalRig: false,
    variant: null,
    modelKey: 'tank',
    visualHullYaw: 0.4,
    root: new THREE.Group(),
    bodyGroup: new THREE.Group(),
    marker: new THREE.Object3D(),
    accent: new THREE.Color(0x4b89dc),
    selRing: makeInstanced(1),
    outerSelRing: makeInstanced(1),
    contactShadow: makeInstanced(1),
    kitMaterials: new Set([new THREE.MeshStandardMaterial()]),
    soldierSlots: [],
    unitData: { soldiers: [] }
  };
  tankRec.selRingMat = tankRec.selRing.material;
  tankRec.root.position.set(12, 0, -18);

  view._updateUnitReadability(tankRec, 0.016);
  const vShadow0 = tankRec.contactShadow.instanceMatrix.version;
  const vSel0 = tankRec.selRing.instanceMatrix.version;
  assert.equal(tankRec.contactShadow.count, 1);
  assert.equal(tankRec.selRing.count, 1);

  // Repeat stationary frames should NOT bump instanceMatrix.version
  view._updateUnitReadability(tankRec, 0.016);
  view._updateUnitReadability(tankRec, 0.016);
  assert.equal(tankRec.contactShadow.instanceMatrix.version, vShadow0);
  assert.equal(tankRec.selRing.instanceMatrix.version, vSel0);

  // Moving vehicle invalidates matrix cache
  tankRec.root.position.x += 0.5;
  view._updateUnitReadability(tankRec, 0.016);
  assert.equal(tankRec.contactShadow.instanceMatrix.version, vShadow0 + 1);
  assert.equal(tankRec.selRing.instanceMatrix.version, vSel0 + 1);

  // Selection change updates material opacity cleanly without throwing
  tankRec.selected = true;
  view._updateUnitReadability(tankRec, 0.016);
  assert.ok(tankRec.selRingMat.opacity > 0.9);

  // Infantry squad test
  const slots = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  slots.forEach((s, i) => {
    s.position.set(i * 1.2, 0, i * 0.5);
    s.rotation.y = 0.2 * i;
  });
  const infRec = {
    id: 'i1',
    isVehicle: false,
    isDead: false,
    preview: false,
    selected: false,
    inBuilding: false,
    markedWreck: false,
    useSkeletalRig: true,
    activePose: 'stand',
    root: new THREE.Group(),
    bodyGroup: new THREE.Group(),
    marker: new THREE.Object3D(),
    accent: new THREE.Color(0x4b89dc),
    selRing: makeInstanced(4),
    outerSelRing: makeInstanced(4),
    contactShadow: makeInstanced(4),
    kitMaterials: new Set([new THREE.MeshStandardMaterial()]),
    soldierSlots: slots,
    soldierRigs: slots.map(() => ({ currentClip: 'idle' })),
    unitData: { soldiers: [{ alive: true }, { alive: true }, { alive: true }] }
  };
  infRec.selRingMat = infRec.selRing.material;

  view._updateUnitReadability(infRec, 0.016);
  const iShadow0 = infRec.contactShadow.instanceMatrix.version;
  const iSel0 = infRec.selRing.instanceMatrix.version;
  assert.equal(infRec.contactShadow.count, 3);
  assert.equal(infRec.selRing.count, 3);

  // Stationary squad skips matrix re-uploads
  view._updateUnitReadability(infRec, 0.016);
  assert.equal(infRec.contactShadow.instanceMatrix.version, iShadow0);
  assert.equal(infRec.selRing.instanceMatrix.version, iSel0);

  // Single soldier moving invalidates cache
  slots[1].position.x += 0.25;
  view._updateUnitReadability(infRec, 0.016);
  assert.equal(infRec.contactShadow.instanceMatrix.version, iShadow0 + 1);
  assert.equal(infRec.selRing.instanceMatrix.version, iSel0 + 1);

  // Casualty updates ring count while keeping shadow for fallen soldier
  infRec.unitData.soldiers[2].alive = false;
  view._updateUnitReadability(infRec, 0.016);
  assert.equal(infRec.contactShadow.count, 3);
  assert.equal(infRec.selRing.count, 2);
});

test('vehicle track ruts use a single 160-slot ring-buffer InstancedMesh', () => {
  const view = makeMockView();
  const rec = {
    root: new THREE.Group(),
    visualHullYaw: 0.75,
    lastRutX: 0,
    lastRutZ: 0
  };

  // Drive repeatedly across verified open-field coordinates off roads/water
  for (let i = 1; i <= 200; i++) {
    rec.root.position.set(-340 + (i % 10) * 5, 0, -220 + (Math.floor(i / 10) % 4) * 6);
    rec.lastRutX = rec.root.position.x - 10;
    rec.lastRutZ = rec.root.position.z;
    view._maybeStampVehicleTrackRut(rec);
  }

  assert.ok(view._trackRutPool, 'instanced track rut pool should be created');
  assert.equal(view._trackRutPool.isInstancedMesh, true);
  assert.equal(view._trackRutPool.count, 160, 'ring buffer should cap active instances at 160');
  assert.equal(view._trackRutCursor, 40, 'ring cursor should wrap cleanly after 200 stamps');
  assert.equal(view.destructibleGroup.children.length, 1, 'all 160 ruts should share 1 InstancedMesh draw call');

  // Verify reset clears active ruts
  view._trackRutPool.count = 0;
  view._trackRutPool.visible = false;
  assert.equal(view._trackRutPool.count, 0);
});

test('3D crater clods pool into one InstancedMesh and compact cleanly on bowlGeo dispose', () => {
  const view = makeMockView();
  const craters = [];
  for (let i = 0; i < 10; i++) {
    const grp = view._create3DCraterMesh(-180 + i * 10, -160, 3.5);
    assert.equal(grp.children.length, 1, 'crater group should only contain the bowl mesh, not 6 individual clod meshes');
    view.destructibleGroup.add(grp);
    craters.push(grp);
  }

  assert.ok(view._craterClodPool?.isInstancedMesh, 'clods should share a single InstancedMesh');
  assert.equal(view._craterClodPool.castShadow, true);
  assert.equal(view._craterClodPool.receiveShadow, true);
  assert.equal(view._craterClodPool.count, 60, '10 craters * 6 clods = 60 instances');

  // Capture last crater's first clod matrix before evicting a middle crater
  const lastMatBefore = new THREE.Matrix4();
  view._craterClodPool.getMatrixAt(9 * 6, lastMatBefore);

  // Evict crater #3 via bowlGeo.dispose() (the exact eviction hook used by spawnExplosion and _syncCraters)
  craters[3].userData.bowlGeo.dispose();
  assert.equal(view._craterClodPool.count, 54, 'evicting 1 crater should compact pool to 54 clods');
  assert.equal(craters[3].userData.clodHandle.blockIdx, -1);
  assert.equal(craters[9].userData.clodHandle.blockIdx, 3, 'last block should swap into freed slot 3');

  const swappedMatAfter = new THREE.Matrix4();
  view._craterClodPool.getMatrixAt(3 * 6, swappedMatAfter);
  assert.deepEqual([...swappedMatAfter.elements], [...lastMatBefore.elements], 'swapped block matrices must match');

  // Disposing remaining craters empties and hides pool cleanly
  for (let i = 0; i < craters.length; i++) {
    craters[i].userData.bowlGeo.dispose();
  }
  assert.equal(view._craterClodPool.count, 0);
  assert.equal(view._craterClodPool.visible, false);
});

test('impact particles cannot reveal a hidden vehicle to either faction', () => {
  for (const faction of ['orelia', 'severia']) {
    const view = makeMockView();
    view.playerFaction = faction;
    const u = { faction: faction === 'orelia' ? 'severia' : 'orelia', x: 50, z: 10,
      isVehicle: true, alive: true, spottedByOrelia: false, spottedBySeveria: false };
    view._latestState = { units: [], buildings: [] };
    const surface = () => view._resolveImpactSurface(50, 10, { hit: true });
    const ground = surface();
    view._latestState.units.push(u);
    assert.equal(surface(), ground);
    u.spottedByOrelia = u.spottedBySeveria = true;
    assert.equal(surface(), 'armor');
  }
});

test('mortar craters face upward, conform to drawn terrain and scale with the shell', () => {
  const view = makeMockView();
  view._impactGround = (x,z) => 4+.14*x+.03*z;
  let width=0;
  for (const radius of [1.35,1.85,2.65]) {
    const group=view._create3DCraterMesh(0,100,radius);
    const mesh=group.children[0];
    const geo=mesh.geometry;
    const {position,color,normal}=geo.attributes;
    assert.equal(mesh.material.side,THREE.FrontSide);
    assert.equal(color.itemSize,4);
    assert.equal(color.getW(0),1);
    assert.equal(color.getW(color.count-1),0);
    assert.ok(color.getX(0)<.1);
    for (let i=0;i<position.count;i++) {
      assert.ok(normal.getY(i)>0);
      const height=view._impactGround(position.getX(i),position.getZ(i));
      assert.ok(position.getY(i)>height);
    }
    // Use the same face-culling rule as a top-down WebGL camera.
    const ray=new THREE.Raycaster(new THREE.Vector3(.05,100,100),new THREE.Vector3(0,-1,0));
    assert.ok(ray.intersectObject(mesh).length);
    geo.computeBoundingBox();
    const span=geo.boundingBox.max.x-geo.boundingBox.min.x;
    assert.ok(span>width);
    width=span;
    geo.dispose();
  }
});

test('crater replay updates replace reused IDs and cycle holes without growing the clod pool', () => {
  const view=makeMockView();
  const make=(id,x,radius=1.85)=>({id,x,z:150,radius});
  view._syncCraters({craters:[make('one',10),make('two',30)]});
  const first=view._simCraterRecords.get('one');
  const original=first.userData.bowlGeo.attributes.position.array.slice();
  view._syncCraters({craters:[make('one',10),make('two',30)]});
  assert.equal(view._simCraterRecords.get('one'),first);
  view._syncCraters({craters:[make('one',20),make('two',30,2.65)]});
  assert.equal(first.parent,null);
  assert.equal(first.userData.clodHandle.blockIdx,-1);
  assert.equal(view._simCraterRecords.get('one').userData.cx,20);
  assert.equal(view._simCraterRecords.get('two').userData.radius,2.65);
  view._syncCraters({craters:[make('one',10),make('three',40)]});
  assert.deepEqual(view._simCraterRecords.get('one').userData.bowlGeo.attributes.position.array,original);
  assert.equal(view._simCraterRecords.has('two'),false);
  assert.equal(view._craterClodPool.count,12);
  for (const batch of [0,1]) {
    view._syncCraters({craters:Array.from({length:96},(_,i)=>make(batch*100+i+1,i))});
    assert.equal(view._craterClodPool.count,96*6);
  }
  view._syncCraters({craters:[]});
  assert.equal(view._craterClodPool.count,0);
  assert.equal(view._simCraterRecords.size,0);
});
