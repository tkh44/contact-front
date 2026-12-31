'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
let ShaderChunk;
test.before(async()=>{({ShaderChunk}=await import('three'))});
const {pointLoop,guardPointLights}=require('./pointLightGuard.js');
const base=()=>({
  lights_fragment_begin:ShaderChunk.lights_fragment_begin,
  lights_pars_begin:ShaderChunk.lights_pars_begin
});

test('point-light optimization preserves other lighting and wraps original contribution once',()=>{
  const chunks=base(),source=chunks.lights_fragment_begin;
  const old=pointLoop(source);
  assert(guardPointLights(chunks));
  const guarded=pointLoop(chunks.lights_fragment_begin);
  assert.equal(source.replace(old,''),chunks.lights_fragment_begin.replace(guarded,''));
  assert(guarded.indexOf('notEqual(pointLight.color')>guarded.indexOf('pointLights[ i ]'));
  assert.match(guarded,/pointLight.distance <= 0.0 \|\| dot\(offsetLight,offsetLight\) < pointLight.distance\*pointLight.distance/);
  const lightMath=old.slice(old.indexOf('getPointLightInfo('),old.indexOf(';',old.lastIndexOf('RE_Direct('))+1);
  assert(guarded.includes(lightMath));
  assert(guarded.indexOf('offsetLight')<guarded.indexOf(lightMath));
  assert.equal(guarded.match(/RE_Direct\(/g).length,1);
  assert(guarded.includes('#pragma unroll_loop_end'));
  const once=chunks.lights_fragment_begin;
  assert.equal(guardPointLights(chunks),false);
  assert.equal(chunks.lights_fragment_begin,once);
  assert.equal(ShaderChunk.lights_fragment_begin,source);
});

test('unrecognized light loop or cutoff leaves stock Three shaders intact',()=>{
  for(const key of Object.keys(base())){
    const input=base();
    input[key]='future version';
    const before={...input};
    assert.equal(guardPointLights(input),false);
    assert.deepEqual(input,before);
  }
});
