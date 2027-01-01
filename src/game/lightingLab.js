// Dedicated spectator worker only. Keep Three's light count and shader cache
// stable across bursts. No approximation in the 'skip' variant.
import * as THREE from 'three';

import { pointLoop, guardPointLights } from './pointLightGuard.js';

export function installLightingLab(view) {
  const params=new URLSearchParams(window.location.search);
  // Isolation runs only. Removing a draw also changes how much it occludes.
  const omit=params.get('omit')||'none';
  if(!['none','terrain','foliage','shadows'].includes(omit))throw Error('Unknown pass to omit');
  const mode=params.get('lighting')||'stock';
  if(!['stock','skip','field','cascade'].includes(mode))throw Error('Unknown lighting experiment');
  const directGround=params.has('directGround');
  if(directGround){
    view._groundCache?.dispose();
    view._groundCache=null;
  }
  const stats={lighting:mode,updates:0,omit,directGround};
  const chunks=THREE.ShaderChunk;
  const original=chunks.lights_fragment_begin;
  if(mode!=='stock'&&!guardPointLights(chunks))throw Error('Unexpected Three.js point-light chunk');
  const field=mode==='field'||mode==='cascade'?projection(view,mode==='cascade',stats):null;
  const fixture=params.has('lightFixture');
  if(omit==='shadows'){
    view.sun.castShadow=false;
    view.renderer.shadowMap.enabled=false;
  }
  if(omit==='terrain')view.terrainMesh.visible=false;
  if(omit==='foliage')view.forestsGroup.visible=false;
  return {
    stats,
    update(){
      stats.updates++;
      if(fixture){
        // Same static test flash in all variants. Never set this during timing.
        const light=view._blastLights[0].light;
        light.position.set(-5,view._surfaceY(-5,0)+3,0);
        light.intensity=110;
        light.color.setHex(0xff7b22);
      }
      field?.update();
    },
    dispose(){field?.dispose();chunks.lights_fragment_begin=original}
  };
}

// One texel per 2 m square. Red is ground height in metres, green is
// horizontal transmission for secondary rays, blue is obstacle height.
const W=480,H=320;
function ground(view) {
  const data=new Float32Array(W*H*4);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const index=4*(j*W+i);
    data[index]=view._surfaceY(i*2+1-480,j*2+1-320);
    data[index+1]=1;
  }
  const texture=new THREE.DataTexture(data,W,H,THREE.RGBAFormat,THREE.FloatType);
  let key=null;
  function refresh(state){
    const buildings=state?.buildings||[];
    const next=buildings.map(b=>b.rubbled||b.state==='rubbled'?'0':'1').join('');
    if(key===next)return;
    key=next;
    for(let n=0;n<data.length;n+=4){data[n+1]=1;data[n+2]=0}
    function footprint({x,z},radius,inside,opacity,height){
      const left=Math.max(0,Math.floor((x-radius+480)/2));
      const top=Math.max(0,Math.floor((z-radius+320)/2));
      for(let j=top;j<H&&j*2-320<=z+radius;j++){
        for(let i=left;i<W&&i*2-480<=x+radius;i++){
          if(!inside(i*2+1-480-x,j*2+1-320-z))continue;
          const index=4*(j*W+i);
          data[index+1]*=1-opacity;
          data[index+2]=Math.max(data[index+2],height);
        }
      }
    }
    for(const f of state?.forests||[])if(f.radius){
      footprint(f,f.radius,(x,z)=>x*x+z*z<=f.radius*f.radius,.14,0);
    }
    buildings.forEach((b,i)=>{
      if(next[i]==='0')return;
      const c=Math.cos(b.rotY||0),s=Math.sin(b.rotY||0);
      const w=(b.width||24)/2,d=(b.depth||16)/2;
      footprint(b,Math.hypot(w,d),(x,z)=>Math.abs(x*c+z*s)<=w&&Math.abs(z*c-x*s)<=d,1,b.height||14);
    });
    texture.needsUpdate=true;
  }
  return {texture,refresh};
}

function projection(view,cascade,stats){
  const vertexShader=`
varying vec2 coord;
void main() {
  coord=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

  const project=`
uniform sampler2D groundMap;
uniform vec4 pos[11],power[11];
uniform int count;
varying vec2 coord;
void main(){
  float h=texture2D(groundMap,coord).x;
  vec3 at=vec3((coord.x-.5)*960.,h,(coord.y-.5)*640.);
  vec3 total=vec3(0.);
  for(int i=0;i<11;i++){
    if(i>=count)break;
    vec3 d=pos[i].xyz-at;
    float d2=dot(d,d),r2=pos[i].w*pos[i].w;
    if(d2>=r2||d.y<=0.)continue;
    float cutoff=1.-d2*d2/(r2*r2);
    float distanceToLight=sqrt(max(d2,.04));
    float flux=cutoff*cutoff*d.y/distanceToLight/pow(distanceToLight,power[i].w);
    total+=power[i].rgb*flux;
  }
  gl_FragColor=vec4(total,1.);
}`;

  // Integrate a short, height-aware interval into RGB plus remaining
  // transmission. Direct lighting is the source for a diffuse ground bounce.
  const rays=`
uniform sampler2D groundMap,energy;
varying vec2 coord;
const vec2 metres=vec2(960.,640.);
vec2 ray(float angle){return vec2(cos(angle),sin(angle))/metres;}
vec4 integrate(vec2 origin,vec2 dir,float start,float stepSize,int steps){
  vec4 result=vec4(0.,0.,0.,1.);
  float base=texture2D(groundMap,origin).x+1.;
  for(int i=0;i<6;i++){
    if(i>=steps)break;
    float distanceRay=start+(float(i)+.5)*stepSize;
    vec2 p=origin+dir*distanceRay;
    if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))break;
    vec3 obstacle=texture2D(groundMap,p).rgb;
    if(obstacle.x+obstacle.z>base+.22*distanceRay){result.a=0.;break;}
    result.a*=obstacle.y;
    result.rgb+=texture2D(energy,p).rgb*result.a*(stepSize/12.)*exp(-distanceRay/12.);
  }
  return result;
}`;
  const distant=rays+`
void main(){
  vec2 bin=floor(coord*4.);
  float angle=(bin.x+4.*bin.y+.5)*6.2831853/16.;
  gl_FragColor=integrate(fract(coord*4.),ray(angle),6.,4.,6);
}`;
  const merge=rays+`
uniform sampler2D farAtlas;
void main(){
  vec3 sum=vec3(0.);
  vec2 margin=2./metres*2.;
  vec2 sampleAt=clamp(coord,margin,1.-margin);
  for(int sector=0;sector<4;sector++){
    vec4 nearRay=integrate(coord,ray((float(sector)+.5)*1.57079633),0.,2.,3);
    vec3 farLight=vec3(0.);
    for(int j=0;j<4;j++){
      vec2 uv=(vec2(float(j),float(sector))+sampleAt)*.25;
      farLight+=texture2D(farAtlas,uv).rgb;
    }
    sum+=nearRay.rgb+nearRay.a*farLight*.25;
  }
  gl_FragColor=vec4(texture2D(energy,coord).rgb+.3*sum*.25,1.);
}`;

  const renderer=view.renderer;
  if(!renderer.extensions.has('EXT_color_buffer_float'))throw Error('Lighting experiment needs float targets');
  const sources=[...view._blastLights.map(s=>s.light),...view._combatVfx.muzzleLights.map(s=>s.light),...view._atmosphere.lights];
  if(sources.length!==11)throw Error('Check the laboratory light count');
  const terrain=ground(view);
  const targets=[],passes=[];
  function target(){
    const t=new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType,depthBuffer:false});
    targets.push(t);
    return t;
  }
  const direct=target(),far=cascade&&target(),final=cascade?target():direct;
  const slots=()=>Array.from({length:sources.length},()=>new THREE.Vector4());
  const uniforms={groundMap:{value:terrain.texture},pos:{value:slots()},power:{value:slots()},
    count:{value:0},energy:{value:direct.texture},farAtlas:{value:far?.texture}};
  const quad=new THREE.PlaneGeometry(2,2),camera=new THREE.Camera();
  function pass(fragmentShader,output){
    const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false});
    const mesh=new THREE.Mesh(quad,material);
    mesh.frustumCulled=false;
    passes.push({mesh,output});
  }
  pass(project,direct);
  if(cascade){pass(distant,far);pass(merge,final)}
  const material=view.terrainMesh.material;
  const init=material.onBeforeCompile;
  const lighting=THREE.ShaderChunk.lights_fragment_begin;
  const terrainLight=lighting.replace(pointLoop(lighting),'');
  material.onBeforeCompile=function(shader,r){
    init.call(this,shader,r);
    shader.uniforms.labIrradiance={value:final.texture};
    shader.fragmentShader='uniform sampler2D labIrradiance;\n'+shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',terrainLight+
      '\n irradiance += texture2D(labIrradiance,(vWorldPos.xz-uMapMin)/uMapSize).rgb;\n');
  };
  material.needsUpdate=true;
  stats.fieldPasses=passes.length;
  stats.fieldFrames=0;
  let cleared=false;
  return {
    update(){
      let n=0;
      for(const l of sources){
        if(!l.visible||l.intensity<=0)continue;
        uniforms.pos.value[n].set(l.position.x,l.position.y,l.position.z,l.distance);
        uniforms.power.value[n].set(l.color.r*l.intensity,l.color.g*l.intensity,l.color.b*l.intensity,l.decay);
        n++;
      }
      if(n===0&&cleared)return;
      cleared=n===0;
      uniforms.count.value=n;
      terrain.refresh(view._latestState);
      const before=renderer.getRenderTarget();
      try{
        for(const {mesh,output} of passes){
          renderer.setRenderTarget(output);
          renderer.render(mesh,camera);
        }
        stats.fieldFrames++;
      }finally{renderer.setRenderTarget(before)}
    },
    dispose(){
      material.onBeforeCompile=init;
      for(const {mesh} of passes)mesh.material.dispose();
      for(const t of targets)t.dispose();
      quad.dispose();terrain.texture.dispose();
    }
  };
}
