'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
require('./runSimCli.js');
const {BattleRenderer}=require('./battleRenderer.js');
const {MAP_BOUNDS,getGroundElevationAt}=require('./mapData.js');
const {roadVerge}=require('./roadVerge.js');
const {riverShore}=require('./riverShore.js');

if(process.argv[2]==='--orchard') {
  const mask=BattleRenderer.prototype._buildRoadMask.call({_fowTexture:{addEventListener(){}}},MAP_BOUNDS);
  const {width,minX,minZ}=MAP_BOUNDS;
  // A single eight-metre lane has exactly one profile on both sides. In
  // particular, unpainted texels at two half widths are not intersections.
  for (let x=-19;x<19;x++) {
    const distance=Math.abs(x+.5);
    const expected=Math.min(255,Math.round(distance*127.5/8));
    const pixel=((96-minZ)*width+x-minX)*4;
    assert.equal(mask.image.data[pixel],expected);
  }
} else {
  test('Orchard shoulders sample true road distance all the way out to grass',()=>{
    execFileSync(process.execPath,[__filename,'--orchard'],{env:{...process.env,CONTACT_FRONT_MAP:'orchard'}});
  });
  test('graded shoulders and currents reuse existing samples and preserve surveyed ford depths',async()=>{
    const {Group,Texture,Vector3,ShaderLib}=await import('three');
    const view=Object.assign(Object.create(BattleRenderer.prototype),{
      worldGroup:new Group(),_fowTexture:new Texture(),_sunDir:new Vector3(0,1,0)
    });
    view._initTerrainPbrTextures();
    view._buildTerrainAndRiver();
    const shader={...ShaderLib.standard,uniforms:{}};
    view.terrainMesh.material.onBeforeCompile(shader);
    assert.ok(shader.fragmentShader.includes(roadVerge));
    assert.ok(view.waterMesh.material.fragmentShader.includes(riverShore));
    assert.doesNotMatch(roadVerge+riverShore,/texture\w*\s*\(|sampler|discard/);
    const {position,aWaterDepth}=view.waterMesh.geometry.attributes;
    let fordSamples=0;
    for(let i=0;i<position.count;i++) {
      const x=position.getX(i),z=position.getZ(i);
      if(Math.abs(x+312)>10 || Math.abs(z)>44) continue;
      const bed=getGroundElevationAt(x,z);
      assert.ok(Math.abs(aWaterDepth.getX(i)-(.06-bed))<1e-4);
      assert.ok(position.getY(i)>bed);
      fordSamples++;
    }
    assert.ok(fordSamples>90);
  });
}
