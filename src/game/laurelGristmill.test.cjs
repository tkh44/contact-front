'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'laurelgate';
require('./runSimCli.js');

const { BattleRenderer } = require('./battleRenderer.js');
const { INITIAL_BUILDINGS, getGroundElevationAt, isWaterAt } = require('./mapData.js');
const { buildGristmill } = require('./laurelGristmill.js');
const { millWheelSite } = require('./westProng.js');
const { sampleRiver } = require('./laurelGateData.js');
const b = INITIAL_BUILDINGS.find(b => b.id === 'mynatt_mill');

test('Gristmill floor stays on land while the turning paddles reach water and clear the bed', async () => {
  const { Group, Vector3 } = await import('three');
  const site = millWheelSite(b), y = getGroundElevationAt(b.x,b.z);
  const { house, footing, drive, wheel } = buildGristmill(b,y);
  const group = new Group();
  group.position.set(b.x,y,b.z);
  group.rotation.y = -b.rotY;
  group.add(house,footing,drive);
  for (const x of [-b.width/2,b.width/2]) for (const z of [-b.depth/2,b.depth/2]) {
    const corner = group.localToWorld(new Vector3(x,0,z));
    assert.equal(isWaterAt(corner.x,corner.z),false);
  }
  const p = new Vector3(), river = sampleRiver(site.x,site.z);
  assert.equal(isWaterAt(site.x,site.z),true);
  assert.ok(Math.abs(river.tx*Math.sin(b.rotY)-river.tz*Math.cos(b.rotY))<.001);
  const vertices = wheel.children[0].geometry.attributes.position;
  // The wheel repeats every eighth turn. Sample full and half paddle steps.
  for (let step=0;step<8;step++) {
    wheel.rotation.z = step*Math.PI/32;
    group.updateMatrixWorld(true);
    let submerged = 0;
    for (let i=0;i<vertices.count;i++) {
      p.fromBufferAttribute(vertices,i).applyMatrix4(wheel.matrixWorld);
      if (p.y>=site.y) continue;
      assert.ok(p.y>getGroundElevationAt(p.x,p.z));
      submerged++;
    }
    assert.ok(submerged>0);
  }
});

test('The gristmill drive survives cutaway, disappears on collapse and returns on replay', async () => {
  const { Group } = await import('three');
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    _buildingRecords:new Map(), _forestRecords:new Map(), _hoverWorld:{},
    buildingsGroup:new Group(), destructibleGroup:new Group(),
    _loadGltf:async () => ({ scene:new Group() })
  });
  renderer._createBuildingRecord(b);
  const rec = renderer._buildingRecords.get(b.id);
  const sync = (hp,cutaway=false) => {
    renderer.cutawayAll = cutaway;
    renderer._syncBuildingsAndForests({buildings:[{...b,hp}]});
  };
  sync(b.maxHp,true);
  assert.ok(rec.variants.cutaway2.visible && rec.millDrive.visible);
  sync(50);
  assert.ok(rec.fractures.length && rec.millDrive.visible);
  sync(0);
  assert.ok(rec.variants.rubbled.visible && !rec.millDrive.visible && rec.millFooting.visible);
  sync(b.maxHp);
  assert.ok(rec.variants.intact.visible && rec.millDrive.visible && !rec.fractures);
});
