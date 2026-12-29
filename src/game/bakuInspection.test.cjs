'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {tmpdir}=require('node:os');
const {inspect}=require('../../scripts/art/baku/inspect.cjs');
const {validate,models}=require('../../scripts/art/baku/views.cjs');

// Synthetic Baku responses from each shipped GLB. No executable or GPU needed.
function fixture(model) {
  const glb=fs.readFileSync(path.resolve(__dirname,'../../assets/models',model.file));
  const src=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
  const objects=src.nodes.filter(n=>n.mesh!=null).map(n=>{
    const [p]=src.meshes[n.mesh].primitives;
    const {min,max}=src.accessors[p.attributes.POSITION];
    const m=src.materials[p.material].name;
    return {name:n.name,triangles:src.accessors[p.indices].count/3,materials:[[m,m+'_Color']],
      bounds:[min,max].map(([x,y,z])=>[x,-z,y])};
  });
  return {glb,scan:{mode:'TEXTURE',objects,
    images:src.images.map(i=>i.name.endsWith('_Color')?i.name:i.name+'_Data'),
    clearance:{a:'bridge-deck',b:'stone_arch_bridge_dressed_granite',state:'CONTACT',signed_distance_mm:.00048}},
    sheet:{cells:['Hero','Side','Top','Contact'].map(label=>({label,blank:false,mean_luma:.06}))}};
}

test('both landmark inspections compare textured meshes and four labeled views with the shipped GLBs',()=>{
  for (const model of Object.values(models)) {
    const {glb,scan,sheet}=fixture(model);
    const result=validate(glb,scan,sheet,model);
    assert.equal(result.ground,0);
    assert.equal(result.views.length,4);
    assert.ok(result.triangles>0);
    assert.equal(model.cameras.length,4);
  }
});

test('Baku inspection fails on lost textures, geometry drift, swapped axes, missing views and broken contact',()=>{
  for(const change of [
    scan=>scan.mode='MATERIAL',
    scan=>scan.images.pop(),
    scan=>scan.objects[0].triangles++,
    scan=>scan.objects[0].bounds[0][0]+=.01,
    scan=>scan.objects[0].bounds[0].reverse(),
    scan=>scan.objects[0].materials[0][1]='wrong_Color',
    scan=>scan.clearance.signed_distance_mm=5,
    (_,sheet)=>sheet.cells.pop(),
    (_,sheet)=>sheet.cells[2].blank=true
  ]) {
    const {glb,scan,sheet}=fixture(models.bridge);
    change(scan,sheet);
    assert.throws(()=>validate(glb,scan,sheet,models.bridge),assert.AssertionError);
  }
});

test('an unverified Baku archive never reaches extraction or writes reports',t=>{
  const dir=fs.mkdtempSync(path.join(tmpdir(),'cf-baku-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const report=path.join(dir,'report');
  assert.throws(()=>inspect(__filename,report),/Expected official Baku/);
  assert.equal(fs.existsSync(report),false);
});
