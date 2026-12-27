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
