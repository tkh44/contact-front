'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { buildTaskForce, createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
const { getCrossingAt, getElevationAt, getGroundElevationAt, getTerrainTypeAt, isWaterAt,
  PONTOON_BOUNDS, INITIAL_BUILDINGS, INITIAL_PROPS, ROAD_SEGMENTS } = require('./mapData.js');
const { segmentIntersectsBox2D } = require('./buildingFootprint.js');
const { computeAiCommands } = require('./aiCommander.js');
const { openingOrders } = require('./openingOrders.js');
const { buildSiverskCrossings, buildTrestleFallback } = require('./siverskCrossings.js');

test('rail quarter has continuous traffic lanes and fits inside the garrison mask', () => {
  assert.ok(INITIAL_BUILDINGS.length <= 32);
  assert.ok(INITIAL_BUILDINGS.filter(b=>b.garrisonable && b.z<0).length >= 18);
  for (const {x1,z1,x2,z2,halfWidth} of ROAD_SEGMENTS) {
    assert.ok(halfWidth >= 6.5);
    for (const b of INITIAL_BUILDINGS) assert.ok(!segmentIntersectsBox2D(x1,z1,x2,z2,b,halfWidth), b.id);
    for (const p of INITIAL_PROPS) {
      const dx=x2-x1, dz=z2-z1;
      const t=Math.min(1,Math.max(0,((p.x-x1)*dx+(p.z-z1)*dz)/(dx*dx+dz*dz)));
      assert.ok(Math.hypot(p.x-x1-t*dx,p.z-z1-t*dz) >= halfWidth+p.radius, p.id);
    }
  }
});

test('pontoon deck joins both banks and the two static crossings batch independently', async () => {
  const {Group}=await import('three');
  const parent = new Group();
  buildSiverskCrossings(parent);
  assert.equal(parent.children.length,2);
  for (const mesh of parent.children) {
    assert.ok(mesh.isInstancedMesh && mesh.count > 100);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
  }
  const {minX,maxX,minZ,maxZ,deckY}=PONTOON_BOUNDS;
  for(let x=minX; x<=maxX; x++) {
    for (const z of [minZ,maxZ]) assert.equal(getGroundElevationAt(x,z),deckY);
    for(let z=minZ; z<=maxZ; z++) {
      assert.equal(getCrossingAt(x,z),PONTOON_BOUNDS);
      assert.equal(getElevationAt(x,z),deckY);
      assert.equal(getTerrainTypeAt(x,z),'bridge');
    }
  }
  assert.equal(getCrossingAt(minX-1,0),null);
  assert.equal(getCrossingAt(maxX+1,0),null);
  assert.ok(isWaterAt(minX-1,0) && isWaterAt(maxX+1,0));
});

for (const side of ['orelia','severia']) {
  const home=side==='orelia'?1:-1;
  const battle = () => createGameState({autoStartBattle:true, playerFaction:side,
    [side+'Loadout']:buildTaskForce(side,'mobile')});
  test(side+' cavalry stages on the dry approach to the ford and orders leave the boarding file alone',()=>{
    const state=battle();
    state.tick=1;
    const own=state.units.filter(u=>u.faction===side);
    const car=own.find(u=>u.variant==='cavalry');
    const ride=computeAiCommands(state,side).find(c=>c.orderType==='RIDE' && c.unitIds.includes(car.id));
    assert.ok(ride && ride.x===-312 && ride.z*home>50);
    stepGameState(state,[ride]);
    const ids=openingOrders(state,side,'pontoon',[],[]).flatMap(o=>o.unitIds);
    assert.ok(ids.length && ride.unitIds.every(id=>!ids.includes(id)));
  });
  test(side+' two vehicles enter and leave the same pontoon without changing lanes or touching water',()=>{
    const state=battle();
    const pair=state.units.filter(u=>u.faction===side && u.isVehicle && u.variant!=='cavalry');
    assert.equal(pair.length,2);
    for(const u of state.units) u.holdFire=true;
    pair.forEach((u,i)=>Object.assign(u,{x:273+i*6,z:80*home,y:getElevationAt(273+i*6,80*home)}));
    const move={cmd:'ORDER_UNITS',faction:side,orderType:'MOVE',unitIds:pair.map(u=>u.id),x:276,z:2};
    stepGameState(state,[move]);
    for(const u of pair) assert.ok(Math.abs(u.waypoints.at(-1).x-276)<4);
    for (let t=0;t<35*SIM_TICK_RATE && pair.some(u=>u.waypoints.length);t++) {
      stepGameState(state);
      for (const u of pair) assert.ok(!isWaterAt(u.x,u.z) && u.x>250);
    }
    for (const u of pair) assert.equal(getCrossingAt(u.x,u.z),PONTOON_BOUNDS);
    stepGameState(state,[{...move,z:-78*home}]);
    for(let t=0;t<35*SIM_TICK_RATE && pair.some(u=>u.waypoints.length);t++) {
      stepGameState(state);
      for (const u of pair) assert.ok(!isWaterAt(u.x,u.z) && u.x>250);
    }
    assert.ok(pair.every(u=>u.z*home<-65));
  });
}

test('a supported eastern probe releases armor only once rifles have mounted and recon is ahead', () => {
  const roster = ['otf_command','otf_rifle','otf_support','otf_tank','otf_btr','otf_scout','otf_recon'];
  const state = createGameState({autoStartBattle:true, oreliaLoadout:roster});
  const find = type => state.units.find(u=>u.typeId===type);
  const car = find('otf_recon'), tank = find('otf_tank'), rifle = find('otf_rifle');
  const plan = () => computeAiCommands(state,'orelia');
  const moves = unit => plan().find(c=>c.cmd==='ORDER_UNITS' && c.unitIds.includes(unit.id));
  stepGameState(state);
  assert.equal(moves(car).x,PONTOON_BOUNDS.centerX);
  const contact = find('sga_scout');
  const saved = {...contact};
  Object.assign(contact, {x:278,z:-44,spottedByOrelia:true});
  assert.equal(moves(car),undefined,'do not sprint into a known ambush');
  Object.assign(contact,saved);
  while (state.timeSec < 32.5) stepGameState(state,plan());
  assert.equal(rifle.carrierId,find('otf_btr').id);
  assert.ok(moves(tank),'escorted column can leave before the default armor wave');
  const forwardZ = car.z;
  car.z = 210;
  assert.equal(moves(tank),undefined);
  car.z = forwardZ;
  rifle.carrierId = null;
  find('otf_btr').passengerId = null;
  assert.equal(moves(tank),undefined,'empty transport does not constitute an escort');
});

test('a quiet tied front releases just one Siversk guard and respects renewed contact', () => {
  const state=createGameState({seed:9945,autoStartBattle:true,oreliaLoadout:['otf_support','otf_atgm']});
  const own=state.units.filter(u=>u.faction==='orelia');
  state.tick=35*350-5;
  state.timeSec=state.tick/SIM_TICK_RATE;
  state.scores.orelia=state.scores.severia=65;
  state.factions.orelia.tickets=120;
  state.factions.severia.tickets=145;
  for (const [i,owner] of ['severia','severia','severia','orelia',null,'orelia','orelia'].entries())
    state.vls[i].owner=owner;
  for (const [i,id] of ['bldg_house_sw_farm','bldg_silo_main'].entries()) {
    const b=state.buildings.find(site=>site.id===id);
    Object.assign(own[i],{x:b.x,z:b.z,garrisonBuildingId:id});
  }
  const orders=()=>computeAiCommands(state,'orelia').filter(c=>c.cmd==='ORDER_UNITS');
  const raid=orders();
  assert.equal(raid.length,1);
  assert.deepEqual(raid[0].unitIds,[own[1].id]);
  state.factions.orelia.tickets=160;
  assert.deepEqual(orders(),[]);
  state.factions.orelia.tickets=120;
  state.scores.severia=45;
  assert.deepEqual(orders(),[]);
  state.scores.severia=65;
  own[0].lastCombatTick=state.tick-20*SIM_TICK_RATE;
  assert.deepEqual(orders(),[]);
});

test('each freight rail runs without gaps from its bridge shoe to its inland stop', async () => {
  const {Group,Matrix4,Vector3}=await import('three');
  const parent = new Group();
  buildSiverskCrossings(parent);
  const rail=parent.getObjectByName('western-freight-line');
  const matrix=new Matrix4();
  const runs=[[],[],[],[]];
  for (let i=0;i<rail.count;i++) {
    rail.getMatrixAt(i,matrix);
    const m=matrix.elements;
    const halfWidth=(Math.abs(m[0])+Math.abs(m[4])+Math.abs(m[8]))*.5;
    assert.ok(m[12]+halfWidth < -322,'rail furniture must stay clear of the ford');
    const width=Math.hypot(m[0],m[1],m[2]);
    if (Math.abs(width-.111)>.00001 || Math.abs(Math.hypot(m[4],m[5],m[6])-.046)>.00001) continue;
    const a=new Vector3(0,.5,-.5).applyMatrix4(matrix);
    const b=new Vector3(0,.5,.5).applyMatrix4(matrix);
    runs[(m[14]>0?2:0)+(m[12]>-326?1:0)].push(m[14]>0?[a,b]:[b,a]);
  }
  for(const [index,run] of runs.entries()) {
    run.sort(([a],[b])=>Math.abs(a.z)-Math.abs(b.z));
    const start=run[0][0];
    assert.ok(Math.abs(start.x+326-(index%2?1:-1)*1.108)<.002);
    assert.ok(Math.abs(start.y-1.90)<.002);
    assert.ok(Math.abs(start.z-(index<2?-29.3:33.3))<.002);
    assert.ok(Math.abs(Math.abs(run.at(-1)[1].z)-194)<.002);
    for(let j=1;j<run.length;j++) assert.ok(run[j-1][1].distanceTo(run[j][0])<.005);
  }
  rail.traverse(mesh=>mesh.material.dispose());
});

test('streaming trestle meets the south shoes and dives below water at the broken north end',async()=>{
  const {Group,Matrix4,Vector3}=await import('three');
  const parent=new Group();
  buildTrestleFallback(parent);
  const span=parent.children[0],matrix=new Matrix4();
  assert.ok(span.count>250 && span.count<600 && span.instanceMatrix.array.every(Number.isFinite));
  assert.equal(parent.children.length,1);
  span.computeBoundingBox();
  const {min,max}=span.boundingBox;
  assert.ok(min.x>=-4.5 && max.x<=4.5 && min.z>=-34 && max.z<=34);
  assert.ok(max.y>5.8 && max.y<8.6);
  let contacts=0;
  for(let i=0;i<span.count;i++) {
    span.getMatrixAt(i,matrix);
    const m=matrix.elements;
    if (Math.abs(m[0]-.15)>.00001) continue;
    const a=new Vector3(0,.5,-.5).applyMatrix4(matrix);
    const b=new Vector3(0,.5,.5).applyMatrix4(matrix);
    if (a.z<0) {
      assert.ok(a.y<2.2 && b.y>2.2,'broken girders slope down into the water');
      assert.ok(Math.abs((b.y-a.y)/(b.z-a.z)-Math.tan(.135))<.0001);
    } else {
      assert.ok(Math.abs(b.y-4.10)<.002 && b.z>=33.3);
      assert.ok(Math.abs(Math.abs(b.x)-1.108)<.002);
    }
    contacts++;
  }
  assert.equal(contacts,4);
});

test('the south freight stop straddles both rails and shares the existing ballast and hardware batches',async()=>{
  const {Group,Matrix4}=await import('three');
  const parent=new Group(), matrix=new Matrix4();
  buildSiverskCrossings(parent);
  const rail=parent.getObjectByName('western-freight-line');
  assert.equal(rail.children.length,1);
  const bed=rail.children[0].geometry;
  assert.ok(bed.attributes.position.array.every(Number.isFinite));
  assert.ok(bed.index.array.every(i=>i<bed.attributes.position.count));
  const shoes=[],boards=[];
  for(let i=0;i<rail.count;i++) {
    rail.getMatrixAt(i,matrix);
    const m=matrix.elements;
    if(Math.abs(m[14]-192.52)<.01 && m[10]>2.8) shoes.push(m[12]);
    if(Math.abs(m[14]-192.15)<.01 && m[0]>3.8) boards.push(m[13]);
    if(m[14]>173 && m[12]<-329) assert.ok(m[14]<202 && m[12]>-341);
  }
  assert.ok(shoes.length===2 && shoes.every(x=>Math.abs(Math.abs(x+326)-.81)<.001));
  assert.ok(boards.length===2 && boards.every(y=>y>getGroundElevationAt(-326,192)+1));
});
