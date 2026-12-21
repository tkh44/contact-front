const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { placePlate, drawUnitPlates } = require('./unitPlates.js');

test('stacked callsigns remain clickable and clear of unit centers, minimap and screen edges', () => {
  const screen = {w:1280,h:720};
  const hud = [{x:0,y:0,w:1280,h:60},{x:1020,y:510,w:260,h:210}];
  const points = Array.from({length:10}, (_,i)=>({x:580+(i%2)*33,y:300+(i>>1)*36}));
  const centers = points.map(p=>({x:p.x-12,y:p.y-12,w:24,h:24}));
  for(const point of [...points,{x:1279,y:422},{x:1,y:0}]) {
    const card = placePlate(point,90,26,24,screen,hud,centers);
    assert.ok(card && card.x>=0 && card.x+card.w<=screen.w && card.y>=0 && card.y+card.h<=screen.h);
    for (const r of [...hud,...centers]) {
      assert.ok(card.x>=r.x+r.w || card.x+card.w<=r.x || card.y>=r.y+r.h || card.y+card.h<=r.y);
    }
    hud.push(card);
  }
});

test('dead or concealed units leave no stale clickable hit region', () => {
  const view = { _hoverWorld:{}, camHeight:90, _plateHits:[{}],
    _unitRecords:new Map([[1,{isDead:true,root:{visible:true}}],[2,{root:{visible:false}}]]) };
  drawUnitPlates(view,{save(){},restore(){}},[],1280,720);
  assert.deepEqual(view._plateHits,[]);
});

const { BattleRenderer } = require('./battleRenderer.js');
const { getElevationAt } = require('./mapData.js');
const { createGameState } = require('./simCore.js');

const ctx = new Proxy({ measureText: label => ({width:label.length*7}) }, {
  get: (obj,key) => obj[key] ?? (()=>{})
});

async function projectedView(height, overhead = false) {
  const THREE = await import('three');
  const rect = {left:72, top:34, width:1280, height:720};
  const perspCamera = new THREE.PerspectiveCamera(32,16/9,1.5,1100);
  const orthoCamera = new THREE.OrthographicCamera(-80,80,45,-45,1.5,1100);
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    _viewW:rect.width, _viewH:rect.height, _tmpProj:new THREE.Vector3(),
    _ndc:new THREE.Vector2(), _raycaster:new THREE.Raycaster(),
    _groundPlane:new THREE.Plane(new THREE.Vector3(0,1,0),0),
    canvas:{getBoundingClientRect:()=>rect}, _updateShadowFrustum(){},
    camPitch:48*Math.PI/180, camTarget:new THREE.Vector3(), _desiredCamTarget:new THREE.Vector3(),
    perspCamera, orthoCamera, activeCamera: overhead ? orthoCamera : perspCamera,
    renderStyle:overhead ? 'cc2' : 'pbr', _unitRecords:new Map(), _plateHits:[],
    playerFaction:'orelia', _hoverWorld:{}, selectedUnitIds:new Set()
  });
  view.framePosition(0,0,height,.35);
  return view;
}

test('bridge targets round-trip through the live pointer ray at close and strategic zoom', async()=>{
  for (const height of [22,88,420,550]) for (const overhead of [false,true]) {
    const view = await projectedView(height,overhead);
    const rect = view.canvas.getBoundingClientRect();
    for (const [x,z] of [[0,0],[4,-3],[-4,3]]) {
      const screen = view.worldToScreen(x,getElevationAt(x,z),z);
      const hit = view.screenToWorld(rect.left+screen.x,rect.top+screen.y);
      assert.ok(Math.hypot(x-hit.x,z-hit.z)<.02);
    }
  }
});

test('dense mixed formations stay separately clickable beside blocked HUD panels', async()=>{
  const view = await projectedView(440);
  for(let i=0;i<24;i++) {
    const faction = i%2 ? 'orelia' : 'severia';
    const id = faction+'_'+i;
    const position = {x:i%5-2,y:4.5,z:Math.floor(i/5)-2};
    view._unitRecords.set(id,{id,faction,root:{visible:true,position},soldierSlots:[],
      unitData:{faction,id,modelKey:'infantry',aliveCount:4,maxCount:5,moraleState:'Stable'}});
  }
  const blocked = [{x:0,y:0,w:1280,h:85},{x:400,y:500,w:880,h:220}];
  drawUnitPlates(view,ctx,blocked,1280,720);
  assert.equal(view._plateHits.length,24);
  for (const {rec,x,y,w,h} of view._plateHits) {
    assert.equal(view._pickUnitAtScreen(x+w/2,y+h/2),rec);
    assert.ok(x+w<=400 || y+h<=500);
  }
});

test('support preview warns only about live friendlies in reach and includes queued and incoming rounds',async()=>{
  const view = await projectedView(420);
  const state = view._latestState = createGameState({autoStartBattle:true});
  view._pointer = {x:640,y:360};
  view._hoverWorld = {x:0,y:4.5,z:0};
  view.targetingMode = 'OFFMAP_HE';
  const u = state.units.find(u=>u.faction==='orelia');
  Object.assign(u,{x:30,z:0});
  const tags = [];
  view._drawRoutes(ctx,tags);
  assert.match(tags[0].label,/5× HE.*3.4s.*31 m DANGER.*FRIENDLIES/);
  assert.equal(tags[0].risk,true);
  u.x = 32;
  tags.length = 0;
  view._drawRoutes(ctx,tags);
  assert.equal(tags[0].risk,false);
  view._pointer = null;
  view.plannedOrders = [{cmd:'CALL_OFFMAP',strikeKind:'smoke',faction:'orelia',x:0,z:0}];
  state.pendingStrikes = ['orelia','severia'].map(faction=>({
    faction,strikeKind:'he',x:0,z:0,nextShellTick:state.tick+15,shellsLeft:2}));
  tags.length = 0;
  view._drawRoutes(ctx,tags);
  assert.equal(tags.length,2);
  assert.match(tags[0].label,/QUEUED.*SMOKE.*3.0s.*36 m/);
  assert.match(tags[1].label,/2× HE.*0.5s/);
});

test('fast move reports the ground distance and attack previews distinguish range from blocked fire',async()=>{
  const view = await projectedView(420);
  const state = view._latestState = createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle']});
  const u = state.units[0];
  Object.assign(u,{x:0,z:250,y:2});
  view._unitRecords.set(u.id,{unitData:u,faction:u.faction,root:{visible:true,position:u}});
  view.selectedUnitIds.add(u.id);
  view._pointer = {x:640,y:360};
  view._hoverWorld = {x:0,y:4.5,z:0};
  const tags = [];
  view.targetingMode = 'FAST_MOVE';
  view._drawRoutes(ctx,tags);
  assert.match(tags.pop().label,/FAST MOVE.*250 m/);
  view.targetingMode = 'ATTACK_MOVE';
  view._drawRoutes(ctx,tags);
  assert.match(tags.pop().label,/250 m .*OUT OF RANGE/);
  Object.assign(u,{x:0,z:10,y:4.5});
  state.smokes.push({x:0,z:5,density:1,radius:4});
  view._drawRoutes(ctx,tags);
  assert.match(tags.pop().label,/10 m .*BLOCKED/);
});

test('quiet tactical pause defers GPU work while aiming, camera motion and hotkeys stay responsive', async () => {
  const view = await projectedView(100);
  Object.assign(view,{timeScale:0, _keys:new Set(), _redraw:false, _lastFollow:view.followId});
  assert.equal(view._canDeferFrame(8), true);
  assert.equal(view._canDeferFrame(100), false);
  view._keys.add('w');
  assert.equal(view._canDeferFrame(8), false);
  view._keys.clear();
  view._desiredCamHeight = 102;
  assert.equal(view._canDeferFrame(8), false);
  view._desiredCamHeight = 100;
  view._desiredYaw += 2*Math.PI;
  assert.equal(view._canDeferFrame(8), true, 'a complete camera rotation is not residual motion');
  view._redraw = true;
  assert.equal(view._canDeferFrame(8), false);
  view._redraw = false;
  view.timeScale = .5;
  assert.equal(view._canDeferFrame(8), false);
});

test('a new battle immediately shades the field to match recon range and current side', async () => {
  const view = await projectedView(100);
  const state = createGameState({autoStartBattle:true,oreliaLoadout:['otf_scout']});
  const scout = state.units.find(u=>u.faction==='orelia');
  Object.assign(scout,{x:-120,z:0});
  // Four samples centred at X = -360, -120, 120 and 360 metres.
  Object.assign(view,{_latestState:state, _fowW:4, _fowH:1, _fowTexture:{}, _fowData:new Uint8Array(16)});
  view._updateFogOfWarTexture(true);
  assert.equal(view._fowData[4],255);
  assert.ok(view._fowData[8] > 85, 'a scout sees beyond 195 m');
  assert.equal(view._fowData[12],85);
  scout.sightRange = 190;
  view._updateFogOfWarTexture(true);
  assert.equal(view._fowData[8],85, 'old scout coverage must not persist');
});

test('canopies fade for spotted enemies and friends without revealing hidden units', async () => {
  const view = await projectedView(100);
  const grove = {x:0,z:0,radius:24,canopyMeshes:[]};
  const roadside = {trees:[{x:0,z:0}],canopyMeshes:[]};
  Object.assign(view,{_forestRecords:new Map([[1,grove]]), _woodlandScreens:[roadside], cutawayAll:false});
  const enemy = {alive:true, faction:'severia', spottedByOrelia:false, x:1, z:1};
  for (const visible of [false,true,false]) {
    enemy.spottedByOrelia = visible;
    view._syncBuildingsAndForests({units:[enemy]});
    assert.equal(grove.faded,visible);
    assert.equal(roadside.faded,visible);
  }
  view._syncBuildingsAndForests({units:[{...enemy,faction:'orelia'}]});
  assert.ok(grove.faded && roadside.faded);
});

test('replacing vehicle placeholders disposes unique GPU resources while preserving shared GLB geometry', async () => {
  const THREE = await import('three');
  const view = await projectedView(100);
  const root = new THREE.Group();
  const fallback = view._buildProceduralVehicle('orelia','tank');
  const loaded = new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  const resources = new Set();
  fallback.traverse(m => { if (m.isMesh) { resources.add(m.material); resources.add(m.geometry); } });
  const disposed = [];
  for (const res of [...resources,loaded.material,loaded.geometry]) {
    res.addEventListener('dispose',()=>disposed.push(res));
  }
  root.add(fallback,loaded);
  view._clearGroup(root);
  assert.equal(disposed.length,resources.size);
  assert.deepEqual(new Set(disposed),resources);
});

test('a moving plate selects the unit pressed, while a lost contact cannot be selected', async () => {
  const view = await projectedView(96);
  const chosen = [];
  const rec = {id:'orelia_1',root:{visible:true}};
  view._unitRecords.set(rec.id,rec);
  view._plateHits = [{rec,x:200,y:160,w:95,h:26}];
  view.callbacks = { onSelectUnits: ids => chosen.push(...ids) };
  view.canvas.addEventListener = () => {};
  const oldWindow = globalThis.window;
  try {
    globalThis.window = { addEventListener() {} };
    view._bindInputEvents();
  } finally {
    if (oldWindow) globalThis.window = oldWindow;
    else delete globalThis.window;
  }
  const press = {button:0,pointerId:1,clientX:290,clientY:202};
  view._onPointerDown(press);
  view._plateHits[0].x += 200;
  view._onPointerUp(press);
  assert.deepEqual(chosen,[rec.id]);
  view._plateHits[0].x -= 200;
  view._onPointerDown(press);
  rec.root.visible = false;
  view._onPointerUp(press);
  assert.deepEqual(chosen,[rec.id]);
});

test('suppression is readable at tactical zoom with no disclosure of enemy orders', async () => {
  const view = await projectedView(350);
  const u = {id:'severia_2',faction:'severia',modelKey:'infantry',moraleState:'Pinned',
    aliveCount:4,maxCount:6,holdFire:true};
  view._unitRecords.set(u.id,{unitData:u,root:{visible:true,position:{x:0,y:2,z:0}}});
  drawUnitPlates(view,ctx,[],1280,720);
  assert.equal(view._plateHits[0].label,'RFL · Pinned');
  u.moraleState='Stable';
  drawUnitPlates(view,ctx,[],1280,720);
  assert.equal(view._plateHits[0].label,'RFL');
});
