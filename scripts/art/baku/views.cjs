'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');

const models = {
  bridge: {
    file:'stone_arch_bridge.glb',
    cameras:[[37,-41,31],[0,-54,6.2],[0,-.001,59],[13.7,-16,1.6]],
    detail:[12,-6,2],
    clearance:['bridge-deck','stone_arch_bridge_dressed_granite']
  },
  cabin: {
    file:'mynatt_log_cabin.glb',
    cameras:[[13,-21,12],[0,-23,4],[0,-.001,26],[9,-10,.6]],
    detail:[2,-2,1]
  }
};
const labels = ['Hero','Side','Top','Contact'];
function render(id,model) {
  const call = (...args)=>JSON.parse(execFileSync('ba',['--session',id,...args],{encoding:'utf8',timeout:30000}));
  try {
    call('session.reset');
    call('asset.import','--path','/project/'+model.file);
    const scan = call('script','/project/texture.js').result;
    if (model.clearance) scan.clearance = call('spatial.clearance','--a',model.clearance[0],'--b',model.clearance[1]);
    const views = labels.map((label,i)=>({label,location:model.cameras[i],target:i===3?model.detail:[0,0,3.2],lens:45}));
    call('render.contact_sheet','--json',JSON.stringify({
      path:'/work/'+id+'.png',preset:'workbench',cols:2,tile_width:480,tile_height:320,cache:false,views
    }));
    fs.writeFileSync(id+'.json',JSON.stringify(scan));
  } finally {call('session.shutdown');}
}

// Both landmarks are static, untransformed meshes. Their local Y (GLB)
// corresponds to Blender's Z. Do not apply this check to animated rigs.
function validate(glb,scan,sheet,model) {
  const src = JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
  assert(src.nodes.every(n=>!n.matrix && !n.rotation && !n.scale && !n.translation && n.skin==null),
    'Only untransformed static landmarks are supported');
  const nodes = src.nodes.filter(n=>n.mesh!=null);
  assert.equal(scan.mode,'TEXTURE');
  assert.equal(scan.objects.length,nodes.length);
  assert.deepEqual(scan.images.map(i=>i.replace(/_Data$/,'')).sort(),src.images.map(i=>i.name).sort());
  for (const node of nodes) {
    const object = scan.objects.find(o=>o.name===node.name);
    assert(object,'Missing '+node.name);
    const primitives = src.meshes[node.mesh].primitives;
    const positions=primitives.map(p=>src.accessors[p.attributes.POSITION]);
    for (const [dimension,extreme] of [['min',Math.min],['max',Math.max]]) {
      const actual=[0,1,2].map(i=>extreme(...object.bounds.map(([x,y,z])=>[x,z,-y][i])));
      const expected=[0,1,2].map(i=>extreme(...positions.map(p=>p[dimension][i])));
      assert(actual.every((v,i)=>Math.abs(v-expected[i])<.001),'Bounds changed for '+node.name);
    }
    assert.equal(object.triangles,primitives.reduce((n,p)=>n+src.accessors[p.indices].count/3,0));
    assert.deepEqual(object.materials,primitives.map(p=>{
      const m=src.materials[p.material];
      const tex=src.textures[m.pbrMetallicRoughness.baseColorTexture.index];
      return [m.name,src.images[tex.source].name];
    }));
  }
  const ground = Math.min(...scan.objects.flatMap(o=>o.bounds.map(p=>p[2])));
  assert(Math.abs(ground)<=.001,'Model base is off the ground');
  assert.deepEqual(sheet.cells.map(c=>c.label),labels);
  for (const c of sheet.cells) assert(c.blank===false && c.mean_luma>0,'Empty '+c.label+' view');
  if (model.clearance) {
    const hit=scan.clearance;
    assert.deepEqual([hit.a,hit.b],model.clearance);
    assert(hit.state==='CONTACT' && Number.isFinite(hit.signed_distance_mm) && Math.abs(hit.signed_distance_mm)<=1,'Check deck contact');
  }
  return {views:labels,ground,triangles:scan.objects.reduce((sum,o)=>sum+o.triangles,0),
    meshes:nodes.length,images:scan.images.length,mode:scan.mode,contact:scan.clearance};
}

if(require.main===module) for(const [id,model] of Object.entries(models)) render(id,model);
module.exports={models,validate};
