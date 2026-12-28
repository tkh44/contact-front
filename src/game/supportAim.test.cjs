const test = require('node:test');
const assert = require('node:assert/strict');
process.env.CONTACT_FRONT_MAP = 'siversk';
require('./runSimCli.js');
const { createGameState } = require('./simCore.js');
const { mortarPreview, drawFireLanes } = require('./fieldMap.js');
const { drawOperations } = require('./operationsMap.js');

function fixture() {
  const state = createGameState({autoStartBattle:true,
    oreliaLoadout:['otf_rifle','otf_mortar_light','otf_mortar_medium']});
  const [rifles, light, medium] = state.units;
  for (const u of [light,medium]) Object.assign(u,{x:0,z:200,weaponYaw:Math.PI});
  const labels = [], arcs = [];
  const ctx = new Proxy({
    canvas:{width:960,height:640},
    measureText:s => ({width:s.length*8}),
    fillText:s => labels.push(s),
    arc:(x,y,r) => arcs.push(r)
  },{get:(obj,key)=>obj[key] ?? (()=>{})});
  const draw = (support,selection=[]) => drawFireLanes(ctx,state,selection,[],null,
    (x,z)=>({x,y:z,visible:true}),(p,label)=>labels.push(label),'orelia',null,support);
  return {ctx,state,rifles,light,medium,draw,labels,arcs};
}

test('shared mortar aim preserves a fixed point, reports risk and hides direct-fire lanes',()=>{
  const {state,rifles,medium,draw,labels} = fixture();
  const point = {x:0,z:-170,id:'enemy',isVehicle:true};
  Object.assign(rifles,{x:0,z:-170,fireOrder:{x:0,z:-186,orderType:'FIRE',untilTick:60}});
  const preview = mortarPreview(state,'orelia',[],'MORTAR_HE',point);
  assert.deepEqual(preview.aim,{x:0,z:-170,crewId:medium.id,mode:'MORTAR_HE'});
  assert.ok(preview.solution.target.area);
  draw(preview,[rifles]);
  assert.equal(labels.length,1);
  assert.match(labels[0],/03 Med\. mortar · HE ×2 .*s flight .*±\d+ m.*FRIENDLIES/);
  labels.length=0;
  draw(mortarPreview(state,'orelia',[],'MORTAR_SMOKE',point));
  assert.match(labels[0],/03 Med\. mortar · SMOKE ×1/);
  assert.doesNotMatch(labels[0],/FRIENDLIES/);
});

test('operations map shows available ranges without selection and never confirms an unreachable crew',()=>{
  const {state,ctx,light,medium,labels,arcs} = fixture();
  const selected = new Set();
  const orders = [{cmd:'ORDER_UNITS',unitIds:[light.id],orderType:'MOVE',x:10,z:80}];
  let aim;
  const controls = {side:'orelia',selected,pending:[],supportOrders:orders,onSupportAim:value=>{aim=value;},
    pointer:{x:0,z:95},targeting:'MORTAR_HE',width:960,tickRate:30};
  const render = () => drawOperations(ctx,state,controls,(x,z)=>[480+x,320+z]);
  render();
  assert.equal(aim.crewId,medium.id);
  assert.ok(arcs.includes(65) && arcs.includes(420));
  controls.pointer = {x:0,z:180};
  render();
  assert.deepEqual(aim,{x:0,z:180,mode:'MORTAR_HE',crewId:null});
  assert.ok(labels.includes('Inside minimum mortar range'));
  controls.pointer = null;
  render();
  assert.equal(aim,null);
  assert.equal(selected.size,0);
});

test('a live soldier outside the marker triggers mortar warnings until he leaves the actual impact area',()=>{
  const {state,rifles,medium,draw,labels}=fixture();
  const point={x:0,z:-170};
  Object.assign(rifles,{x:30,z:-170});
  const edge=rifles.soldiers[0];
  Object.assign(edge,{worldX:19,worldZ:-170});
  const preview=()=>draw(mortarPreview(state,'orelia',[],'MORTAR_HE',point));
  preview();
  assert.match(labels.pop(),/FRIENDLIES/,'scatter can reach the outlier');
  state.projectiles=[{kind:'mortar',attackerId:medium.id,faction:'orelia',aimX:point.x,aimZ:point.z,
    durationTicks:100,ttl:50,radius:15}];
  draw(null);
  assert.doesNotMatch(labels.pop(),/FRIENDLIES/,'a released round does not scatter a second time');
  state.projectiles.push({...state.projectiles[0],aimX:4,ttl:90});
  draw(null);
  assert.match(labels.pop(),/3.0s · FRIENDLIES/,'later dangerous shell takes priority');
  state.projectiles.pop();
  edge.worldX=15;
  draw(null);
  assert.match(labels.pop(),/FRIENDLIES/);
  edge.alive=false;
  draw(null);
  assert.doesNotMatch(labels.pop(),/FRIENDLIES/);
  edge.alive=true;
  rifles.carrierId='friendly-truck';
  preview();
  assert.doesNotMatch(labels.pop(),/FRIENDLIES/,'passengers cannot be hit at their former stations');
});

test('off-map HE warns about a friendly garrison when scatter can reach one rotated wall',()=>{
  const {state,ctx,rifles,labels}=fixture();
  Object.assign(rifles,{x:39,z:0,garrisonBuildingId:'occupied'});
  state.buildings.push({id:'occupied',width:6,depth:16,rotY:Math.PI/2,x:39,z:0,garrisonIds:[rifles.id]});
  const controls={side:'orelia',selected:new Set(),pending:[],pointer:{x:0,z:0},
    targeting:'OFFMAP_HE',width:960,tickRate:30};
  const render=()=>{
    labels.length=0;
    drawOperations(ctx,state,controls,(x,z)=>[480+x,320+z]);
    return labels.includes('Friendlies at risk');
  };
  assert.ok(render());
  state.buildings.at(-1).rotY=0;
  assert.ok(!render());
  state.buildings.at(-1).rotY=Math.PI/2;
  controls.targeting='OFFMAP_SMOKE';
  assert.ok(!render());
});

test('focused HE warns out to the maximum miss, without flagging tank sabot or an empty breach launcher',()=>{
  const {ctx}=fixture();
  for (const type of ['tank','breach']) {
    const state=createGameState({autoStartBattle:true,oreliaLoadout:['otf_'+type,'otf_rifle'],severiaLoadout:['sga_rifle']});
    const [shooter,ally,enemy]=state.units;
    Object.assign(shooter,{x:0,z:38,y:4.5});
    Object.assign(enemy,{x:0,z:-18,y:4.5,spottedByOrelia:true,bunker:type==='breach',cover:.8});
    Object.assign(ally,{x:type==='tank'?16:7,z:enemy.z});
    function aim(){
      const tags=[];
      drawFireLanes(ctx,state,[shooter],[],enemy,(x,z)=>({x,y:z,visible:true}),
        (p,label)=>tags.push(label),'orelia');
      return tags[0];
    }
    assert.match(aim(),/FRIENDLIES/,type);
    if(type==='tank') enemy.isVehicle=true;
    else shooter.breachCharges=0;
    assert.doesNotMatch(aim(),/FRIENDLIES/,type);
  }
});
