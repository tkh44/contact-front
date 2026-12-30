import * as THREE from 'three';

// Visual conditions travel with a view, never with simulation or visibility data.
export const choices={
  season:{original:'Regional',spring:'Spring',summer:'Summer',autumn:'Autumn',frost:'First frost'},
  light:{original:'Mission',dawn:'Dawn',noon:'Midday',dusk:'Dusk',night:'Moonlight'},
  weather:{original:'Clear',mist:'Moving mist',rain:'Rain showers'}
};
export function conditions(options) {
  return Object.fromEntries(Object.entries(choices).map(([key,values])=>
    [key,Object.hasOwn(values,options?.[key]) ? options[key] : 'original']));
}

const skies={
  dawn:{sun:0xffbe80,sky:0xc7dafa,rim:0xd2dfff,power:2.45,fill:1.06,dir:[.88,.35,.38],fog:0xe6b89f,water:0xf2d7ce},
  noon:{sun:0xfff8ec,sky:0xd0e4ff,rim:0xbbd7ec,power:2.42,fill:.63,dir:[.31,.94,-.14],fog:0xc3dae0,water:0xffffff},
  dusk:{sun:0xff9e61,sky:0xabc7f6,rim:0xa2a6de,power:2.65,fill:.94,dir:[-.79,.32,-.48],fog:0xd8927c,water:0xd49996},
  night:{sun:0x9cc8ff,sky:0x9ebee7,rim:0x81aeef,power:1.16,fill:.60,dir:[-.67,.62,.35],fog:0x445e7b,water:0x859fbe}
};

// Keep baked leaf textures, species geometry and per-tree luminance. Patch
// sizes and the mix of copper and gold vary between valleys and lowlands.
const regionalBias={laurelgate:.24,orchard:-.23,axle:.12,siversk:-.09};
const palettes={
  spring:[0xc3f489,0xe6fa98,0xb6eb8b],
  summer:[0xa4c57e,0xaacc7d,0x8eb578],
  autumn:[0xe9ca68,0xf3a84d,0xe47946],
  frost:[0xd4ccbc,0xe1d9c3,0xb8c6c6]
};
export function colorStand(mesh,season,map,original) {
  const attr=mesh.instanceColor;
  if (!attr || mesh.name==='Canopy_fruit') return;
  let source=original.get(mesh);
  if (!source && season==='original') return;
  if (!source) original.set(mesh,source=attr.array.slice());
  const needle=/pine|hemlock/i.test(mesh.name);
  const tint=new THREE.Color();
  const pine=needle && new THREE.Color(season==='frost'?0xc5dded:0xacc7a5);
  for(let i=0;i<mesh.count;i++) {
    const j=i*3;
    tint.fromArray(source,j);
    if (season!=='original') {
      const m=mesh.instanceMatrix.array;
      const x=m[i*16+12],z=m[i*16+14];
      const patch=Math.sin(x*.089+z*.053)*.46+Math.sin(z*.17-x*.021)*.32+
        Math.cos(x*4.7+z*3.1)*.22+(regionalBias[map] || 0);
      const shade=.82+.32*tint.g;
      if (needle) tint.lerp(pine,season==='frost' ? .5 : .16);
      else {
        tint.setHex(palettes[season][patch<-.22?0:patch<.24?1:2]).multiplyScalar(shade);
        if (season==='autumn') tint.r*=1.6;
        if (season==='frost') tint.b*=1.9;
      }
    }
    tint.toArray(attr.array,j);
  }
  attr.needsUpdate=true;
}

function showers() {
  // One batch of short, translucent streaks. Drift happens on the GPU.
  const geometry=new THREE.BufferGeometry();
  const coords=[];
  for(let i=0;i<480;i++) coords.push(i,0,0,i,1,0);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  const material=new THREE.ShaderMaterial({
    uniforms:{elapsed:{value:0},amount:{value:0}},
    transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`
      uniform float elapsed;
      varying float alpha;
      void main(){
        float n=position.x+1.;
        float depth=fract(n*.618);
        float t=elapsed*(.71+depth*.56)+fract(n*.429);
        vec2 uv=vec2(fract(n*.1051+floor(t)*.423),1.-fract(t));
        uv.x+=.142*(.5-uv.y);
        uv+=vec2(-.002,.009)*position.y*(.65+depth);
        alpha=(.3+.65*depth)*(1.-position.y);
        gl_Position=vec4(uv*2.-1.,0.,1.);
      }`,
    fragmentShader:`
      uniform float amount;
      varying float alpha;
      void main(){gl_FragColor=vec4(.73,.83,.92,amount*alpha);}`
  });
  const mesh=new THREE.LineSegments(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=1000;
  return mesh;
}

export class Environment {
  constructor(view,map,options) {
    this.view=view;
    this.map=map;
    this.original=new WeakMap();
    const {sun,hemiLight,rimLight,scene,_sunDir}=view;
    this.base={sun:sun.color.clone(),sky:hemiLight.color.clone(),rim:rimLight.color.clone(),
      dir:_sunDir.clone(),fog:scene.fog.color.clone(),density:scene.fog.density,
      power:sun.intensity,fill:hemiLight.intensity};
    this.set(options);
  }
  recolor() {
    const v=this.view;
    const color=source=>source.canopyMeshes.forEach(m=>colorStand(m,this.settings.season,this.map,this.original));
    v._forestRecords.forEach(color);
    v._woodlandScreens?.forEach(color);
  }
  set(options) {
    const next=conditions(options);
    const previous=this.settings;
    const v=this.view;
    const {sun,hemiLight,rimLight,scene,_sunDir}=v;
    this.settings=next;
    const sky=skies[next.light] || this.base;
    this.power=sky.power;
    this.fill=sky.fill;
    sun.color.set(sky.sun);
    hemiLight.color.set(sky.sky);
    rimLight.color.set(sky.rim);
    if (sky===this.base) _sunDir.copy(sky.dir);
    else _sunDir.fromArray(sky.dir).normalize();
    scene.fog.color.set(sky.fog);
    this.skyWater=new THREE.Color(sky.water??0xffffff);
    v.terrainMesh?.material.color.setHex(next.light==='night' ? 0xacc5ea : 0xffffff);
    if (v._waterUniforms) v._waterUniforms.uSunDir.value.copy(_sunDir);
    if (next.weather==='rain' && !this.rain && !globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.rain=showers();
      scene.add(this.rain);
    }
    if (this.rain) this.rain.visible=next.weather==='rain';
    this.dynamic=next.weather!=='original';
    this.update(v._elapsed || 0);
    if (previous && !v._contextLost) {
      if (next.light!==previous.light || next.weather!==previous.weather)
        v._treeImpostors?.bakeAtlas(v.renderer,v._getImpostorLighting());
      if (next.season!==previous.season) {
        v.resetWarDamage?.();
        this.recolor();
        v._treeImpostors?.collectTrees(v._forestRecords,v._woodlandScreens);
        v.resetWarDamage?.(v._latestState);
      }
      v._shadowCache?.invalidate();
      v._redraw=true;
    }
  }
  styleChanged() {
    const {scene,sun,hemiLight}=this.view;
    this.base.power=sun.intensity;
    this.base.fill=hemiLight.intensity;
    this.base.fog.copy(scene.fog.color);
    this.set(this.settings);
  }
  update(t) {
    const {sun,hemiLight,scene,_waterUniforms,camHeight}=this.view;
    const rain=this.settings.weather==='rain';
    const bank=this.dynamic ? .65+.24*Math.cos(t*.17)+.11*Math.sin(t*.42) : 0;
    const dim=bank*(rain ? .55 : .29);
    sun.intensity=this.power*(1-dim);
    hemiLight.intensity=this.fill*(1+dim*.8);
    const density=this.base.density+bank*(rain ? .0012 : .0024);
    scene.fog.density=this.dynamic ? Math.min(density,.38/Math.max(1,camHeight || 1)) : density;
    _waterUniforms?.uSkyTint.value.copy(this.skyWater).multiplyScalar(1-dim*.7);
    if (this.rain?.visible) {
      this.rain.material.uniforms.elapsed.value=t;
      this.rain.material.uniforms.amount.value=.36*bank;
    }
  }
}
