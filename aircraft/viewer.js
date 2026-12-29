import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { strafeJet } from '../src/game/strafeJet.js';
import { strikeJet } from '../src/game/strikeJet.js';
import { flightPath, GUN_PASS } from '../src/game/flightPath.js';
import { syncFlightScene, disposeAircraft } from '../src/game/flightScene.js';
import { syncJets, stopJets } from '../src/game/jetAudio.js';
import { SIM_TICK_RATE as hz } from '../src/game/tickRate.js';

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const params = new URLSearchParams(location.search);
const gunSeconds = (GUN_PASS.count - 1) * GUN_PASS.stepTicks / hz;
const spacing = GUN_PASS.spacingSeconds;
let guns = params.get('flight') !== 'jet';
let flying = false, playing = false, elapsed = 0, dirty = true, audio;
let model, events, start, duration, terrain;
if (params.get('side') === 'severia') $('#side').value = 'severia';
const renderer = createRenderer();
function createRenderer() {
  try {
    return new T.WebGLRenderer({ canvas, antialias:true, alpha:true });
  } catch (error) {
    $('#fallback').hidden = false;
    $('footer').hidden = true;
    throw error;
  }
}
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(32,1,.1,150);
const tracking = new T.OrthographicCamera(-1,1,1,-1,1,500);
const controls = new OrbitControls(camera,canvas);
controls.enablePan = false;
controls.minDistance = 6;
controls.addEventListener('change',()=>{dirty=true});
controls.addEventListener('start',()=>mark('[data-view]',null));
const rig = { unitsGroup:new T.Group(),activeCamera:tracking,showFullScale:true };
const studio = new T.Group(), range = new T.Group();
scene.add(studio,range);
range.add(rig.unitsGroup);
const key = new T.DirectionalLight(0xffefcf,2.65);
key.position.set(6,12,9);
const rim = new T.DirectionalLight(0xbbe4ff,3.5);
rim.position.set(-4,3,-8);
scene.add(key,rim,new T.HemisphereLight(0xf2fbff,0xa9b5be,1.62));

// An unlit, translucent turntable keeps the underside visible from below.
function turntable() {
  const dial = document.createElement('canvas');
  dial.width = dial.height = 1536;
  const c = dial.getContext('2d');
  c.translate(768,768);
  const shadow = c.createRadialGradient(0,0,0,0,0,720);
  shadow.addColorStop(0,'#081013db');
  shadow.addColorStop(.75,'#09131745');
  shadow.addColorStop(1,'#09131700');
  c.fillStyle = shadow;
  c.fillRect(-768,-768,1536,1536);
  c.strokeStyle = '#cfe9ec70';
  c.lineWidth = 2;
  for(const r of [660,722]) {
    c.beginPath(); c.arc(0,0,r,0,Math.PI*2); c.stroke();
  }
  for(let i=0;i<120;i++) {
    c.fillStyle=i%30 ? '#bad0d078' : '#ffd282';
    c.fillRect(i%30 ? -1 : -4,667,i%30 ? 2 : 8,i%10 ? 9 : 42);
    c.rotate(Math.PI/60);
  }
  const map = new T.CanvasTexture(dial);
  map.colorSpace = T.SRGBColorSpace;
  const base = new T.Mesh(new T.PlaneGeometry(23,23),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  base.rotation.x = -Math.PI/2;
  base.position.y = -2;
  base.renderOrder = -1;
  return base;
}
studio.add(turntable());

function preset(view) {
  const direction = {iso:[.78,.66,1],side:[1,.035,0],top:[0,1,.001],below:[0,-1,.001]}[view];
  const fit = Math.min(1.1, camera.aspect);
  const distance = (view==='iso' ? 38 : 41)/fit;
  controls.maxDistance = 2.5*distance;
  camera.position.set(...direction).setLength(distance);
  controls.update();
  dirty = true;
  mark('[data-view]','[data-view="'+view+'"]');
}
function mark(group,current) {
  for (const el of document.querySelectorAll(group)) el.setAttribute('aria-pressed',String(!!current && el.matches(current)));
}
function resize() {
  const {clientWidth:w,clientHeight:h} = canvas;
  if(!w || !h) return;
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  renderer.setSize(w,h,false);
  const old = camera.aspect;
  camera.aspect = w/h;
  camera.position.multiplyScalar(Math.min(old,1.1)/Math.min(camera.aspect,1.1));
  camera.updateProjectionMatrix();
  controls.maxDistance = 110/Math.min(camera.aspect,1);
  dirty = true;
}
new ResizeObserver(resize).observe(canvas);
function select() {
  const side = $('#side').value;
  if(model) {
    studio.remove(model);
    model.geometry.dispose();
    model.material.dispose();
  }
  model = guns ? strafeJet(side) : strikeJet(side);
  studio.add(model);
  const flight = guns ? 'strafe' : 'jet';
  mark('[data-kind]','[data-kind="'+flight+'"]');
  $('#number').textContent = guns ? '01 / Ground attack' : '02 / Airstrike';
  $('h1').textContent = guns ? 'Attack jet' : 'Fast mover';
  $('#loadout').textContent = guns ? '30 mm cannon · Two passes' : 'Twin bomb release · One pass';
  start = guns ? -1.1 : -1.32;
  duration = (guns ? spacing+2.08 : 1.85) - start;
  $('#playback input').max = duration;
  events = (guns ? [0,spacing] : [0]).map((t,id)=>({
    id,flight,faction:side,x:0,z:0,dx:1,dz:0,impactTick:t*hz
  }));
  disposeAircraft(rig);
  elapsed = 0;
  dirty = true;

}

function prepareRange() {
  if(terrain) return;
  // A single orthographic capture of the south bank, no battle assets or AI.
  const tex = new T.TextureLoader().load('./field.webp',()=>{dirty=true});
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
  tex.repeat.set(3,5);
  tex.anisotropy = 4;
  terrain = new T.Mesh(new T.PlaneGeometry(2160,1050),new T.MeshBasicMaterial({map:tex,color:0xc3d1da}));
  terrain.rotation.x = -Math.PI/2;
  range.add(terrain);
}
// Demonstration only. Illustrate the nominal burst centres without creating
// units, combat state or random scatter. Seeking reconstructs the same frame.
function makeDust() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const ctx = tile.getContext('2d');
  const gradient = ctx.createRadialGradient(64,64,2,64,64,63);
  gradient.addColorStop(0,'white');
  gradient.addColorStop(.44,'#ffffffa0');
  gradient.addColorStop(1,'#ffffff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,128,128);
  const map = new T.CanvasTexture(tile);
  return Array.from({length:2*GUN_PASS.count},()=>{
    const plume = new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}));
    range.add(plume);
    return plume;
  });
}
const dust = makeDust();
function impacts(t) {
  dust.forEach((p,i)=>{
    const index = i%GUN_PASS.count;
    const when = guns ? Math.floor(i/GUN_PASS.count)*spacing + index*GUN_PASS.stepTicks/hz : i*.017;
    const age = t-when;
    p.visible = age>=0 && age<(guns ? 1.15 : 2.3) && (guns || i<16);
    if(!p.visible) return;
    const x = guns ? GUN_PASS.length*(index/(GUN_PASS.count-1)-.5) : Math.sin(i*4)*i*.48;
    const z = Math.cos(i*4)*(guns ? .6 : i*.43);
    const flash = age<(guns ? .095 : .21);
    const size = guns ? 2.7+age*5 : 9+age*10;
    p.position.set(x+age*2, .7+age*(guns ? 1.7 : 6+index*.4), z);
    p.scale.setScalar(size);
    p.material.color.setHex(flash ? 0xffce66 : guns ? 0xc1ac92 : 0x3f3b37);
    p.material.blending = flash ? T.AdditiveBlending : T.NormalBlending;
    p.material.opacity = flash ? .98 : .8*(1-age/(guns ? 1.15 : 2.3));
  });
}
const flat = ()=>0;
const focus = new T.Vector3();
function drawRun() {
  const t = start+elapsed;
  const wide = $('#wide').getAttribute('aria-pressed')==='true';
  const second = guns && t>=spacing-.76;
  const local = second ? t-spacing : t;
  const path = flightPath(guns,local);
  // Cut to the following aircraft after the lead has completed its burst.
  const portrait = camera.aspect < .85;
  const width = wide ? (guns ? 195 : 184)*(portrait ? camera.aspect : 1) : Math.max(38,32*camera.aspect);
  impacts(t);
  tracking.right = width/2;
  tracking.left = -tracking.right;
  tracking.top = width/2/camera.aspect;
  tracking.bottom = -tracking.top;
  tracking.updateProjectionMatrix();
  syncFlightScene(rig,{tick:t*hz,pendingStrikes:events},flat);
  const pass = rig._aircraft.get(second ? 1 : 0);
  if(wide) {
    // Keep the target centred during the burst. Follow the first approach
    // and last departure at the edges, including on a portrait phone.
    const lead = flightPath(guns,t);
    const last = flightPath(guns,guns ? t-spacing : t);
    const x = T.MathUtils.clamp(guns ? -31 : 0,last.z-57,lead.z+57);
    focus.set(x,6,-last.x*.65);
  }
  else focus.set(path.z,pass.plane.position.y,-path.x);
  tracking.position.set(wide ? 0 : 50,wide ? 180 : 115,wide ? 48 : 115).add(focus);
  if(wide && portrait) {
    tracking.up.set(1,0,0);
    tracking.position.set(-45,180,0).add(focus);
  } else tracking.up.set(0,1,0);
  tracking.lookAt(focus);
  const phase = guns ? local<0 ? 'Approach' : local<gunSeconds ? 'Cannon' : 'Climb'
    : t<-.65 ? 'Approach' : t<0 ? 'Release' : 'Climb';
  $('#status').textContent = (guns ? 'Pass '+(second?'2':'1')+' / 2' : 'Airstrike')+' · '+phase;
  $('#clock').textContent = elapsed.toFixed(1)+' / '+duration.toFixed(1)+' s';
  $('#playback input').value = elapsed;
  if(audio && playing) syncJets(audio,events,t*hz);
}

function play(on) {
  playing = on;
  if(on && elapsed>=duration) elapsed = 0;
  if(!on && audio) stopJets(audio);
  if(!on || !elapsed) impact.pause();
  $('#play').textContent = on ? 'Pause' : elapsed>=duration ? 'Replay' : 'Play';
  dirty = true;
}
function mode(run) {
  if(run) prepareRange();
  flying = range.visible = run;
  studio.visible = controls.enabled = !run;
  $('#inspect').hidden = $('#title').hidden = run;
  $('#playback').hidden = $('#status').hidden = !run;
  canvas.style.cursor = run ? 'default' : 'grab';
  elapsed = 0;
  play(run);
  if(!run) disposeAircraft(rig);
  const url = new URL(location.href);
  url.searchParams.set('flight',guns ? 'strafe' : 'jet');
  url.searchParams.set('side',$('#side').value);
  if(run) url.searchParams.set('demo','1');
  else url.searchParams.delete('demo');
  history.replaceState(null,'',url);
}

// Rendered from combatAudio.synthesizeSound('heavy') at 32 kHz, mono.
const impact = new Audio();
impact.preload = 'none';
impact.src = './impact.wav';
impact.volume = .55;
$('#sound').onclick = async()=>{
  if(!audio) {
    const ctx = new AudioContext();
    audio = {ctx,fieldGain:ctx.destination,listenerX:0,listenerZ:0,_buffers:new Map(),_active:new Set(),muted:true,
      _space({x,z}) {
        const dist = Math.hypot(x,z);
        return {dist,pan:Math.tanh(x/95)*.8,volume:1/(1+dist/150)};
      }};
  }
  await audio.ctx.resume();
  audio.muted = !audio.muted;
  if(audio.muted) {
    stopJets(audio);
    impact.pause();
  } else impact.load();
  $('#sound').setAttribute('aria-pressed',String(!audio.muted));
  $('#sound').textContent = audio.muted ? 'Sound off' : 'Sound on';
};
for(const el of document.querySelectorAll('[data-kind]')) el.onclick=()=>{
  guns = el.dataset.kind==='strafe';
  select();
  mode(flying);
};
for(const el of document.querySelectorAll('[data-view]')) el.onclick=()=>preset(el.dataset.view);
$('#side').onchange=()=>{select();mode(flying)};
$('#fly').onclick=()=>{mode(true);$('#play').focus()};
$('#return').onclick=()=>{mode(false);$('#fly').focus()};
$('#play').onclick=()=>play(!playing);
$('#restart').onclick=()=>{elapsed=0;play(true)};
$('#wide').onclick=e=>{
  const el=e.currentTarget;
  const wide=el.getAttribute('aria-pressed')!=='true';
  el.setAttribute('aria-pressed',String(wide));
  el.textContent=wide?'Track':'Wide';
  dirty=true;
};
$('#playback input').oninput=e=>{elapsed=e.target.valueAsNumber;play(false)};
document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false)});
window.addEventListener('keydown',e=>{
  if(flying && e.key==='Escape') $('#return').click();
  if(flying && e.code==='Space' && !e.target.closest('input,select,button')) {
    e.preventDefault();
    play(!playing);
  }
});
resize();
select();
preset('iso');
mode(params.has('demo'));
let previous = performance.now();
function frame(now) {
  const dt = T.MathUtils.clamp((now-previous)/1000,0,.1);
  previous = now;
  if(playing) {
    const before = elapsed;
    elapsed = Math.min(duration,elapsed + dt*Number($('#speed').value));
    if(!guns && audio && !audio.muted && before < -start && elapsed >= -start) {
      impact.currentTime = 0;
      impact.play().catch(()=>{}); // Browsers may block sound until another tap.
    }
    if(elapsed>=duration) play(false);
  }
  if(dirty || playing) {
    if(flying) drawRun();
    renderer.render(scene,flying ? tracking : camera);
    dirty = false;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
