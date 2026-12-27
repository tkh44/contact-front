'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'axle';
require('./runSimCli.js');

const { westRoute, eastRoute, roads } = require('./axleData.js');
const { createInitialMapObjects, getElevationAt, getTerrainTypeAt, CROSSINGS } = require('./mapData.js');
const { isInsideBuilding, segmentIntersectsBox2D } = require('./buildingFootprint.js');
const { EARTHWORKS, earthworkAt, earthworkSpots, excavation } = require('./earthworks.js');
const { objectiveSites } = require('./objectiveDefense.js');

test('both Broken Axle deliveries keep three truck lanes clear of cover and craters', () => {
  const state = createInitialMapObjects();
  assert.equal(CROSSINGS.length, 0);
  assert.deepEqual(westRoute.slice(0,3),eastRoute.slice(0,3));
  for (const [route, exit] of [[westRoute, state.vls[1]], [eastRoute, state.vls[2]]]) {
    assert.deepEqual(route.at(-1),{x:exit.x,z:exit.z});
    for (let i=1; i<route.length; i++) {
      const a=route[i-1], b=route[i];
      const length = Math.hypot(b.x-a.x,b.z-a.z);
      const steps = Math.ceil(length);
      for (const lane of [-5,0,5]) {
        let previous = getElevationAt(a.x+lane,a.z);
        for (let j=0; j<=steps; j++) {
          const x=a.x+lane+(b.x-a.x)*j/steps, z=a.z+(b.z-a.z)*j/steps;
          const height = getElevationAt(x,z);
          assert.equal(getTerrainTypeAt(x,z),'asphalt');
          assert.equal(excavation(x,z),0);
          assert.ok(Math.abs(height-previous) < .02*length/steps, 'Road grade exceeds 2%');
          assert.ok(!state.buildings.some(o=>isInsideBuilding(o,x,z,3)));
          assert.ok(!state.props.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+2));
          previous = height;
        }
      }
    }
  }
});

test('the convoy has usable roadside cover and the ruins respect initial damage', () => {
  const state = {...createInitialMapObjects(),craters:[]};
  assert.equal(earthworkAt(-22,90)?.kind,'trench');
  for (const w of EARTHWORKS) {
    for (const {x,z} of earthworkSpots(w)) {
      assert.equal(earthworkAt(x,z),w);
      assert.ok(['field','urban'].includes(getTerrainTypeAt(x,z)));
      assert.ok(!state.buildings.some(b=>isInsideBuilding(b,x,z,1)));
    }
  }
  const ruins = state.buildings.filter(b=>b.state==='rubbled');
  assert.ok(ruins.length && ruins.every(b=>b.hp===0));
  const damaged = state.buildings.filter(b=>b.state==='cutaway2');
  assert.ok(damaged.length && damaged.every(b=>b.hp>0 && b.hp<b.maxHp));
  for (const vl of state.vls) {
    const sites = objectiveSites(state,vl);
    assert.ok(sites.some(s=>s.kind==='trench'),vl.name);
    assert.ok(sites.filter(s=>s.kind==='building').length>=2,vl.name);
    assert.ok(!ruins.some(b=>sites.some(s=>s.buildingId===b.id)));
  }
});

test('Broken Axle buildings clear the full width of every link, including the lateral cobbled lane', () => {
  const { buildings } = createInitialMapObjects();
  for (const {x1,z1,x2,z2,halfWidth} of roads) for (const b of buildings) {
    assert.ok(!segmentIntersectsBox2D(x1,z1,x2,z2,b,halfWidth),
      b.name+' occupies road from '+[x1,z1]+' to '+[x2,z2]);
  }
});

test('Broken Axle keeps all nine grain trailers and their drawbars out of hedgerows', () => {
  const THREE = require('three');
  const { addFarmProps } = require('./farmProps.js');
  const { hedgeAt } = require('./hedges.js');
  const group = new THREE.Group();
  addFarmProps(THREE, group, require('./mapData.js'));
  const trailers = group.getObjectByName('farm-grain-trailer');
  assert.equal(trailers.count, 9);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < trailers.count; i++) {
    trailers.getMatrixAt(i, matrix);
    const {x,z} = new THREE.Vector3().setFromMatrixPosition(matrix);
    assert.equal(hedgeAt(x,z,4.35), false, 'trailer at ' + x + ', ' + z);
  }
});
