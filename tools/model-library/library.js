import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MODEL_LIBRARY, findModels, getModel } from '/src/game/modelLibrary.js';
import { dressHouse } from '/src/game/village.js';
import { createModelSkin, MODEL_SKINS } from '/src/game/modelSkins.js';

const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const nav = document.querySelector('nav');
const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.toneMapping = T.ACESFilmicToneMapping;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(34,1,.01,2000);
const pmrem = new T.PMREMGenerator(renderer);
const room = new RoomEnvironment();
scene.environment = pmrem.fromScene(room,.04).texture;
room.dispose();
pmrem.dispose();
scene.environmentIntensity = .55;
const sun = new T.DirectionalLight(0xffecd2,2.1);
sun.position.set(5,8,3);
scene.add(sun,new T.HemisphereLight(0xe6f2ff,0x867668,.95));
const controls = new OrbitControls(camera,canvas);
const draw = () => renderer.render(scene,camera);
controls.addEventListener('change', draw);
let item, skin, current, request=0, radius=1, preferred='original';
function resize() {
  const {clientWidth:w,clientHeight:h} = canvas.parentElement;
  renderer.setSize(w,h,false);
  camera.aspect = w/Math.max(1,h);
  camera.updateProjectionMatrix();
  draw();
}
new ResizeObserver(resize).observe(canvas.parentElement);
function reset() {
  // Project the eight box corners on the initial camera axes. Long spans
  // and flat building kits should fill the viewport without losing their ends.
  const view = new T.Vector3(1.5,1.1,2.05).normalize();
  const right = new T.Vector3().crossVectors(camera.up,view).normalize();
  const up = new T.Vector3().crossVectors(view,right);
  const tan = Math.tan(T.MathUtils.degToRad(camera.fov/2));
  const box = new T.Box3().setFromObject(item,true);
  let distance = 0;
  for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) {
    const point = new T.Vector3(x,y,z);
    const screen = Math.max(Math.abs(point.dot(up)),Math.abs(point.dot(right))/camera.aspect);
    distance = Math.max(distance,point.dot(view)+1.1*screen/tan);
  }
  camera.position.copy(view).multiplyScalar(distance);
  camera.near = radius/100;
  camera.far = radius*50;
  camera.updateProjectionMatrix();
  controls.target.set(0,0,0);
  controls.minDistance = radius*.25;
  controls.maxDistance = radius*12;
  controls.update();
  draw();
}
function free(root) {
  const resources = new Set();
  root.traverse(o=>{
    if (o.geometry) resources.add(o.geometry);
    if (o.skeleton) resources.add(o.skeleton);
    for (const m of [o.material].flat().filter(Boolean)) {
      resources.add(m);
      for (const t of Object.values(m)) if (t?.isTexture) resources.add(t);
    }
  });
  for (const res of resources) res.dispose();
}
function list() {
  const results = findModels({query:$('query').value,kind:$('kind').value,category:$('category').value});
  $('count').textContent = results.length+' of '+MODEL_LIBRARY.length+' entries';
  nav.replaceChildren(...results.map(m=>{
    const button = document.createElement('button');
    button.textContent = m.name;
    const tag = document.createElement('span');
    tag.textContent = m.preview ? m.kind : 'guide';
    button.append(tag);
    button.dataset.key = m.id;
    button.setAttribute('aria-current',m.id===current);
    button.onclick = ()=>{location.hash=m.id};
    return button;
  }));
}
async function show() {
  const m = getModel(location.hash.slice(1)) || getModel('mynatt_cantilever_barn');
  const ticket = ++request;
  current = m.id;
  for (const button of nav.children) button.setAttribute('aria-current',button.dataset.key===current);
  if (controls.autoRotate) $('rotate').click();
  skin?.dispose();
  skin = null;
  if (item) { scene.remove(item); free(item); item=null; }
  draw();
  $('title').textContent = m.name;
  $('usage').textContent = m.category+' / '+m.usage;
  for (const id of ['notes','materials','rig']) $(id).textContent = m[id];
  $('factory').textContent = [m.url || m.source,m.factory].filter(Boolean).join('  ·  ');
  $('stats').textContent = $('roles').textContent = '';
  $('skin').disabled = $('rotate').disabled = $('reset').disabled = true;
  $('status').textContent = m.preview ? 'Loading model…' : 'This kit needs the game scene. Use the source and factory below to inspect it on the map.';
  if (!m.preview) return;
  try {
    const root = m.kind==='glb' ? (await new GLTFLoader().loadAsync(new URL(m.url,location.origin+'/').href)).scene
      : (await import('/src/game/modelSamples.js')).modelSample(m.id);
    if (!root) throw Error('Missing preview for '+m.id);
    if (['gristmill','village_house','motel','cottage'].includes(m.id)) {
      const library = (await new GLTFLoader().loadAsync('/assets/models/rural_house.glb')).scene;
      root.traverse(o=>{ if (o.isGroup) dressHouse(o,library); });
      // The dressed meshes now own the shared maps for this preview.
      library.traverse(o=>{ o.geometry?.dispose(); o.material?.dispose(); });
    }
    if (ticket!==request) { free(root); return; }
    // A field kit is a library of poses, never a single character.
    if (m.id.startsWith('field_') && m.kind==='glb' && root.children.length>5) {
      root.children.forEach((child,i)=>{ child.position.x+=3.3*(i%5); child.position.z+=3.3*Math.floor(i/5); });
    }
    item = new T.Group();
    item.add(root);
    const box = new T.Box3().setFromObject(item,true);
    radius = box.getBoundingSphere(new T.Sphere()).radius;
    if (!Number.isFinite(radius) || radius<=0) throw Error('Invalid bounds for '+m.id);
    item.position.copy(box.getCenter(new T.Vector3())).negate();
    scene.add(item);
    skin = m.skin ? createModelSkin(root) : null;
    const supported = Boolean(skin?.roles.length);
    $('roles').textContent = supported ? skin.roles.join(' · ') : 'Authored materials only';
    $('skin').disabled = !supported;
    $('skin').value = supported ? preferred : 'original';
    if (supported) skin.set(preferred);
    $('rotate').disabled = $('reset').disabled = false;
    $('status').textContent = '';
    reset();
    $('stats').textContent = box.getSize(new T.Vector3()).toArray().map(v=>v.toFixed(2)).join(' × ')+' m  ·  '+
      renderer.info.render.triangles.toLocaleString()+' triangles  ·  '+renderer.info.render.calls+' draws';
  } catch(e) {
    if (ticket===request) $('status').textContent = 'Preview failed · '+e.message;
    console.error(e);
  }
}
for (const name of [...new Set(MODEL_LIBRARY.map(m=>m.category))].sort()) $('category').add(new Option(name,name));
for (const m of MODEL_SKINS) $('skin').add(new Option(m.name,m.id));
for (const key of ['category','kind','query']) $(key).oninput = list;
$('skin').onchange = e=>{ preferred=e.target.value; skin.set(preferred); draw(); };
$('reset').onclick = reset;
$('rotate').onclick = ()=>{
  controls.autoRotate = !controls.autoRotate;
  $('rotate').setAttribute('aria-pressed',controls.autoRotate);
  renderer.setAnimationLoop(controls.autoRotate ? ()=>controls.update() : null);
};
window.addEventListener('hashchange',show);
resize();
list();
show();
