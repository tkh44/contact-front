const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { GLB_MODELS, MODEL_KITS } = require('./modelLibrary.js');
const { studioModel, STUDIO_ASSETS, INFANTRY_POSES } = require('../studioCatalog.js');
const { CAMERA_PRESETS, measureStudioModel, fitStudioView } = require('../studio3d.js');

test('every GLB and isolated recipe is reachable via the viewer, including alternate paint and poses', () => {
  const seen = new Set();
  assert.equal(new Set(STUDIO_ASSETS.map(a => a.id)).size, STUDIO_ASSETS.length);
  for (const card of STUDIO_ASSETS) {
    assert.ok(card.name && card.category && card.description, card.id);
    for (const faction of card.hasFaction ? ['orelia','severia'] : ['orelia']) {
      for (const pose of card.hasPoses ? (card.poses || INFANTRY_POSES).map(item => item.id) : ['standing']) {
        for (const buildingState of card.hasBuildingState ? ['intact','cutaway1','cutaway2','rubbled'] : ['intact']) {
          const {source} = studioModel({asset:card.id, faction, pose, buildingState});
          assert.equal(source.kind, card.sample ? 'kit' : 'glb');
          assert.equal(source.faction, card.hasFaction ? faction : null);
          if (card.roles) assert.equal(source.id, 'field_' + faction);
          if (source.usage === 'archive') assert.equal(card.category, 'Reference');
          seen.add(source.id);
        }
      }
    }
  }
  assert.deepEqual(seen, new Set([...GLB_MODELS, ...MODEL_KITS.filter(k=>k.preview)].map(m=>m.id)));
  assert.throws(() => studioModel({asset:'missing'}), /Unknown studio model/);
  assert.throws(() => studioModel({asset:'infantry', faction:'orelia', pose:'missing'}), /Missing studio model/);
});

test('studio metrics respect visibility and instance transforms', async () => {
  const { Group, Mesh, InstancedMesh, Matrix4, BoxGeometry } = await import('three');
  const root = new Group(), cube = new BoxGeometry(1,2,3);
  const instances = new InstancedMesh(cube,undefined,2);
  instances.setMatrixAt(0,new Matrix4().makeTranslation(-5,0,0));
  instances.setMatrixAt(1,new Matrix4().makeTranslation(5,0,0));
  const hidden = new Mesh(cube);
  hidden.visible = false;
  hidden.position.z = 100;
  root.add(instances,hidden);
  root.position.set(-22,750,55);
  const {dimensions, triangles} = measureStudioModel(root);
  assert.deepEqual(dimensions,[11,2,3]);
  assert.equal(triangles,24);
  assert.throws(() => measureStudioModel(new Group()), /no visible surfaces/);
});

test('small accessories, asymmetric structures and long spans fit all camera presets on phones and desktop', async () => {
  const { Vector3, PerspectiveCamera, OrthographicCamera } = await import('three');
  const { modelSample } = require('./modelSamples.js');
  const point = new Vector3();
  for (const id of ['round','gristmill','trestle','grove']) {
    const metrics = measureStudioModel(modelSample(id));
    const center = metrics.bounds.getCenter(new Vector3());
    for (const preset of Object.values(CAMERA_PRESETS)) {
      for (const ratio of [.65,2]) {
        const {direction,distance,halfHeight} = fitStudioView(metrics,preset,ratio,34);
        const width = halfHeight*ratio;
        for (const camera of [
          new PerspectiveCamera(34,ratio,.0001,1000),
          new OrthographicCamera(-width,width,halfHeight,-halfHeight,.0001,1000)
        ]) {
          camera.position.copy(direction).multiplyScalar(distance).add(center);
          camera.lookAt(center);
          camera.updateMatrixWorld();
          let extent = 0;
          for (const points of metrics.points) {
            for (let i=0; i<points.length; i+=3) {
              point.fromArray(points,i).project(camera);
              extent = Math.max(extent,Math.abs(point.x),Math.abs(point.y));
            }
          }
          assert.ok(extent >= .8 && extent <= .95,id+' '+preset.label+' '+ratio+' '+extent);
        }
      }
    }
  }
});
