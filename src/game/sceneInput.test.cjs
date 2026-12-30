'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
require('./runSimCli.js');
const {BattleRenderer} = require('./battleRenderer.js');
const {RadioChatter} = require('./radioChatter.js');
const {connectInput, handleInput, workerCallbacks, deliverCallback} = require('./sceneInput.js');

function bridge(t) {
  const view = new EventTarget();
  const canvas = Object.assign(new EventTarget(), {
    style:{}, ownerDocument:{defaultView:view}, focus() {},
    setPointerCapture(id) {this.captured = id;},
    hasPointerCapture(id) {return this.captured === id;},
    releasePointerCapture() {this.captured = null;}
  });
  const replies = [];
  const client = {canvas, callbacks:{}, screenToWorld:(x,z) => ({x,z})};
  const callbacks = workerCallbacks(msg => {
    replies.push(msg);
    deliverCallback(client, structuredClone(msg));
  });
  const renderer = Object.assign(Object.create(BattleRenderer.prototype), {
    callbacks, canvas:{addEventListener(){}, getBoundingClientRect:()=>({left:5, top:10}), style:{}},
    _keys:new Set(), _hoverWorld:{}, _targetRingGroup:{}, _updateRightDragGizmos(){},
    _unitRecords:new Map(), playerFaction:'orelia', _pickBuildingAtWorld:()=>null,
    _coverSpotProvider:callbacks.getCoverSpots, _computeDefaultOrderYaw:()=>0,
    _getSelectedSoldierOrUnitCount:()=>3, _pickUnitAtScreen:()=>null,
    _latestState:{phase:'deploy',props:[],forests:[],buildings:[]},
    screenToWorld:client.screenToWorld
  });
  global.window = {addEventListener() {}};
  try {renderer._bindInputEvents();} finally {delete global.window;}
  const disconnect = connectInput(canvas, client.callbacks, msg => handleInput(renderer, structuredClone(msg)), client);
  function emit(type, fields = {}) {
    const e = Object.assign(new Event(type,{cancelable:true}), {pointerId:3, button:0, clientX:40, clientY:20, shiftKey:false},fields);
    (['pointermove','pointerup','keydown','keyup','blur'].includes(type) ? view : canvas).dispatchEvent(e);
    return e;
  }
  t.after(()=>{disconnect();callbacks.dispose();});
  return {canvas, renderer, client, replies, emit, disconnect};
}

test('worker selection, drag facing, synchronous cover preview, release and cancellation', t => {
  const {canvas, renderer, replies, emit, disconnect} = bridge(t);
  const rec = {id:'abc', faction:'orelia', root:{visible:true}, unitData:{}};
  renderer._unitRecords.set(rec.id,rec);
  renderer._pickUnitAtScreen = () => rec;
  emit('pointerdown',{shiftKey:true});
  assert.equal(canvas.captured,3);
  assert.equal(renderer._leftDrag.startY,10);
  emit('pointerup',{pointerId:4});
  assert.equal(canvas.captured,3);
  emit('pointerup');
  assert.equal(canvas.captured,null);
  assert.deepEqual(replies.pop().args,[['abc'],{toggle:true,additive:true,box:false}]);
  renderer.selectedUnitIds = new Set(['abc']);
  renderer._pickUnitAtScreen = () => null;
  assert.ok(emit('pointerdown',{button:2}).defaultPrevented);
  emit('pointermove',{clientX:55});
  emit('pointerup',{button:2,clientX:55,shiftKey:true});
  const order = replies.pop();
  assert.equal(order.name,'onRightClickOrder');
  assert.equal(order.args[0].queue,true);
  assert.equal(order.args[0].facingYaw,Math.PI/2);
  assert.equal(order.args[0].coverSpots.length,3);
  emit('pointerdown');
  assert.ok(disconnect.cancelGesture());
  assert.equal(renderer._leftDrag,null);
  assert.ok(!disconnect.cancelGesture());
});

test('wheel, key modifiers, blur, contextmenu, hover and teardown', t => {
  const {canvas, renderer, client, emit, disconnect} = bridge(t);
  assert.ok(emit('keydown',{key:'ArrowLeft'}).defaultPrevented);
  emit('keydown',{key:'w',shiftKey:true});
  assert.deepEqual([...renderer._keys],['arrowleft']);
  emit('blur');
  assert.equal(renderer._keys.size,0);
  assert.ok(emit('contextmenu').defaultPrevented);
  renderer._onWheel = e => {renderer.delta = [e.deltaMode,e.deltaY];};
  assert.ok(emit('wheel',{deltaMode:1,deltaY:15}).defaultPrevented);
  assert.deepEqual(renderer.delta,[1,15]);
  renderer.callbacks.onHoverWorld({hoverUnitId:'abc'});
  assert.equal(canvas.style.cursor,'pointer');
  client.targetingMode='FIRE';
  renderer.callbacks.onHoverWorld({});
  assert.equal(canvas.style.cursor,'crosshair');
  disconnect();
  assert.ok(!emit('wheel').defaultPrevented);
  emit('keydown',{key:'w'});
  assert.equal(renderer._keys.size,0);
});

test('strafe starts on the page before pointer release, radio crosses in the opposite direction', t => {
  const {canvas, client, emit, replies} = bridge(t);
  client.targetingMode='OFFMAP_STRAFE';
  let press;
  client.callbacks.onStrafePress = (e,hit) => { press = [e.currentTarget,hit]; };
  client.screenToWorld = () => null;
  emit('pointerdown');
  emit('pointerup');
  assert.equal(press,undefined);
  client.screenToWorld = (x,z) => ({x,z});
  emit('pointerdown');
  assert.deepEqual(press,[canvas,{x:40,z:20}]);
  emit('pointerup');
  assert.equal(replies.length,0);
  new RadioChatter().consumeEvents([{type:'OFFMAP_CALLED',flight:'strafe',faction:'orelia'}],
    {phase:'battle',playerFaction:'orelia'});
  assert.equal(replies[0].name,'onRadio');
  assert.equal(replies[0].args[0].category,'AIR_GUNS');
  assert.deepEqual(replies[0].args[1],{side:'orelia',speak:true});
  assert.deepEqual(workerCallbacks(()=>{}, {spectator:true}),{});
});

test('a late pick or cancellation cannot become an order in another mode', t => {
  const {client, renderer} = bridge(t);
  const commands = [];
  client.callbacks.onWorldClick = client.callbacks.onRightClickOrder = data => commands.push(data);
  client.targetingMode = 'OFFMAP_HE';
  renderer.callbacks.onWorldClick({targetingMode:'FIRE'});
  renderer.callbacks.onRightClickOrder({x:10,z:10});
  renderer.callbacks.onWorldClick({targetingMode:'OFFMAP_HE'});
  client.targetingMode = null;
  renderer.callbacks.onRightClickOrder({cancelTargeting:true});
  assert.deepEqual(commands,[{targetingMode:'OFFMAP_HE'}]);
});
