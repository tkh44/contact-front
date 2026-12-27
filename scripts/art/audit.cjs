// Run against a local source checkout. See docs/art-watch.md for setup.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { writeGallery } = require('./gallery.cjs');

const out = path.resolve(process.argv[2] || 'playtest/art-watch');
const url = new URL(process.env.ART_URL || 'http://127.0.0.1:4173');
if (!['127.0.0.1','localhost'].includes(url.hostname)) throw Error('Use the local source server');
const maps = [...new Set(Array.from(fs.readFileSync('src/game/scenario.js','utf8')
  .matchAll(/requested === '([\w-]+)'/g), m => m[1]))].sort();
const models = fs.readdirSync('assets/models', {recursive:true}).filter(n => /\.glb$/i.test(n)).sort();
if (maps.length < 4 || !models.length) throw Error('Check map or model discovery before reviewing');
const revision = execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim();
const report = {complete:false, revision, time:new Date().toISOString(), maps, models, sheets:[], errors:[], captures:[]};
const write = (file, data) => fs.writeFileSync(path.join(out, file),data);
const save = () => write('audit.json',JSON.stringify(report,null,2));
const jpeg = data => Buffer.from(data.split(',')[1], 'base64');

async function sheets(group, entries) {
  for (let i = 0; i < entries.length; i += 12) {
    const chunk = entries.slice(i, i+12);
    const canvas = createCanvas(1440, 272*Math.ceil(chunk.length/3));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#171e20';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    for (const [j,item] of chunk.entries()) {
      const x = j%3*480, y = Math.floor(j/3)*272;
      const pic = await loadImage(path.join(out,item.file));
      const scale = Math.min(476/pic.width,240/pic.height);
      const w = pic.width*scale, h = pic.height*scale;
      ctx.drawImage(pic,x+(480-w)/2,y,w,h);
      ctx.fillStyle = '#efd4a0';
      ctx.font = '16px monospace';
      ctx.fillText(item.file.slice(0,-4)+'  '+item.label,x+6,y+261,465);
    }
    const file = group+'-sheet-'+(1+i/12)+'.jpg';
    write(file,canvas.toBuffer('image/jpeg',92));
    report.sheets.push({file,group});
  }
  save();
}

async function visit(browser,id) {
  const p = await browser.newPage({viewport:{width:1440,height:960}});
  p.setDefaultTimeout(90000);
  const error = msg => report.errors.push(id+' · '+msg);
  p.on('pageerror', e => error(e.message));
  p.on('console', m => { if (m.type()==='error' || /GL_INVALID|CONTEXT_LOST/.test(m.text())) error(m.text()); });
  p.on('response', r => {if (r.status()>=400) error(r.status()+' '+r.url());});
  p.on('requestfailed', r => error(r.url()+' '+r.failure().errorText));
  await p.goto(url.origin+'/?map='+id,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.__ironCrossingGame?.getRenderer()?.worldGroup);
  await p.evaluate(async()=>{
    window.app = window.__ironCrossingGame;
    window.r = app.getRenderer();
    await Promise.all([...r._gltfPromises.values()]);
  });
  await p.click('#place-battle');
  await p.waitForFunction(()=>app.getState()?.phase==='deploy');
  await p.evaluate(async()=>{
    await Promise.all([...r._gltfPromises.values()]);
    app.setActive(false);
    cancelAnimationFrame(r._raf);
    r.setMenu(true,false);
    r.vlsGroup.visible = r.previewGroup.visible = false;
    r._terrainUniforms.uDeployPhase.value = 0;
    window.T = await import('three');
    window.map = await import('/src/game/mapData.js');
  });
  const meta = await p.evaluate(async()=>{
    const gl = r.renderer.getContext();
    const gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
    if (!(gl instanceof WebGL2RenderingContext) || !gpu.includes('Vulkan')) throw Error('Require Vulkan WebGL2, got '+gpu);
    return {gpu, id:(await import('/src/game/scenario.js')).mapId};
  });
  if (meta.id!==id) throw Error('Wrong map loaded for '+id);
  report.gpu = meta.gpu;
  return p;
}

// Browser-side. Every terrain tile is captured at native resolution. Camera
// targets are drawn from live data so moving a building also moves its review.
function views() {
  const b = map.MAP_BOUNDS;
  const views = [{label:'Overview',x:0,z:0,width:b.width}];
  const across = 6, width = b.width/across, depth = width/1.5;
  for (let row=0;row<Math.ceil(b.depth/depth);row++) {
    for (let col=0;col<across;col++) {
      views.push({label:'Sector '+String.fromCharCode(65+col)+(row+1),
        x:b.minX+(col+.5)*width,z:b.minZ+(row+.5)*depth,width:width*1.03});
    }
  }
  for (const item of [...map.INITIAL_BUILDINGS,...map.CROSSINGS,...map.INITIAL_VLS]) {
    views.push({label:item.name||item.id,x:item.x??item.centerX,z:item.z??(item.minZ+item.maxZ)/2,
      height:map.INITIAL_VLS.includes(item)?100:map.CROSSINGS.includes(item)?Math.max(52,item.length||115):Math.max(34,(item.width||0)*2)});
  }
  const types = new Set();
  for (const prop of map.INITIAL_PROPS) {
    const kind = prop.kind || prop.type || prop.modelKey;
    if (types.has(kind)) continue;
    types.add(kind);
    views.push({label:kind||prop.id,x:prop.x,z:prop.z,height:21});
  }
  const named = new Set();
  r.worldGroup.updateMatrixWorld(true);
  r.worldGroup.traverse(o=>{
    if (!o.isInstancedMesh || !o.count || !o.name || named.has(o.name)) return;
    named.add(o.name);
    const matrix = new T.Matrix4();
    o.getMatrixAt(0,matrix);
    const pos = new T.Vector3().setFromMatrixPosition(matrix.premultiply(o.matrixWorld));
    // Prefer an instance far enough inland for a close camera to fit on the map.
    for (let i=1; i<o.count && (Math.abs(pos.x)>b.maxX-30 || Math.abs(pos.z)>b.maxZ-30); i++) {
      o.getMatrixAt(i,matrix);
      pos.setFromMatrixPosition(matrix.premultiply(o.matrixWorld));
    }
    if (Math.abs(pos.x)>b.maxX || Math.abs(pos.z)>b.maxZ) return;
    // Several materials often share one site. Keep their names on that frame.
    let site = views.find(v=>v.height<=38 && Math.hypot(v.x-pos.x,v.z-pos.z)<9);
    if (!site) {
      site = {label:o.name,x:pos.x,z:pos.z,height:32};
      views.push(site);
    }
    (site.batches ||= []).push(o.name);
  });
  return views;
}

function renderView({x,z,height,width,yaw=0}) {
  if (![x,z].every(Number.isFinite)) throw Error('Invalid review target');
  r.framePosition(x,z,height||width,yaw);
  let camera = r.perspCamera;
  if (width) {
    camera = new T.OrthographicCamera(-width/2,width/2,width/3,-width/3,1,1200);
    camera.position.set(x,600,z);
    camera.up.set(0,0,-1);
    camera.lookAt(x,0,z);
  }
  const fog = r.scene.fog;
  if (width) r.scene.fog = null;
  r._updateShadowFrustum();
  r.renderer.render(r.scene,camera);
  r.scene.fog = fog;
  if (r.renderer.getContext().getError()) throw Error('WebGL error at '+x+','+z);
  return r.renderer.domElement.toDataURL('image/jpeg',.94);
}

async function modelView(name) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { scene:root } = await new GLTFLoader().loadAsync('/assets/models/'+name.split('/').map(encodeURIComponent).join('/'));
  const scene = new T.Scene();
  scene.background = new T.Color(0x383f42);
  scene.environment = r.scene.environment;
  const sun = new T.DirectionalLight(0xffecd4,2.5);
  sun.position.set(4,8,3);
  scene.add(root,sun,new T.HemisphereLight(0xe6f0ff,0x998879,1.65));
  // Field kits contain independent templates at a shared origin.
  const templates = /^field_/.test(name) ? root.children.map(o=>o.name) : null;
  if (templates) root.children.forEach((child,i)=>{
    child.position.x += (i%5)*3.3;
    child.position.z += Math.floor(i/5)*3.3;
  });
  const box = new T.Box3().setFromObject(root,true);
  const center = box.getCenter(new T.Vector3());
  const radius = box.getSize(new T.Vector3()).length()*.5;
  if (!Number.isFinite(radius) || radius<=0) throw Error('Missing geometry '+name);
  const cam = new T.OrthographicCamera(-1.6*radius,1.6*radius,1.067*radius,-1.067*radius,.01,10*radius);
  const canvas = document.createElement('canvas');
  canvas.width=1440; canvas.height=540;
  const ctx = canvas.getContext('2d');
  for (const [i,dir] of [[1.3,.7,1.9],[-.9,2,-1.3]].entries()) {
    cam.position.copy(center).addScaledVector(new T.Vector3(...dir),radius);
    cam.lookAt(center);
    r.renderer.render(scene,cam);
    ctx.drawImage(r.renderer.domElement,i*720,0,720,480);
  }
  const triangles = r.renderer.info.render.triangles;
  if (!triangles || r.renderer.getContext().getError()) throw Error('Render failed for '+name);
  const dims = box.getSize(new T.Vector3()).toArray().map(n=>+n.toFixed(3));
  ctx.fillStyle = '#383f42'; ctx.fillRect(0,480,1440,60);
  ctx.fillStyle = '#ffffff'; ctx.font = '24px monospace';
  ctx.fillText(name+'     '+dims.join(' × ')+' m     '+triangles+' tris',24,514);
  root.traverse(o=>{
    o.geometry?.dispose();
    for (const m of [o.material].flat().filter(Boolean)) {
      for (const tex of Object.values(m)) if (tex?.isTexture) tex.dispose();
      m.dispose();
    }
  });
  return {templates,image:canvas.toDataURL('image/jpeg',.95),dims,minY:box.min.y,triangles};
}

// The library fits each product to the frame. These additional comparisons
// use one scale per family and show sides hidden by the default turntable.
async function equipmentViews() {
  const T = await import('three');
  const { modelSample } = await import('/src/game/modelSamples.js');
  const renderer = new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(1440,720);
  const scene = new T.Scene();
  scene.background = new T.Color(0x1f2929);
  const sun = new T.DirectionalLight(0xffecd4,2.5);
  sun.position.set(5,8,3);
  scene.add(new T.HemisphereLight(0xf2fcff,0xb1aa96,1.7),sun);
  const shots = [];
  function capture(id,label,ids,spacing,extent,direction,center) {
    const models = ids.map((key,i)=>{
      const model = modelSample(key);
      model.position.x = (i-(ids.length-1)/2)*spacing;
      if (key.startsWith('mortar_')) model.getObjectByName('Mortar ready rounds').visible = false;
      return model;
    });
    scene.add(...models);
    const camera = new T.OrthographicCamera(-extent,extent,extent/2,-extent/2,.01,80);
    const target = new T.Vector3(...center);
    camera.position.set(...direction).add(target);
    camera.lookAt(target);
    renderer.render(scene,camera);
    if (!renderer.info.render.triangles || renderer.getContext().getError()) throw Error('Cannot inspect '+id);
    shots.push({file:'kit-'+id+'.jpg',label,stats:'Shared scale · '+ids.join(' / '),
      image:renderer.domElement.toDataURL('image/jpeg',.95)});
    scene.remove(...models);
  }
  try {
    capture('empty','Empty light and medium mortars',['mortar_light','mortar_medium'],
      2.72,3.12,[.74,6.2,3],[0,.49,0]);
    capture('packs','Carried equipment, outer face',['pack_ammo','pack_drone','pack_radio'],
      -.63,1.28,[.32,.51,-3],[0,.194,-.25]);
    capture('links','Turret link banks, outer face',['bustle'],0,1.48,[.7,1,-4],[0,.53,-2.3]);
    return shots;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

async function run() {
  fs.mkdirSync(out,{recursive:true});
  if (fs.existsSync(path.join(out,'audit.json'))) throw Error('Use a fresh output folder to preserve previous reviews');
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome-stable',
    args:['--enable-gpu','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan',
      '--disable-vulkan-surface','--disable-dev-shm-usage','--mute-audio']});
  try {
    for (const id of maps) {
      const p = await visit(browser,id);
      const targets = await p.evaluate(views);
      if (id==='laurelgate') targets.unshift(
        {label:'West Prong',x:-159,z:167,height:76},
        {label:'Mill from river',x:-137,z:159,height:41,yaw:2.52},
        {label:'Footbridge',x:-172,z:154,height:37,yaw:-1.15},
        {label:'Highline cut',x:-62,z:-152,height:125});
      console.log(id,targets.length,'frames');
      for (const [i,target] of targets.entries()) {
        const file = id+'-'+String(i+1).padStart(3,'0')+'.jpg';
        write(file,jpeg(await p.evaluate(renderView,target)));
        report.captures.push({group:id,file,...target});
      }
      await sheets(id,report.captures.filter(c=>c.group===id));
      if (id===maps.at(-1)) {
        for (const [i,name] of models.entries()) {
          try {
            const {image,...stats} = await p.evaluate(modelView,name);
            const file = 'model-'+String(i+1).padStart(3,'0')+'.jpg';
            write(file,jpeg(image));
            const bytes = fs.statSync(path.join('assets/models',name)).size;
            report.captures.push({group:'models', label:name, file, bytes,...stats});
          } catch(e) { report.errors.push(name+' '+e.message); }
        }
        await sheets('models',report.captures.filter(c=>c.group==='models'));
      }
      await p.close();
    }
    // The worker gallery uses the production kit builders. Scene-sized
    // systems remain in the map sweep, never flattened into a model preview.
    const gallery = await browser.newPage({viewport:{width:1440,height:1024}});
    gallery.on('pageerror',e=>report.errors.push(e.message));
    gallery.on('console',m=>{if (m.type()==='error') report.errors.push(m.text());});
    await gallery.goto(url.origin+'/tools/model-library/#gristmill');
    const kits = await gallery.evaluate(async()=> (await import('/src/game/modelLibrary.js')).MODEL_KITS);
    report.sceneKits = kits.filter(k=>!k.preview).map(k=>k.id);
    for (const [i,kit] of kits.filter(k=>k.preview).entries()) {
      await gallery.evaluate(id=>{ location.hash=id; },kit.id);
      await gallery.waitForFunction(id=>document.querySelector('nav [aria-current=true]')?.dataset.key===id &&
        !document.querySelector('#status').textContent.startsWith('Loading'),kit.id);
      const stats = await gallery.locator('#stats').textContent();
      if (!stats) throw Error('Missing sample '+kit.id);
      const file = 'kit-'+String(i+1).padStart(3,'0')+'.jpg';
      const stage = gallery.locator('.stage');
      const size = await stage.boundingBox();
      write(file,await stage.screenshot({type:'jpeg',quality:94}));
      report.captures.push({group:'kits',file,label:kit.name,id:kit.id,stats,aspect:size.width/size.height});
    }
    for (const {image,...view} of await gallery.evaluate(equipmentViews)) {
      write(view.file,jpeg(image));
      report.captures.push({...view,group:'kits',aspect:2});
    }
    await sheets('kits',report.captures.filter(c=>c.group==='kits'));
    await gallery.close();
    report.complete = !report.errors.length && report.captures.filter(c=>c.group==='models').length === models.length;
  } finally {
    await browser.close();
    save();
    writeGallery(out,report);
  }
  console.log(report.captures.length,'frames at',out);
  if (report.errors.length) throw Error(report.errors.join('\n'));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
