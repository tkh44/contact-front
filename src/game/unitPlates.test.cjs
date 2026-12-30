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
const { drawOperations } = require('./operationsMap.js');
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
      unitData:{faction,id,spottedByOrelia:true,modelKey:'infantry',aliveCount:4,maxCount:5,moraleState:'Stable'}});
  }
  const blocked = [{x:0,y:0,w:1280,h:85},{x:400,y:500,w:880,h:220}];
  drawUnitPlates(view,ctx,blocked,1280,720);
  assert.equal(view._plateHits.length,24);
  for (const {rec,x,y,w,h} of view._plateHits) {
    assert.equal(view._pickUnitAtScreen(x+w/2,y+h/2),rec);
    assert.ok(x+w<=400 || y+h<=500);
  }
});

test('stacked overview labels spread beside the fight before forming long vertical columns', () => {
  const screen = {w:1280,h:720};
  const point = {x:640,y:360};
  const blocked = [{x:400,y:500,w:880,h:220}];
  const centers = [{x:627,y:347,w:26,h:26}];
  for (let i=0;i<24;i++) {
    const box = placePlate(point,49,24,17,screen,blocked,centers);
    assert.ok(box && Math.hypot(box.x+box.w/2-point.x,box.y+box.h/2-point.y)<140);
    blocked.push(box);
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
  Object.assign(u.soldiers[0],{worldX:30,worldZ:0});
  tags.length = 0;
  view._drawRoutes(ctx,tags);
  assert.equal(tags[0].risk,true,'the formation extends into the off-map footprint');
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
  assert.match(tags.pop().label,/ADVANCE.*m/, 'ground aim leads to the assigned position');
  const enemy = state.units.find(t=>t.faction==='severia');
  Object.assign(enemy,{x:0,z:0,y:4.5,spottedByOrelia:true});
  view._unitRecords.set(enemy.id,{unitData:enemy,faction:enemy.faction,root:{visible:true,position:enemy}});
  view._hoverWorld.hoverUnitId=enemy.id;
  view._drawRoutes(ctx,tags);
  assert.match(tags.pop().label,/250 m .*OUT OF RANGE/);
  Object.assign(u,{x:0,z:10,y:4.5});
  state.smokes.push({x:0,z:5,density:1,radius:4});
  view._drawRoutes(ctx,tags);
  assert.match(tags.pop().label,/10 m .*BLOCKED/);
});

test('battlefield and expanded map agree on X cover, smoke, readiness and hidden contacts',async()=>{
  const view = await projectedView(150);
  const state = view._latestState = createGameState({autoStartBattle:true,
    oreliaLoadout:['otf_rifle','otf_scout'],severiaLoadout:['sga_support']});
  const [lead,cover,gun] = state.units;
  for (const [u,x,z] of [[lead,0,204],[cover,8,213],[gun,0,175]]) {
    Object.assign(u,{x,z,y:getElevationAt(x,z),spottedByOrelia:true});
    view._unitRecords.set(u.id,{id:u.id,unitData:u,faction:u.faction,root:{visible:true,position:u}});
  }
  view.framePosition(gun.x,gun.z,150,0);
  view.selectedUnitIds = new Set([lead.id,cover.id]);
  view._pointer = {x:640,y:360};
  view._hoverWorld = {x:gun.x,y:gun.y,z:gun.z,hoverUnitId:gun.id};
  view.targetingMode = 'ASSAULT';
  const controls = {side:'orelia',selected:view.selectedUnitIds,pending:[],pointer:view._hoverWorld,
    targeting:'ASSAULT',width:960,displayWidth:540,tickRate:30};
  const isAssault = text => /^(CLOSE ·|SMOKE BLOCKS APPROACH|SELECT READY INFANTRY)/.test(text);
  function check(label) {
    const tags = [], captions = [];
    view._drawRoutes(ctx,tags);
    const map = Object.create(ctx);
    map.canvas = {width:960,height:640};
    map.fillText = (text,x,y) => {
      if (!isAssault(text)) return;
      assert.ok(y >= 17 && y <= 623, 'keep the callout on the map');
      captions.push(text);
    };
    drawOperations(map,state,controls,(x,z)=>[480+x,320+z]);
    const expected = label ? [label] : [];
    assert.deepEqual(tags.map(t=>t.label).filter(isAssault),expected,'battlefield');
    assert.deepEqual(captions,expected,'expanded map');
  }
  check('CLOSE · 1 COVERING');
  view.selectedUnitIds.delete(cover.id);
  check('CLOSE · NO COVER FIRE');
  state.smokes.push({x:0,z:190,density:1,radius:5});
  check('SMOKE BLOCKS APPROACH');
  view._shiftHeld = controls.pointer.shiftKey = true;
  check('SMOKE BLOCKS APPROACH');
  lead.waypoints.push({orderType:'MOVE',x:24,z:203});
  check('CLOSE · NO COVER FIRE');
  lead.waypoints.length = 0;
  view._shiftHeld = controls.pointer.shiftKey = false;
  lead.ammo = 0;
  check('SELECT READY INFANTRY');
  gun.spottedByOrelia = false;
  check(null);
  gun.spottedByOrelia = true;
  gun.garrisonBuildingId = state.buildings.find(b=>b.garrisonable).id;
  check(null);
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

test('idle scene pacing preserves explorer animation, camera input and battle ticks', async () => {
  const view = await projectedView(100);
  Object.assign(view,{exploring:true, _keys:new Set(), _redraw:false, _lastFollow:view.followId});
  assert.equal(view._canDeferFrame(8),false,'water keeps the display refresh rate');
  view._desiredYaw += .1;
  assert.equal(view._canDeferFrame(17),false,'orbit at display rate');
  view._desiredYaw = view.camYaw;
  Object.assign(view,{exploring:false,timeScale:0,_latestState:{phase:'battle'}});
  assert.equal(view._canDeferFrame(980),true);
  assert.equal(view._canDeferFrame(1000),false,'late textures can still refresh');
  for (const trigger of [{_modelSettles:[{}]}, {_panDrag:{}}, {targetingMode:'FIRE'}, {_redraw:true}, {timeScale:1}]) {
    Object.assign(view,trigger);
    assert.equal(view._canDeferFrame(120),false);
    delete view[Object.keys(trigger)[0]];
  }
});

test('a paused field refreshes the HUD without submitting the world again', async () => {
  const view = await projectedView(100);
  let paints = 0;
  const now = performance.now();
  Object.assign(view,{timeScale:0, _keys:new Set(), _redraw:false, _lastFollow:view.followId,
    _latestState:{phase:'battle'}, _lastTime:now-200, _lastHudPaint:now-200,
    _renderHudOverlay(){ paints++; }});
  const raf = globalThis.requestAnimationFrame;
  try {
    globalThis.requestAnimationFrame = () => 1;
    view._loop();
    view._loop();
    assert.equal(paints,1,'overlay keeps its own cadence');
    assert.equal(view._lastTime,now-200,'a HUD refresh leaves scene time unchanged');
  } finally {
    if (raf) globalThis.requestAnimationFrame = raf;
    else delete globalThis.requestAnimationFrame;
  }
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
  const u = {id:'severia_2',faction:'severia',spottedByOrelia:true,modelKey:'infantry',moraleState:'Pinned',
    aliveCount:4,maxCount:6,holdFire:true};
  view._unitRecords.set(u.id,{unitData:u,root:{visible:true,position:{x:0,y:2,z:0}}});
  drawUnitPlates(view,ctx,[],1280,720);
  assert.equal(view._plateHits[0].label,'RFL · Pinned');
  u.moraleState='Stable';
  drawUnitPlates(view,ctx,[],1280,720);
  assert.equal(view._plateHits[0].label,'RFL');
});

const { describeTransportBadge } = require('./unitPlates.js');

function addPlateRecord(view, unitData, visible = true) {
  const rec = {id:unitData.id, faction:unitData.faction, unitData, soldierSlots:[],
    root:{visible, position:{x:0,y:2,z:0}}};
  view._unitRecords.set(unitData.id,rec);
  return rec;
}

function paintPlates(view, blocked = []) {
  const texts = [], rects = [];
  const canvas = Object.assign(Object.create(ctx), {
    fillText(text,x,y) { texts.push({text,x,y,color:this.fillStyle,font:this.font}); },
    fillRect(x,y,w,h) { rects.push({x,y,w,h,color:this.fillStyle}); }
  });
  drawUnitPlates(view,canvas,blocked,1280,720);
  const pips = rects.filter(r=>(r.h===3 || r.h===2) &&
    ['#0a161aaa','#648086','#67f5ba','#9cffd4','#ffc460','#935100'].includes(r.color));
  return {texts,rects,pips};
}

const vehicle = {id:'orelia_01',faction:'orelia',isVehicle:true,modelKey:'ifv',
  seats:8,hp:100,maxHp:100,moraleState:'Stable'};
const rifles = {id:'orelia_02',faction:'orelia',modelKey:'infantry',carrierId:vehicle.id,
  aliveCount:7,maxCount:8,moraleState:'Stable'};

test('the overhead plate leaves room beyond a prone soldier’s hips for both boots', async () => {
  const view = await projectedView(27, true);
  const rec = addPlateRecord(view,{...rifles,carrierId:null});
  rec.activePose = 'prone';
  rec.soldierSlots = [{visible:true,position:{x:0,y:0,z:-1.7}}];
  paintPlates(view);
  const boots = view.worldToScreen(0,2,-3.05);
  const {x,y,w,h} = view._plateHits[0];
  assert.ok(x > boots.x || x+w < boots.x || y > boots.y+4 || y+h < boots.y-4);
});

test('a spotted command plate clears the drone and stays fixed through its orbit', async () => {
  const view = await projectedView(95);
  const officer = addPlateRecord(view,{id:'severia_1', faction:'severia',modelKey:'officer_drone',
    spottedByOrelia:true,aliveCount:4,maxCount:4,moraleState:'Stable'});
  officer.droneObj = {position:{x:1.1,y:6,z:-1.1}};
  paintPlates(view);
  const {x,y,w,h} = view._plateHits[0];
  const airframe = view.worldToScreen(1.1,8,-1.1);
  assert.ok(y + h < airframe.y - 8);
  officer.droneObj.position = {x:-1.1,y:5,z:1.1};
  paintPlates(view);
  assert.deepEqual([view._plateHits[0].x,view._plateHits[0].y,view._plateHits[0].w,view._plateHits[0].h],[x,y,w,h]);
  officer.unitData.spottedByOrelia=false;
  paintPlates(view);
  assert.equal(view._plateHits.length,0);
});

test('overview cards shrink the painted area while preserving callsigns, sides and padded click targets', async () => {
  for (const overhead of [false,true]) {
    const view = await projectedView(420,overhead);
    view.playerFaction = 'severia';
    const ally = addPlateRecord(view,{...rifles,id:'severia_3',faction:'severia',carrierId:null});
    const enemy = addPlateRecord(view,{...rifles,carrierId:null,alive:true,spottedBySeveria:true});
    const {texts,rects} = paintPlates(view);
    assert.deepEqual(texts.map(t=>t.text),['03','RFL','EN','RFL']);
    assert.ok(texts.every(t=>t.font.includes('12px')));
    for (const {rec,x,y,w,h,color,face} of view._plateHits) {
      assert.equal(color,rec===ally ? '#ff7769' : '#ffce4a');
      assert.ok(rects.some(r=>r.x===face.x && r.y===face.y && r.w===face.w && r.h===face.h));
      assert.ok(face.w*face.h <= 1050 && face.h<=20);
      assert.ok(h>=24 && w>=44 && face.y>y && face.y+face.h<y+h);
      assert.ok(rects.some(r=>r.color===color && r.h===2 && r.w===Math.round(w*7/8)));
      for (const py of [y+1,y+h-1]) {
        assert.equal(view._pickUnitAtScreen(x+w-1,py),rec);
        assert.equal(view._pickUnitAtScreen(x+1,py,true),rec===enemy ? enemy : null);
      }
    }
  }
});

test('local crowding preserves selected detail and reveals private orders only for friendly hover', async () => {
  const view = await projectedView(100);
  const ally = addPlateRecord(view,{...rifles,carrierId:null,holdFire:true});
  const enemy = addPlateRecord(view,{...rifles,id:'severia_1',faction:'severia',carrierId:null,
    variant:'engineer',spottedByOrelia:true,holdFire:true,repairingId:'secret'});
  paintPlates(view);
  assert.equal(view._plateHits[0].label,'Rifles · Ambush');
  const selected = addPlateRecord(view,{...vehicle,modelKey:'tank',seats:0,immobilized:true});
  selected.selected = true;
  const blocked = [];
  paintPlates(view,blocked);
  assert.deepEqual(view._plateHits.map(p=>p.label),['Tank · Tracks out','RFL','ENG']);
  assert.equal(view._plateHits[0].face.h,26);
  for (const [rec,detail] of [[ally,'02  Rifles · Ambush'],[enemy,'EN  Engineers']]) {
    view._hoverWorld.hoverUnitId = rec.id;
    const hovered = [];
    const {texts} = paintPlates(view,hovered);
    assert.ok(texts.some(t=>t.text===detail && t.font.includes('13px')));
    if (rec===enemy) assert.ok(!texts.some(t=>/Repair|Ambush/.test(t.text)));
    assert.deepEqual(hovered.slice(0,-1),blocked);
    const hit = view._plateHits.find(p=>p.rec===rec);
    assert.equal(view._pickUnitAtScreen(hit.x+1,hit.y+1),rec);
  }
});

test('visible threats retain type, timing and emphasis without disclosing orders', async () => {
  const view = await projectedView(440);
  view.followId = vehicle.id;
  addPlateRecord(view,{...vehicle,autoTargetId:'severia_1'});
  const enemy = addPlateRecord(view,{...rifles,id:'severia_1',faction:'severia',spottedByOrelia:true,carrierId:null,holdFire:true});
  for (const [state,label] of [
    [{},'Rifles'], [{modelKey:'breach',assaultTicks:1},'CQB · Assault 2s'],
    [{modelKey:'atgm',assaultTicks:0,firingRevealTicks:5},'ATGM']
  ]) {
    Object.assign(enemy.unitData,state);
    const {rects} = paintPlates(view);
    const {face,color,label:actual} = view._plateHits.find(p=>p.rec===enemy);
    assert.equal(actual,label);
    assert.ok(rects.some(r=>r.color===color && r.x===face.x-1 && r.w===face.w+2));
    view.followId = null;
  }
});

test('empty friendly transports reserve clickable space for capacity and empty seats', async () => {
  const view = await projectedView(90);
  const rec = addPlateRecord(view,{...vehicle,modelKey:'tank',seats:0});
  assert.equal(paintPlates(view).pips.length,0);
  const [tank] = view._plateHits;
  assert.equal(tank.transportBadge,null);
  for (const [modelKey,seats] of [['ifv',8],['btr',8],['recon',3],['cavalry',3]]) {
    rec.unitData = {...vehicle,modelKey,seats};
    const {texts,pips} = paintPlates(view);
    const [plate] = view._plateHits;
    assert.deepEqual(plate.transportBadge,{loaded:false,seats,occupied:0,
      passengerId:null,passengerName:null,text:`0/${seats}`});
    assert.ok(plate.w>tank.w);
    assert.equal(view._pickUnitAtScreen(plate.x+plate.w-4,plate.y+10),rec);
    assert.equal(texts.at(-1).text,`0/${seats}`);
    assert.equal(texts.at(-1).color,'#b8d0d4');
    assert.equal(pips.length,seats);
    assert.ok(pips.every(p=>p.color==='#0a161aaa'));
    view.rosterHoverId = vehicle.id;
    assert.equal(paintPlates(view).texts.at(-1).color,'#101718');
    assert.equal(view._plateHits[0].w,plate.w);
    view.rosterHoverId = null;
  }
});

test('overview transport keeps live seats and reveals the specific model without resizing on boarding', async () => {
  const view = await projectedView(515);
  const carrier = addPlateRecord(view,{...vehicle,shortName:'Marten IFV'});
  view._latestState = {units:[{...rifles,aliveCount:5}]};
  const empty = paintPlates(view);
  const [before] = view._plateHits;
  assert.deepEqual(empty.texts.map(t=>t.text),['01','IFV','0/8']);
  assert.equal(empty.pips.length,8);
  assert.ok(empty.pips.every(p=>p.color==='#648086'));
  carrier.unitData.passengerId = rifles.id;
  view._hoverWorld.hoverUnitId = carrier.id;
  const loaded = paintPlates(view);
  const [after] = view._plateHits;
  assert.deepEqual(after.face,before.face);
  assert.ok(loaded.texts.some(t=>t.text==='01  Marten IFV · 5/8 · Rifles'));
  assert.equal(loaded.pips.filter(p=>p.color==='#9cffd4').length,5);
  assert.equal(view._pickUnitAtScreen(before.x+before.w-1,before.y+12),carrier);
});

test('close and selected overview transports show live squad names and seat pips', async () => {
  for (const height of [45,260]) {
    const view = await projectedView(height);
    const carrier = addPlateRecord(view,{...vehicle,passengerId:rifles.id});
    carrier.selected = height===260;
    // The hidden render record can be stale while the simulation has the current squad.
    addPlateRecord(view,{...rifles,aliveCount:1},false);
    for (const [modelKey,seats,role,occupied,passengerName] of [
      ['ifv',8,'infantry',7,'Rifles'], ['recon',3,'scout',3,'Scouts'], ['cavalry',3,'scout',3,'Scouts']
    ]) {
      Object.assign(carrier.unitData,{modelKey,seats});
      view._latestState = {units:[carrier.unitData,{...rifles,modelKey:role,aliveCount:occupied}]};
      const {texts,pips,rects} = paintPlates(view);
      const [plate] = view._plateHits;
      const text = `${occupied}/${seats} · ${passengerName}`;
      assert.equal(view._plateHits.length,1);
      assert.deepEqual(plate.transportBadge,{loaded:true,seats,occupied,passengerId:rifles.id,passengerName,text});
      assert.doesNotMatch(plate.label,/Aboard/);
      assert.equal(plate.h,26);
      const line = texts.at(-1);
      assert.equal(line.text,text);
      assert.equal(line.y,plate.y+8.5);
      assert.match(line.font,/700 11px/);
      assert.equal(line.color,carrier.selected ? '#ffffff' : '#eafff6');
      const half = ctx.measureText(text).width/2;
      assert.ok(line.x-half>plate.x+33+ctx.measureText(plate.label).width && line.x+half<plate.x+plate.w);
      assert.equal(pips.length,seats);
      assert.equal(pips.filter(p=>p.color===(carrier.selected ? '#9cffd4' : '#67f5ba')).length,occupied);
      assert.ok(pips.every(p=>p.y===plate.y+16 && p.x+p.w<plate.x+plate.w));
      assert.ok(rects.some(r=>r.y===plate.y+23 && r.h===3 && r.w===plate.w));
    }
  }
});

test('embarking removes a visible squad plate and preserves vehicle alerts alongside the badge', async () => {
  const view = await projectedView(90);
  const carrier = addPlateRecord(view,{...vehicle});
  const squad = addPlateRecord(view,{...rifles,carrierId:null});
  paintPlates(view);
  assert.equal(view._plateHits.length,2);
  squad.unitData.carrierId = vehicle.id;
  carrier.selected = true;
  for (const [status,alert] of [[{holdFire:true},'Ambush'],[{repairingId:'ally'},'Repair'],
    [{immobilized:true},'Tracks out'],[{stunnedTicks:1},'Stunned 1s'],[{moraleState:'Pinned'},'Pinned']]) {
    carrier.unitData = {...vehicle,passengerId:rifles.id,...status};
    const {texts,pips} = paintPlates(view);
    assert.equal(view._plateHits.length,1);
    assert.equal(view._plateHits[0].label,'IFV · '+alert);
    assert.equal(texts.at(-1).text,'7/8 · Rifles');
    assert.equal(texts.at(-1).color,'#ffffff');
    assert.equal(pips.filter(p=>p.color==='#9cffd4').length,7);
  }
});

test('a crewless carrier stops advertising seats and the tractor marks a live tow', async () => {
  const view = await projectedView(90);
  const carrier = addPlateRecord(view,{...vehicle,immobilized:true,crewOut:true});
  carrier.selected=true;
  const {pips}=paintPlates(view);
  assert.equal(view._plateHits[0].label,'IFV · Crew out');
  assert.equal(pips.length,0);
  carrier.unitData={...vehicle,towingId:'orelia_7'};
  paintPlates(view);
  assert.equal(view._plateHits[0].label,'IFV · Towing');
});

test('enemy transports disclose no capacity or occupants even with live passenger data', async () => {
  for (const height of [45,260]) {
    const view = await projectedView(height);
    const passenger = {...rifles,id:'severia_02',faction:'severia',carrierId:'severia_01'};
    view._latestState = {units:[passenger]};
    const enemy = addPlateRecord(view,{...vehicle,id:passenger.carrierId,faction:'severia',
      passengerId:passenger.id,moraleState:'Pinned',holdFire:true,spottedByOrelia:true});
    const {texts,pips} = paintPlates(view);
    const [plate] = view._plateHits;
    assert.equal(plate.transportBadge,null);
    assert.equal(plate.label,'IFV · Pinned');
    assert.deepEqual(texts.map(t=>t.text),['EN','IFV · Pinned']);
    assert.equal(pips.length,0);
    Object.assign(enemy.unitData,{passengerId:null,seats:0});
    paintPlates(view);
    assert.equal(view._plateHits[0].w,plate.w);
  }
});

test('transport descriptions exclude convoys and handle incomplete or missing squad records', () => {
  const view = {_unitRecords:new Map()};
  const u = {...vehicle,passengerId:rifles.id};
  assert.equal(describeTransportBadge(view,{...u,isConvoy:true},true),null);
  assert.equal(describeTransportBadge(view,u,false),null);
  assert.equal(describeTransportBadge(view,u,true).text,'8/8 · 02');
  for (const [aliveCount,expected] of [[undefined,6],[0,0],[-1,0],[10,8]]) {
    addPlateRecord(view,{...rifles,aliveCount,maxCount:6},false);
    assert.equal(describeTransportBadge(view,u,true).text,`${expected}/8 · Rifles`);
  }
});

test('loaded transport hit regions stay clear of the HUD and other plates through hover', async () => {
  const view = await projectedView(260);
  view._latestState = {units:[rifles]};
  for (let i=0;i<6;i++) addPlateRecord(view,{...vehicle,id:'orelia_'+i,passengerId:rifles.id});
  const hud = {x:700,y:0,w:580,h:720};
  const blocked = [hud];
  const {texts,pips} = paintPlates(view,blocked);
  assert.equal(view._plateHits.length,6);
  assert.equal(texts.filter(t=>t.text==='7/8').length,6);
  assert.equal(pips.length,48);
  assert.equal(pips.filter(p=>p.color==='#67f5ba').length,42);
  for (const [i,{x,y,w,h,rec}] of view._plateHits.entries()) {
    assert.ok(w<=80);
    assert.deepEqual(blocked[i+1],{x,y,w,h});
    for (const r of blocked.slice(0,i+1)) {
      assert.ok(x>=r.x+r.w || x+w<=r.x || y>=r.y+r.h || y+h<=r.y);
    }
    assert.equal(view._pickUnitAtScreen(x+w-5,y+10),rec);
  }
  view.rosterHoverId = view._plateHits[0].rec.unitData.id;
  const hovered = [hud];
  const hover = paintPlates(view,hovered);
  assert.ok(hover.texts.some(t=>t.text.includes('IFV · 7/8 · Rifles')));
  const detail = hovered.pop();
  assert.deepEqual(hovered,blocked);
  for (const r of blocked) {
    assert.ok(detail.x>=r.x+r.w || detail.x+detail.w<=r.x || detail.y>=r.y+r.h || detail.y+detail.h<=r.y);
  }
});

const { drawSetupZoneOverlay, drawDeployPreview, drawTransportHoverOverlay } = require('./tacticalPreview.js');
const { SETUP_ZONES } = require('./mapData.js');

function overlayCanvas() {
  const strokes = [], fills = [], texts = [], tags = [];
  let points = [], dash = [];
  const record = color => ({color, points:points.slice(), dash, offset:canvas.lineDashOffset});
  const canvas = Object.assign(Object.create(ctx), {
    beginPath() { points = []; },
    moveTo(x,y) { assert.ok(Number.isFinite(x) && Number.isFinite(y)); points.push([x,y]); },
    lineTo(x,y) { this.moveTo(x,y); },
    arc(x,y) { this.moveTo(x,y); },
    setLineDash(pattern) { dash = pattern; },
    stroke() { strokes.push(record(this.strokeStyle)); },
    fill() { fills.push(record(this.fillStyle)); },
    fillText(label,x,y) { texts.push({label,x,y}); }
  });
  return {canvas,strokes,fills,texts,tags,tag:(p,label,color,risk)=>tags.push({p,label,color,risk})};
}

function deployment() {
  const infantry = {...rifles,alive:true,carrierId:null,x:-20,y:0,z:240,hullYaw:Math.PI,waypoints:[]};
  const carrier = {...vehicle,alive:true,x:10,y:0,z:250,waypoints:[]};
  const house = {id:'house',x:0,z:235,width:10,depth:8,rotY:Math.PI/2,stories:2,garrisonIds:[]};
  const state = {phase:'deploy',units:[infantry,carrier],buildings:[house],smokes:[],forests:[],props:[]};
  const view = Object.assign(Object.create(BattleRenderer.prototype), {
    playerFaction:'orelia',selectedUnitIds:new Set([infantry.id]),_latestState:state,
    _unitRecords:new Map(),_buildingRecords:new Map(),_forestRecords:new Map(),_hoverWorld:{}
  });
  return {view,state,infantry,carrier,house};
}

const ground = (x,z) => ({x,y:z,visible:true});

test('setup fronts follow the exact faction bounds, with a visible marker clear of panels', () => {
  for (const side of ['orelia','severia']) {
    const {canvas,strokes,texts} = overlayCanvas();
    const {minX,maxX,minZ,maxZ} = SETUP_ZONES[side];
    const front = (side==='orelia' ? minZ : maxZ)+320;
    const blocked = [{x:350,y:0,w:260,h:640}];
    drawSetupZoneOverlay(canvas,{phase:'deploy'},side,(x,z)=>ground(x+480,z+320),960,640,blocked);
    const line = strokes.find(s=>s.color==='#ffce4a');
    assert.deepEqual(line.points.slice(0,2),[[minX+480,front],[minX+496,front]]);
    assert.deepEqual(line.points.at(-1),[maxX+480,front]);
    assert.ok(strokes.some(s=>s.color==='#6be8ff' && s.dash.length));
    assert.equal(texts[0].label,'SETUP ZONE');
    assert.ok(texts[0].x<301 || texts[0].x>659);
  }
});

test('deploy preview switches live cutaways, preserves rubble and keeps paused frames animated', () => {
  const {view,house} = deployment();
  const variants = {intact:{visible:true},cutaway2:{},rubbled:{}};
  view._buildingRecords.set(house.id,{variants,activeVariant:'intact'});
  const preview = {buildingId:house.id,x:house.x,z:house.z};
  view.setDeployPreview(preview);
  assert.notEqual(view._deployPreview,preview);
  assert.ok(variants.cutaway2.visible && !variants.intact.visible && view._redraw);
  view._redraw = false;
  assert.equal(view._canDeferFrame(8),false);
  view.setDeployPreview(null);
  assert.ok(variants.intact.visible && !variants.cutaway2.visible);
  assert.equal(view._deployPreview,null);
  house.rubbled = true;
  view.setDeployPreview(preview);
  assert.ok(variants.rubbled.visible && !variants.cutaway2.visible);
  view.setDeployPreview();
  assert.equal(view._deployPreview,null);
});

test('deployment fan follows first hits, separates shadows and draws cover dots and reach', () => {
  const {state,view,infantry} = deployment();
  const rays = [false,true,true,false,true,false].map((blocked,i)=>({
    endX:i,endZ:140,hitX:i,hitZ:blocked?200:140,blocked
  }));
  const coverSpots = ['sandbag','hedge','trench','forest','scrub','field'].map((coverKind,x)=>({x,z:240,coverKind}));
  for (const losArc of [rays,{rays}]) {
    const {canvas,strokes,fills,tag,tags} = overlayCanvas();
    view.setDeployPreview({unitId:infantry.id,x:2,z:240,losArc,coverSpots});
    drawDeployPreview(canvas,state,view,null,ground,tag,1);
    const fan = fills.find(f=>f.color==='rgba(58, 240, 148, 0.20)');
    assert.deepEqual(fan.points,[[2,240],...rays.map(r=>[r.hitX,r.hitZ])]);
    const shadows = fills.filter(f=>f.color==='rgba(235, 76, 68, 0.16)');
    assert.equal(shadows.length,2);
    assert.ok(shadows[0].points.some(([x,z])=>x===1 && z===140));
    assert.ok(strokes.some(s=>s.dash.length && s.points.length===rays.length));
    assert.ok(strokes.some(s=>s.color==='#3ef294' && s.points.length===40));
    for (const color of ['#32f288','#f5bc36','#e57a4c']) assert.ok(fills.some(f=>f.color===color));
    assert.equal(tags[0].label,'HIGH COVER · 3/6');
  }
});

test('selection shows live LOS only for a single friendly on foot or vehicle, drag adds a ghost', () => {
  const {view,state,infantry,carrier} = deployment();
  const draw = () => {
    const out = overlayCanvas();
    drawDeployPreview(out.canvas,state,view,null,ground,out.tag);
    return out;
  };
  infantry.weaponRange = 110;
  const fan = draw();
  assert.deepEqual(fan.fills[0].points[0],[-20,240]);
  assert.ok(fan.strokes.some(s=>s.dash.length && s.points.some(([,z])=>Math.abs(z-130)<1)));
  assert.equal(fan.tags.length,0);
  for (const change of [{alive:false},{carrierId:carrier.id},{faction:'severia'}]) {
    state.units[0] = {...infantry,...change};
    assert.equal(draw().fills.length,0);
  }
  state.units[0] = infantry;
  view.selectedUnitIds.add(carrier.id);
  assert.equal(draw().fills.length,0);
  view._rightDrag = {anchorX:8,anchorZ:260,facingYaw:0,coverSpots:[{x:8,z:260,coverKind:'hedge',coverQuality:'medium'}]};
  const drag = draw();
  assert.deepEqual(drag.fills[0].points[0],[8,260]);
  assert.equal(drag.tags[0].label,'MEDIUM COVER · 1/1');
  assert.ok(drag.fills.some(f=>f.color==='#f5bc36'));
  view._rightDrag = null;
  view.selectedUnitIds.delete(infantry.id);
  assert.deepEqual(draw().fills[0].points[0],[carrier.x,carrier.z]);
});

test('invalid placement, garrison footprint and pre-board carrier have distinct rings and labels', () => {
  const {state,view,infantry,carrier,house} = deployment();
  function draw(props) {
    const out = overlayCanvas();
    drawDeployPreview(out.canvas,state,view,{unitId:infantry.id,x:0,z:235,...props},ground,out.tag,.3);
    return out;
  }
  const invalid = draw({valid:false,buildingId:house.id,reason:'WATER'});
  assert.equal(invalid.tags[0].label,'WATER');
  assert.ok(invalid.tags[0].risk);
  assert.ok(invalid.strokes.some(s=>s.color==='#ff5a4a' && s.points.length===4));
  assert.equal(draw({valid:false}).tags[0].label,'OUTSIDE SETUP ZONE');
  const garrison = draw({buildingId:house.id});
  assert.equal(garrison.tags[0].label,'GARRISON');
  const footprint = garrison.strokes.find(s=>s.color==='#4cebff' && s.points.length===4);
  assert.deepEqual(footprint.points.map(([x,y])=>[Math.round(x),Math.round(y)]),[[4,230],[4,240],[-4,240],[-4,230]]);
  const boarding = draw({boardVehicleId:carrier.id});
  assert.equal(boarding.tags[0].label,'PRE-BOARD');
  assert.ok(boarding.strokes.some(s=>s.color==='#5cf2b4' && s.dash.length && s.points[0][0]===infantry.x));
  assert.equal(boarding.tags[0].p.x,carrier.x);
});

test('missing snap dots use simulated survivor positions, with a renderer fallback for partial records', () => {
  const {view,infantry,state} = deployment();
  const sim = createGameState({oreliaLoadout:['otf_rifle']});
  const u = sim.units.find(unit=>unit.faction==='orelia' && !unit.isVehicle);
  const out = overlayCanvas();
  const preview = {unitId:u.id,x:u.x,z:u.z,yaw:u.hullYaw,losArc:[]};
  drawDeployPreview(out.canvas,sim,view,preview,ground,out.tag);
  const dots = out.fills.filter(f=>f.points.length===1);
  assert.equal(dots.length,u.aliveCount);
  const fallback = overlayCanvas();
  view._computeCoverSpots = (x,z,yaw,count)=>{
    assert.deepEqual([x,z,yaw,count],[5,250,0,infantry.aliveCount]);
    return [{x:4,z:249,coverKind:'scrub'}];
  };
  drawDeployPreview(fallback.canvas,state,view,{unitId:infantry.id,x:5,z:250,yaw:0,losArc:[]},ground,fallback.tag);
  assert.deepEqual(fallback.fills.find(f=>f.color==='#f5bc36').points,[[4,249]]);
});

test('transport hover normalizes statuses, pulses and tethers only eligible friendly squads', () => {
  const {state,view,infantry,carrier} = deployment();
  const draw = elapsed => {
    const out = overlayCanvas();
    drawTransportHoverOverlay(out.canvas,state,view,ground,out.tag,elapsed);
    return out.strokes;
  };
  for (const status of ['eligible','approach','embark','ineligible','full']) {
    view.setTransportHover(carrier.id,status);
    const eligible = !['ineligible','full'].includes(status);
    assert.equal(view._transportHover.eligible,eligible);
    assert.equal(view._transportHover.needsApproach,status==='approach');
    const strokes = draw(0);
    const color = eligible ? '#48f5a2' : '#ff5e52';
    const ring = list=>list.find(s=>s.color===color && s.points.length===40);
    assert.notDeepEqual(ring(strokes).points,ring(draw(.2)).points);
    assert.equal(strokes.some(s=>s.dash.length),eligible);
    if (!eligible) assert.ok(strokes.some(s=>s.color===color && s.points.length===4));
  }
  state.phase = 'battle';
  state.units.push({...infantry,id:'enemy',faction:'severia'},{...infantry,id:'dead',alive:false},
    {...infantry,id:'aboard',carrierId:carrier.id});
  view.selectedUnitIds.clear();
  const info = {eligible:true,needsApproach:true,fromUnitIds:state.units.map(u=>u.id),seats:8,occupied:0};
  view.setTransportHover(carrier.id,info);
  assert.deepEqual(view._transportHover,{...info,vehicleId:carrier.id});
  assert.ok(view._redraw);
  view._redraw = false;
  assert.equal(view._canDeferFrame(8),false);
  const tethers = t=>draw(t).filter(s=>s.color==='#48f5a2' && s.dash.length);
  assert.equal(tethers(0).length,1);
  assert.notEqual(tethers(0)[0].offset,tethers(.15)[0].offset);
  assert.deepEqual(tethers(0)[0].points,[[-20,240],[10,250]]);
  carrier.faction = 'severia';
  assert.equal(draw(0).length,0);
  carrier.faction = 'orelia';
  carrier.alive = false;
  assert.equal(draw(0).length,0);
  view.setTransportHover(null);
  assert.equal(view._transportHover,null);
});

function inputView(callbacks) {
  const setup = deployment();
  const {view,state,infantry,carrier} = setup;
  Object.assign(view,{
    callbacks, canvas:{style:{},getBoundingClientRect:()=>({left:72,top:34}),addEventListener(){}},
    _plateHits:[],_targetRingGroup:{},_fireConeMesh:{},_fireConeBorder:{},_coverDotPool:[],
    screenToWorld:()=>({x:2,y:0,z:235}),_pickBuildingAtWorld:()=>null,
    _unitTouches:()=>false,_computeCoverSpots:()=>[]
  });
  for (const u of state.units) {
    const rec = {id:u.id,faction:u.faction,unitData:u,root:{visible:true,position:u}};
    view._unitRecords.set(u.id,rec);
    view._plateHits.push({rec,x:u===infantry?100:200,y:160,w:95,h:26});
  }
  const oldWindow = globalThis.window;
  try {
    globalThis.window = {addEventListener(){}};
    view._bindInputEvents();
  } finally {
    if (oldWindow) globalThis.window = oldWindow;
    else delete globalThis.window;
  }
  const event = (x,button=0,shiftKey=false)=>({
    pointerId:1,clientX:x+72,clientY:204,button,shiftKey,target:view.canvas,preventDefault(){}
  });
  return {...setup,event};
}

test('a friendly plate anchors the order at the hull and deploy aim ends on release and cancellation', () => {
  const orders = [], aims = [];
  const {view,carrier,event} = inputView({onRightClickOrder:o=>orders.push(o),onDeployAim:a=>aims.push(a)});
  view._pickBuildingAtWorld = ()=>({id:'behind',x:7,z:200});
  view._onPointerDown(event(210,2));
  view._onPointerMove(event(230,2));
  view._onPointerUp(event(230,2));
  assert.deepEqual(aims.map(a=>[a.active,a.dragged]),[[true,false],[true,true],[false,true]]);
  for (const a of [...aims,...orders]) {
    assert.deepEqual([a.x,a.z,a.friendlyUnitId,a.buildingId],[carrier.x,carrier.z,carrier.id,null]);
  }
  assert.equal(orders[0].targetUnitId,null);
  assert.equal(orders[0].facingYaw,aims.at(-1).facingYaw);
  view._onPointerDown(event(210,2));
  view.cancelGesture();
  assert.equal(aims.at(-1).active,false);
  assert.equal(orders.length,1);
  carrier.faction = 'severia';
  carrier.spottedByOrelia = true;
  view._unitRecords.get(carrier.id).faction = carrier.faction;
  view._onPointerDown(event(210,2));
  view._onPointerUp(event(210,2));
  assert.equal(orders[1].targetUnitId,carrier.id);
  assert.equal(orders[1].friendlyUnitId,null);
});

test('same-cell hover reports plate and building changes, local coordinates and one leave', () => {
  const events = [];
  const {view,event,infantry,carrier,house} = inputView({onHoverWorld:e=>events.push(e)});
  for (const x of [110,115,210,215]) view._onPointerMove(event(x));
  assert.deepEqual(events.map(e=>e.friendlyUnitId),[infantry.id,carrier.id]);
  const hover = events[1];
  assert.deepEqual([hover.screenX,hover.screenY,hover.localX,hover.localY,hover.clientX,hover.clientY,hover.left],
    [210,170,210,170,282,204,false]);
  view._pickBuildingAtWorld = ()=>house;
  view._onPointerMove(event(215));
  assert.equal(events[2].buildingId,house.id);
  view._onPointerLeave();
  view._onPointerLeave();
  assert.equal(events.length,4);
  assert.equal(events.at(-1).left,true);
  for (const key of ['hoverUnitId','friendlyUnitId','buildingId']) assert.equal(events.at(-1)[key],null);
  assert.equal(hover.hoverUnitId,carrier.id);
});

test('deploy drag ignores its own plate, delivers drop or cancel, and preserves clicks and marquees', () => {
  const drags = [], selections = [];
  const {view,event,infantry,carrier,house} = inputView({
    onDeployDrag:d=>drags.push(d),onSelectUnits:(ids,opts)=>selections.push({ids,...opts})
  });
  view._plateHits[0].w = 180; // Source overlaps the destination plate.
  view._pickBuildingAtWorld = ()=>house;
  view._onPointerDown(event(110));
  view._onPointerMove(event(116));
  view._onPointerUp(event(116));
  assert.deepEqual(selections[0].ids,[infantry.id]);
  assert.equal(drags.length,0);
  view._onPointerDown(event(203));
  view._onPointerMove(event(210));
  view._onPointerUp(event(215));
  assert.deepEqual(drags,['move','drop'].map(phase=>({phase,unitId:infantry.id,x:2,z:235,
    buildingId:house.id,friendlyUnitId:carrier.id})));
  assert.equal(selections.length,1);
  view._onPointerDown(event(110));
  view._onPointerMove(event(130));
  view.cancelGesture();
  assert.equal(drags.at(-1).phase,'cancel');
  for (const [x,shift] of [[40,false],[110,true]]) {
    view._onPointerDown(event(x,0,shift));
    view._onPointerUp(event(290,0,shift));
    assert.equal(selections.at(-1).box,true);
    assert.equal(selections.at(-1).additive,shift);
  }
  assert.equal(drags.length,4);
});

test('boarding routes and plate alerts follow live friendly targets and yield to suppression', async () => {
  const view = await projectedView(220);
  const state = view._latestState = createGameState({autoStartBattle:true});
  const u = state.units.find(u=>u.faction==='orelia' && !u.isVehicle);
  const target = {...vehicle,alive:true,id:'orelia_carrier',x:15,z:0,y:0};
  state.units.push(target);
  Object.assign(u,{x:0,z:0,y:0,boardTargetId:target.id,carrierId:null,
    waypoints:[{x:8,z:4},{x:12,z:0}],moraleState:'Stable'});
  view._unitRecords.set(u.id,{id:u.id,faction:u.faction,unitData:u,root:{visible:true,position:u}});
  view.selectedUnitIds.add(u.id);
  const {canvas,strokes} = overlayCanvas();
  const tags = [];
  view._drawRoutes(canvas,tags);
  const approach = strokes.find(s=>s.color==='#48f5a2' && s.dash.length);
  assert.equal(approach.points.length,3);
  const end = view.worldToScreen(target.x,getElevationAt(target.x,target.z)+.4,target.z);
  assert.deepEqual(approach.points.at(-1),[end.x,end.y]);
  assert.ok(tags.some(t=>t.label==='BOARDING'));
  paintPlates(view);
  assert.match(view._plateHits[0].label,/Boarding/);
  u.moraleState = 'Pinned';
  paintPlates(view);
  assert.match(view._plateHits[0].label,/Pinned/);
  target.alive = false;
  tags.length = 0;
  view._drawRoutes(canvas,tags);
  assert.ok(!tags.some(t=>t.label==='BOARDING'));
});

test('quiet labels keep selection, hover, warnings and all visible enemies, without stale hit areas',async()=>{
  const view=await projectedView(190);
  for(let i=0;i<5;i++) {
    const faction=i===4?'severia':'orelia', id=faction+'_'+i;
    const position={x:12*i-24,y:4,z:0};
    view._unitRecords.set(id,{id,faction,selected:i===1,root:{visible:true,position},soldierSlots:[],
      unitData:{id,faction,spottedByOrelia:true,modelKey:'infantry',aliveCount:4,maxCount:5,moraleState:i===2?'Pinned':'Stable'}});
  }
  view._hoverWorld.hoverUnitId='orelia_3';
  for(const quiet of [false,true,false]){
    view.quietLabels=quiet;
    drawUnitPlates(view,ctx,[],1280,720);
    assert.equal(view._plateHits.length,quiet?4:5);
    assert.equal(view._plateHits.some(h=>h.rec.id==='orelia_0'),!quiet);
  }
});

test('smoke leaves a brief fixed report, entrance fights never create targetable ghost cards',()=>{
  const enemy={id:'e',faction:'severia',alive:true,x:97,z:80,spottedByOrelia:false,
    lastKnownPos:{orelia:{x:22,z:30,tick:15}}};
  const state={phase:'battle',units:[enemy],tick:20,smokes:[{x:22,z:31,radius:9,density:1}]};
  const rec={unitData:enemy,root:{visible:false}};
  const reports=[],anchors=[];
  const view={_latestState:state,_hoverWorld:{},playerFaction:'orelia',camHeight:90,
    worldToScreen(x,y,z){anchors.push([x,z]);return {visible:true,x:320,y:250}},
    _unitRecords:new Map([['e',rec]]),_plateHits:[]};
  const canvas=Object.create(ctx);
  canvas.fillText=text=>reports.push(text);
  const draw=()=>drawUnitPlates(view,canvas,[],1280,720);
  draw();
  assert.deepEqual(anchors,[[22,30]]);
  assert.match(reports.pop(),/LAST SEEN/);
  state.tick=136;
  draw();
  assert.equal(reports.length,0);
  enemy.entranceContact=true;
  rec.root.visible=true;
  rec.root.position={x:97,z:80};
  draw();
  assert.match(reports.pop(),/IN CONTACT/);
  assert.deepEqual(view._plateHits,[]);
});

test('a shared APC counts both squads on its compact and expanded seat badge',async()=>{
  const view=await projectedView(46);
  const carrier=addPlateRecord(view,{...vehicle,modelKey:'btr',seats:8,passengerId:'atgm'});
  view._latestState={units:[carrier.unitData,
    {id:'atgm',carrierId:vehicle.id,alive:true,aliveCount:3,modelKey:'atgm'},
    {id:'hq',carrierId:vehicle.id,alive:true,aliveCount:4,modelKey:'officer_drone'}]};
  const {texts,pips}=paintPlates(view);
  assert.ok(texts.some(t=>t.text==='7/8 · 2 teams'));
  assert.equal(pips.filter(p=>p.color==='#67f5ba').length,7);
  view.camHeight=515;
  assert.ok(paintPlates(view).texts.some(t=>t.text==='7/8'));
});

test('a selected wide rifle formation fits against the roster without a leader across HQ',()=>{
  const point={x:237,y:220};
  const panels=[{x:12,y:77,w:171,h:362},{x:232,y:77,w:816,h:110}];
  const models=[{x:138,y:178,w:185,h:80},{x:220,y:267,w:136,h:128},{x:359,y:294,w:112,h:112}];
  const box=placePlate(point,113,26,45,{w:1280,h:720},panels,models);
  assert.ok(box.x>=326 && box.x-point.x<100);
  assert.ok(box.y<=point.y && box.y+box.h>=point.y);
});

test('selection, acquired target, incoming fire and distress get first choice without hover churn',async()=>{
  const view=await projectedView(330);
  const records=[];
  for (let i=0;i<5;i++) {
    const faction=i===2 || i===3 ? 'severia' : 'orelia';
    records.push(addPlateRecord(view,{...rifles,carrierId:null,id:faction+'_'+i,faction,
      spottedByOrelia:true,alive:true,moraleState:i===1?'Pinned':'Stable',firingRevealTicks:i===2?1:0}));
  }
  records[4].selected=true;
  view.followId=records[4].id;
  records[4].unitData.autoTargetId=records[3].id;
  const layout=()=>view._plateHits.map(p=>[p.rec.id,p.x,p.y,p.w,p.h]);
  paintPlates(view);
  const before=layout();
  assert.deepEqual(before.map(a=>a[0]),records.map(r=>r.id).reverse());
  for (const rec of records) {
    view._hoverWorld.hoverUnitId=rec.id;
    paintPlates(view);
    assert.deepEqual(layout(),before);
  }
});

test('both factions use only their own recent observation, with no live position or target after LOS loss',()=>{
  for (const side of ['orelia','severia']) {
    const foe=side==='orelia'?'severia':'orelia';
    const field=side==='orelia'?'spottedByOrelia':'spottedBySeveria';
    const fix={x:18,z:29,tick:60};
    const u={id:foe+'_2',faction:foe,alive:true,modelKey:'infantry',moraleState:'Stable',
      lastKnownPos:{[side]:fix,[foe]:{x:79,z:-30,tick:109}},[field]:true,
      get x(){assert.fail('read hidden x')},get z(){assert.fail('read hidden z')}};
    const state={phase:'battle',tick:120,units:[u]};
    const anchors=[];
    const view={playerFaction:side,_latestState:state,_hoverWorld:{hoverUnitId:u.id},camHeight:90,
      _unitRecords:new Map(),_plateHits:[],worldToScreen(x,y,z){
        anchors.push([x,z]);return {visible:true,x:640,y:360};
      }};
    const rec=addPlateRecord(view,u);
    assert.equal(paintPlates(view).texts.at(-1).text,'Rifles');
    assert.equal(view._plateHits.length,1);
    anchors.length=0;
    // Even a stale visible, selected render record cannot override fog.
    rec.selected=true;
    for (const flag of [false,undefined]) {
      u[field]=flag;
      assert.deepEqual(paintPlates(view).texts.map(t=>t.text),['LAST SEEN  2s']);
      assert.deepEqual(anchors.splice(0),[[18,29]]);
      assert.deepEqual(view._plateHits,[]);
    }
    assert.deepEqual(paintPlates(view,[{x:610,y:350,w:60,h:24}]).texts,[],
      'do not attach a lost report to the live button covering its marker');
    anchors.length=0;
    for (const tick of [59,180,1000]) {
      state.tick=tick;
      assert.deepEqual(paintPlates(view).texts,[]);
    }
    state.tick=120;
    for (const invalid of [null,{...fix,x:NaN},{...fix,z:Infinity},{...fix,tick:NaN}]) {
      u.lastKnownPos[side]=invalid;
      assert.deepEqual(paintPlates(view).texts,[]);
    }
    assert.deepEqual(anchors,[]);
  }
});

test('overview caps and merges reports, skips expired positions and reuses measured widths',()=>{
  let projections=0, measures=0;
  const units=Array.from({length:80},(_,i)=>({id:'severia_'+i,faction:'severia',spottedByOrelia:false,
    lastKnownPos:{orelia:{x:100+100*(i>>1),z:300,tick:i<18?100+i:0}}}));
  const view={_latestState:{phase:'battle',units,tick:140},_plateHits:[],_unitRecords:new Map(),
    camHeight:420,playerFaction:'orelia',_hoverWorld:{},
    worldToScreen(x,y,z){projections++;return {x,y:z,visible:true}}};
  const canvas=Object.assign(Object.create(ctx),{measureText(t){measures++;return {width:t.length*7}}});
  const blocked=[];
  drawUnitPlates(view,canvas,blocked,1280,720);
  assert.equal(projections,18);
  assert.equal(blocked.filter(b=>b.w>14).length,6);
  assert.equal(blocked.filter(b=>b.w===14 && b.h===14).length,6);
  assert.ok(blocked[0].x>800,'most recent report wins');
  measures=0;
  drawUnitPlates(view,canvas,[],1280,720);
  assert.equal(measures,0);
  assert.deepEqual(view._plateHits,[]);
});

test('12-man teams, queued seats, cancellation and full carriers remain readable and clickable at both resolutions',async()=>{
  const state=createGameState({oreliaLoadout:['otf_rifle','otf_btr'],severiaLoadout:['sga_rifle','sga_ifv']});
  for (const [teamType,carType] of [['otf_rifle','otf_btr'],['sga_rifle','sga_ifv']]) {
    const team=state.units.find(u=>u.typeId===teamType), car=state.units.find(u=>u.typeId===carType);
    assert.equal(team.aliveCount,12);
    assert.equal(car.seats,12);
    for (const [w,h,height] of [[1280,720,26],[1920,1080,30]]) {
      const view=await projectedView(92);
      Object.assign(view,{_viewW:w,_viewH:h,playerFaction:car.faction,_latestState:state});
      const squad=addPlateRecord(view,team), carrier=addPlateRecord(view,car);
      squad.selected=true;
      const paint=()=>{
        const out=overlayCanvas();
        drawUnitPlates(view,out.canvas,[{x:0,y:0,w,h:90},{x:w-290,y:h-200,w:290,h:200}],w,h);
        for (const hit of view._plateHits) {
          assert.equal(hit.h,height);
          assert.equal(view._pickUnitAtScreen(hit.x+hit.w-2,hit.y+hit.h/2),hit.rec);
        }
        return out.texts.map(t=>t.label);
      };
      assert.ok(paint().includes('12/12'));
      const board={cmd:'BOARD',unitIds:[car.id,team.id],vehicleId:car.id,faction:car.faction};
      view.plannedOrders=[board];
      assert.ok(paint().includes('0/12 +12 boarding'));
      view.plannedOrders.push({orderType:'STOP',unitIds:[team.id],faction:car.faction});
      assert.ok(paint().includes('0/12'));
      view.plannedOrders=null;
      team.boardTargetId=car.id;
      assert.ok(paint().includes('0/12 +12 boarding'));
      team.boardTargetId=null;
      team.carrierId=car.id;
      car.passengerId=team.id;
      assert.ok(paint().includes('12/12 · Rifles'));
      assert.deepEqual(view._plateHits.map(p=>p.rec),[carrier]);
      team.carrierId=car.passengerId=null;
    }
  }
});

test('facing fill and outline both point along the order on land and after a pontoon snap',async()=>{
  const THREE=await import('three');
  const view=Object.assign(Object.create(BattleRenderer.prototype),{previewGroup:new THREE.Group()});
  view._buildTacticalPreviewGizmos();
  for (const destination of [null,{x:276,z:4}]) for (const facingYaw of [0,Math.PI,Math.PI/2,-Math.PI/2]) {
    view._rightDrag={anchorX:252,anchorZ:destination?4:90,destination,facingYaw};
    view._updateRightDragGizmos();
    for (const mesh of [view._fireConeMesh,view._fireConeBorder]) {
      assert.equal(mesh.position.x,destination?.x ?? 252);
      const pos=mesh.geometry.attributes.position;
      for (let i=1;i<pos.count;i++) {
        const v=new THREE.Vector3().fromBufferAttribute(pos,i).applyQuaternion(mesh.quaternion);
        if (v.length()<.01) continue;
        assert.ok(v.x*Math.sin(facingYaw)+v.z*Math.cos(facingYaw)>19);
      }
    }
  }
});

test('adaptive labels distinguish recent combat from quiet units at intermediate zoom',async()=>{
  const view=await projectedView(190);
  const ally=addPlateRecord(view,{...rifles,carrierId:null});
  const u=ally.unitData;
  view._latestState={tick:48,units:[u]};
  const label=()=>{
    paintPlates(view);
    return view._plateHits[0]?.label;
  };
  assert.equal(label(),'RFL');
  u.firingRevealTicks=1;
  assert.equal(label(),'Rifles');
  view.quietLabels=true;
  assert.equal(label(),'Rifles');
  Object.assign(u,{firingRevealTicks:0,recentAttackerId:'severia_1',returnUntilTick:49});
  assert.equal(label(),'Rifles');
  view._latestState.tick=49;
  assert.equal(label(),undefined);
  u.moraleState='Pinned';
  assert.equal(label(),'Rifles · Pinned');
  view.compactLabels=true;
  assert.equal(label(),'RFL · Pinned');
  ally.selected=true;
  assert.equal(label(),'Rifles · Pinned');
});

test('display preferences ignore unknown or malformed saved fields',()=>{
  const {validDisplay}=require('./hudPreferences.js');
  assert.deepEqual(validDisplay(null),{scale:'100',roster:'full',labels:'auto'});
  assert.deepEqual(validDisplay({scale:900,roster:'narrow',labels:'x',simSpeed:2}),
    {scale:'100',roster:'narrow',labels:'auto'});
});
