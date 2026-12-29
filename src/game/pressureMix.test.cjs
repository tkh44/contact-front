'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMixer } = require('../../scripts/render_audio.cjs');

const cam = {x:0,z:210,height:50,yaw:0};
const pos = {x:0,z:200};

test('pressure follows arrival, builds under sustained combat and fully recovers', t=>{
  const a = createMixer();
  t.after(()=>a.dispose());
  const move = now => {
    a.ctx.advance(now);
    a.updateMovement([], 'orelia', cam, true);
  };
  move(0);
  const wind = [...a._active].find(v=>v.kind==='breeze');
  a.playGunfire(pos);
  move(.01);
  assert.equal(a._bedLevel,1);
  move(.1);
  const single = a._bedLevel;
  assert.ok(single<1 && single>.5);
  a.playExplosion(pos);
  move(.35);
  assert.ok(a._bedLevel<single);
  assert.ok(wind.gain.gain.target.value < wind.dry*.5);
  a.playRadioClick('order');
  assert.equal(a.ctx.voices.at(-1).gain.output.output,a.compressor);
  a.playExplosion(pos);
  move(.65);
  assert.ok([...a._active].some(v=>v.kind==='battle_tail' && v.panner.pan.value===0));
  assert.ok(a._bedLevel>=.2);
  move(3);
  assert.ok(a._bedLevel>.5 && a._bedLevel<1);
  move(10);
  assert.equal(a._bedLevel,1);
  assert.ok(![...a._active].some(v=>v.kind==='battle_tail'));
});

test('fog, distant silence, mute and pause leave no residual pressure',t=>{
  const a = createMixer();
  t.after(()=>a.dispose());
  const enemy = {id:'e',...pos,faction:'severia',alive:true,speed:0};
  const shot = {type:'MUZZLE_FLASH',unitId:enemy.id,weaponKind:'cannon',...pos};
  const move = running => a.updateMovement([enemy], 'orelia', cam, running);
  move(true);
  a.consumeEvents([shot]);
  a.playExplosion({x:900,z:cam.z});
  assert.equal(a._arrivals.length,0);
  assert.equal(a._quietAt,0);
  enemy.spottedByOrelia=true;
  a.consumeEvents([shot]);
  assert.equal(a._arrivals.length,1);
  move(false);
  assert.equal(a._arrivals.length,0);
  a.ctx.advance(.5);
  move(true);
  assert.equal(a._bedLevel,1);
  a.consumeEvents([shot]);
  a.ctx.advance(.75);
  move(true);
  assert.ok(a._bedLevel<1);
  a.setMuted(true);
  assert.equal(a._active.size,0);
  assert.equal(a._bedLevel,1);
  assert.equal(a._arrivals.length,0);
  assert.equal(a._pressure,0);
});

test('the browser smoothly darkens direct reports through the old far-bank boundary',t=>{
  const a = createMixer();
  t.after(()=>a.dispose());
  a.ctx.createBiquadFilter=()=>({frequency:{},Q:{},connect(){}});
  a.updateMovement([], 'orelia', cam, true);
  const cutoffs = [20,124,126,260].map(dist=>{
    a.ctx.advance(a.ctx.currentTime+5);
    a.playGunfire({x:Math.sqrt(dist**2-(cam.height*.36)**2),z:cam.z},'rifle');
    return [...a._active].find(v=>v.kind==='rifle').filter.frequency.value;
  });
  assert.ok(cutoffs.every((n,i)=>!i||n<cutoffs[i-1]));
  assert.ok(cutoffs[1]/cutoffs[2]<1.03);
  assert.ok(cutoffs.at(-1)<cutoffs[0]/5);
});
