'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {createGameState,getUnitDefinition}=require('./simCore.js');
const {drawSelectionArc}=require('./tacticalPreview.js');
const {BattleRenderer}=require('./battleRenderer.js');

// Project Orchard onto the X/Z plane. Keep the actual terrain sampler and
// mortar envelope, replacing only the camera and canvas.
function scenario(type) {
  const state=createGameState({autoStartBattle:true,oreliaLoadout:[type]});
  const u=state.units[0];
  Object.assign(u,{x:0,z:0,hullYaw:Math.PI,turretYaw:0});
  const view={playerFaction:u.faction,selectedUnitIds:new Set([u.id]),
    _drawMortarEnvelope:BattleRenderer.prototype._drawMortarEnvelope,
    _surfaceY:()=>0,worldToScreen:(x,y,z)=>({x,y:z})};
  const draw=(pan=0)=>{
    const fills=[], strokes=[], stack=[];
    let points;
    const ctx={
      globalAlpha:1, save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();},
      beginPath(){points=[];},moveTo(x,y){points.push([x,y]);},lineTo(x,y){points.push([x,y]);},
      closePath(){},setLineDash(){},fill(){fills.push(points);},
      stroke(){strokes.push({points,alpha:this.globalAlpha});}
    };
    drawSelectionArc(ctx,state,view,(x,z)=>({x:x+pan,y:z}));
    assert.equal(ctx.globalAlpha,1);
    assert.equal(stack.length,0);
    return {fills,strokes};
  };
  return {state,u,view,draw};
}

test('selection samples the turret, reprojects on pan and refreshes smoke on expiry or seek',()=>{
  const {state,u,draw}=scenario('otf_tank');
  const range=getUnitDefinition(u.typeId).mainRange;
  const center=pan=>draw(pan).fills[0][18];
  assert.deepEqual(center(),[0,range]);
  state.smokes.push({x:0,z:45,radius:12,density:1});
  state.tick+=1;
  assert.deepEqual(center(12),[12,range]);
  state.tick+=4;
  const {fills,strokes}=draw();
  assert.ok(fills[0][18][1]>30 && fills[0][18][1]<45);
  assert.deepEqual(strokes[1].points[18],[0,range]);
  state.smokes.length=0;
  state.tick=0;
  assert.deepEqual(center(),[0,range]);
  u.turretYaw=Math.PI/2;
  assert.equal(center()[0],range);
  u.x=3;
  assert.equal(center()[0],range+3);
});

test('missile arc leaves the minimum range blank and changes to rifle reach when depleted',()=>{
  const {u,draw}=scenario('otf_atgm');
  const def=getUnitDefinition(u.typeId);
  u.hullYaw=0;
  const arc=draw().fills[0];
  assert.deepEqual(arc[18],[0,def.atgmRange]);
  assert.deepEqual(arc.at(-19),[0,32]);
  u.atgmAmmo=0;
  const rifle=draw().fills[0];
  assert.deepEqual(rifle[18],[0,def.rifleRange]);
  assert.deepEqual(rifle.at(-1),[0,0]);
});

test('smoke-only mortar draws faint min and max rings without a direct-fire wedge',()=>{
  const {u,draw}=scenario('otf_mortar_light');
  u.ammo=0;
  const def=getUnitDefinition(u.typeId);
  const {fills,strokes}=draw();
  assert.equal(fills.length,0);
  assert.deepEqual(strokes.map(s=>s.points[0][0]),[def.minRange,def.mainRange]);
  assert.ok(strokes.every(s=>s.alpha>0 && s.alpha<.5));
  u.crewSmoke=0;
  assert.equal(draw().strokes.length,0);
});

test('selection never paints enemy or inactive units and yields to active gestures',()=>{
  const {u,state,view,draw}=scenario('otf_rifle');
  const enemy=state.units.find(unit=>unit.faction!==u.faction);
  assert.ok(draw().fills.length);
  for (const [object,changes] of [
    [view,{selectedUnitIds:new Set([enemy.id])}],
    [view,{selectedUnitIds:new Set([u.id,enemy.id])}],
    [view,{targetingMode:'FIRE',_leftDrag:{},_rightDrag:{},_transportHover:{}}],
    [state,{phase:'deploy',done:true}],
    [u,{crewOut:true,abandoned:true,carrierId:'truck',garrisonBuildingId:'house',alive:false,ammo:0}]
  ]) {
    for(const [key,value] of Object.entries(changes)) {
      const old=object[key];
      object[key]=value;
      assert.deepEqual(draw(),{fills:[],strokes:[]},key);
      object[key]=old;
    }
  }
});
