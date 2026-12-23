'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMixer, fixture } = require('../../scripts/render_audio.cjs');
const { synthesizeSound } = require('./combatAudio.js');

const cam = { x: 0, z: 210, height: 50, yaw: 0 };
const unit = { id: 'a', faction: 'orelia', x: 15, z: 210, speed: 3, alive: true, aliveCount: 6 };

test('route paired muzzle/tracer events once and distinguish MG, 30mm and 125mm', () => {
  const audio = createMixer();
  audio.updateMovement([], 'orelia', cam, true);
  const sounds = [];
  audio._play = (kind, gain, pan, delay) => sounds.push({ kind, gain, pan, delay });
  const volley = (weaponKind, caliberMm, tracerKind = weaponKind) => {
    sounds.length = 0;
    audio.ctx.advance(audio.ctx.currentTime + .8);
    audio.consumeEvents([
      { type: 'MUZZLE_FLASH', unitId: 'x', weaponKind, x: -12, z: 210 },
      { type: 'TRACER', unitId: 'x', weaponKind: tracerKind, fromX: -12, fromZ: 210, toX: 18, toZ: 210, caliberMm }
    ]);
    return sounds.map(s => s.kind);
  };
  assert.deepEqual(volley('autocannon_30mm', 30), ['autocannon', 'autocannon', 'autocannon', 'grit']);
  assert.ok(sounds[0].pan < 0 && sounds[3].pan > 0);
  assert.ok(sounds[0].delay < sounds[1].delay && sounds[1].delay < sounds[2].delay);
  assert.deepEqual(volley('cannon_125mm', 125), ['cannon']);
  const burst = volley('mg', 5.45, 'rifle');
  assert.ok(burst.length === 4 || burst.length === 5);
  assert.equal(burst.at(-1),'grit');
  assert.ok(burst.slice(0,-1).every(sound => sound === 'mg'));
  assert.ok(sounds[1].delay - sounds[0].delay < .09);
  assert.deepEqual(volley('rifle', 5.45), ['rifle','rifle','grit']);
  assert.ok(sounds[1].delay - sounds[0].delay > .12);
  assert.deepEqual(volley('thermobaric', 93, 'cannon_125mm'), ['rocket']);
  audio.dispose();
});

test('camera rotation, spotting, movement limits, pause, volume, mute and disposal', () => {
  const a = createMixer();
  assert.equal(a.masterVolume, .8);
  assert.ok(a._space(unit, 100).dist > 0);
  const move = units => a.updateMovement(units, 'orelia', cam, true);
  move([{ ...unit, faction: 'severia' }, { ...unit, speed: 0 }, { ...unit, alive: false },
    { ...unit, x: 320 }, { ...unit, garrisonBuildingId: 'b' }]);
  assert.equal(a._movement.size, 0);
  assert.equal(a._active.size, require('./scenario.js').isOrchard ? 2 : 1, 'local ambient beds alone');
  assert.ok(a._space(unit, 100).pan > 0);
  a.setListener(0, 210, 50, Math.PI);
  assert.ok(a._space(unit, 100).pan < 0);
  assert.ok(a._space(unit, 100).volume > a._space({ ...unit, x: 70 }, 100).volume);
  move(Array.from({ length: 14 }, (_, i) => ({
    ...unit, id: i, isVehicle: i % 2 === 0, faction: 'severia', spottedByOrelia: true
  })));
  assert.equal(a._movement.size, 4);
  a.updateMovement([], 'orelia', null, false);
  assert.equal(a._active.size, 0);
  assert.ok(a.ctx.voices.every(v => v.endTime <= .035));
  a.consumeEvents([{ type: 'EXPLOSION', radius: 12, x: 0, z: 210 }]);
  assert.equal(a._active.size, 0);
  move([unit]);
  a.setMuted(true);
  assert.equal(a._active.size, 0);
  a.setVolume(.32);
  assert.equal(a.masterGain.gain.target.value, 0);
  a.toggleMute();
  assert.equal(a.masterGain.gain.target.value, .32);
  a.setVolume(9);
  assert.equal(a.masterVolume, 1);
  a.setVolume(-1);
  assert.equal(a.masterVolume, 0);
  a.dispose();
  move([unit]);
  assert.equal(a.ctx, null);
  assert.equal(a._buffers.size, 0);
});

test('generated samples are finite and varied, distance attenuates high frequencies', () => {
  for (const name of ['tube', 'fieldgun', 'rifle', 'mg', 'autocannon', 'cannon', 'rocket', 'heavy', 'medium', 'collapse',
    'steel', 'grit', 'smoke', 'motor', 'track', 'tyre', 'boot', 'breeze', 'select', 'order', 'alert',
    'diesel','coast','crack','lark','orchard','river',
    'whistle', 'firecrackle', 'armor_pen', 'valley_echo', 'radio_squelch']) {
    const pcm = synthesizeSound(name);
    assert.ok(pcm.length > 1000 && pcm.every(x => Math.abs(x) < 1), name);
    assert.ok(pcm.some(x => Math.abs(x) > .1), name);
    assert.equal(Math.abs(pcm.at(-1)), 0);
    assert.notDeepEqual(pcm, synthesizeSound(name, 1), name);
  }
  const brightness = pcm => pcm.reduce((s, x, i) => s + (x - (pcm[i - 1] || 0)) ** 2, 0) /
    pcm.reduce((s, x) => s + x ** 2, 0);
  assert.ok(brightness(synthesizeSound('rifle', 1, true)) < .4 * brightness(synthesizeSound('rifle', 1)));
});

test('16-second normal and saturation mixes have headroom before compression and end in silence', () => {
  for (const stress of [false, true]) {
    const { samples, maxVoices } = fixture(stress);
    const peak = samples.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    assert.ok(peak < .95 && peak > .2, 'linear peak ' + peak);
    assert.ok(maxVoices <= 36);
    assert.ok(samples.every(Number.isFinite), 'finite mix before WAV conversion');
    assert.ok(samples.subarray(-2 * 32000).every(x => x === 0), 'pause releases both channels for the full second');
  }
});

test('a distant salvo cannot crowd out a simultaneous close report or reorder simulation data', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  const shots = [];
  a._play = (kind, gain, pan) => shots.push({ kind, gain, pan });
  const events = Object.freeze([
    { type: 'MUZZLE_FLASH', unitId: 'distant', weaponKind: 'rifle', x: -199, z: 210 },
    { type: 'MUZZLE_FLASH', unitId: 'close', weaponKind: 'rifle', x: 14, z: 210 }
  ]);
  a.consumeEvents(events);
  assert.equal(shots.length, 2);
  assert.ok(shots.every(s => s.pan > 0));
  a.dispose();
});

test('a close round traverses the stereo field, excluding misses, endpoints and back-projections', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  function pass(fromX, toX, z, yaw = 0) {
    a.ctx.advance(a.ctx.currentTime + .5);
    a.setListener(cam.x, cam.z, cam.height, yaw);
    const start = a.ctx.voices.length;
    a.consumeEvents([{type:'TRACER',unitId:'rifles',caliberMm:5.45,
      weaponKind:'rifle',fromX,fromZ:z,toX,toZ:z}]);
    return a.ctx.voices.slice(start).map(v=>v.gain.output.pan).find(p=>p.end);
  }
  const p = pass(-70,70,210);
  assert.ok(p.value < -.6 && p.end.value > .8);
  const opposite = pass(-70,70,210,Math.PI);
  assert.ok(opposite.value > .6 && opposite.end.value < -.8);
  assert.equal(pass(-70,70,265),undefined);
  assert.equal(pass(-70,4,210),undefined);
  assert.equal(pass(15,100,210),undefined);
  a.dispose();
});

test('multiple simultaneous tank rounds deliver delayed impacts at their respective endpoints', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  const blasts = [];
  a.playExplosion = (pos,caliber,flight) => blasts.push({x:pos.x,flight});
  const tracer = (fromX,toX) => ({type:'TRACER',weaponKind:'cannon_125mm',caliberMm:125,
    fromX,fromZ:cam.z,toX,toZ:cam.z});
  const blast = x => ({type:'EXPLOSION',kind:'tank_he',x,z:cam.z,caliberMm:125});
  a.consumeEvents([blast(40),tracer(-140,-20),blast(-20),tracer(-30,40),blast(60)]);
  assert.deepEqual(blasts,[{x:-20,flight:120/990},{x:40,flight:70/990},{x:60,flight:0}]);
  a.dispose();
});

test('tracked and wheeled engines respond to load and coast once when they stop', () => {
  const a = createMixer();
  const heard = [];
  a._play = (kind,gain,pan,delay,rate) => heard.push({kind,rate});
  const convoy = speed => {
    heard.length = 0;
    a.ctx.advance(a.ctx.currentTime + .6);
    a.updateMovement(['wheeled','tracked'].map(mobility => ({
      ...unit,id:mobility,mobility,speed,isVehicle:true
    })), 'orelia', cam, true);
    return heard.slice();
  };
  const crawl = convoy(1);
  const full = convoy(9);
  for (const kind of ['motor','diesel']) {
    assert.ok(crawl.find(v=>v.kind===kind).rate < full.find(v=>v.kind===kind).rate);
  }
  assert.equal(convoy(0).filter(v=>v.kind==='coast').length,2);
  assert.equal(convoy(0).filter(v=>v.kind==='coast').length,0);
  a.dispose();
});

test('busy weapon voices leave room for simultaneous radio warnings and commands', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  for (let i=0; i<60; i++) a._play('grit',.1,0,0,1,false,true);
  assert.equal(a._active.size,32);
  a.playRadioClick('order');
  a.playRadioClick('alert');
  assert.equal(a._active.size,34);
  const [order, alert] = a.ctx.voices.slice(-2);
  assert.ok(order.gain.gain.value > .14);
  assert.ok(alert.gain.gain.value > order.gain.gain.value);
  assert.equal(order.gain.output.output,a.compressor);
  assert.equal(a.ctx.voices[0].gain.output.output,a.fieldGain);
  const events = a.fieldGain.gain.automation;
  assert.ok(events[0].value < .5 && events.at(-1).value === 1);
  a.updateMovement([], 'orelia', cam, false);
  assert.equal(a._active.size,0);
  assert.equal(a.fieldGain.gain.automation.length,1);
  assert.equal(a.fieldGain.gain.automation[0].value,1);
  a.dispose();
});

test('only Siversk gets river water, only Orchard gets birds, and battle silences the birds', () => {
  const { spawnSync } = require('node:child_process');
  for (const map of ['orchard','siversk']) {
    const result = spawnSync(process.execPath,['-e',`
      const { createMixer } = require('./scripts/render_audio.cjs');
      const a = createMixer();
      const heard = [];
      a._play = name => heard.push(name);
      const move = z => a.updateMovement([],'orelia',{x:0,z,height:60,yaw:0},true);
      move(0);
      a.ctx.advance(10);
      move(210);
      const quiet = heard.splice(0);
      a.ctx.advance(20);
      a.playGunfire({x:0,z:220});
      move(210);
      console.log(JSON.stringify([quiet,heard]));
      a.dispose();`],{cwd:require('node:path').resolve(__dirname,'../..'),
        env:{...process.env,CONTACT_FRONT_MAP:map},encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    const [quiet,combat] = JSON.parse(result.stdout);
    assert.equal(quiet.includes('river'),map==='siversk');
    assert.equal(quiet.includes('orchard'),map==='orchard');
    assert.equal(quiet.includes('lark'),map==='orchard');
    assert.ok(!combat.includes('lark') && !combat.includes('river'));
  }
});

test('actual rifle squads alternate riflemen and gunner while a braced gun team leads with machine guns', () => {
  const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
  const { getElevationAt } = require('./mapData.js');
  for (const id of ['otf_rifle','otf_support']) {
    const s = createGameState({oreliaLoadout:[id],severiaLoadout:['sga_rifle'],seed:71,autoStartBattle:true});
    const [shooter, enemy] = s.units;
    Object.assign(shooter,{x:0,z:165,y:getElevationAt(0,165)});
    Object.assign(enemy,{x:0,z:90,y:getElevationAt(0,90),holdFire:true});
    const weapons = new Set();
    for (let i=0; i<SIM_TICK_RATE * 8; i++) {
      stepGameState(s);
      for (const ev of s.events) {
        if (ev.type === 'MUZZLE_FLASH' && ev.unitId === shooter.id) weapons.add(ev.weaponKind);
      }
    }
    assert.ok(weapons.has('mg'));
    assert.equal(weapons.has('rifle'),id === 'otf_rifle');
  }
});

test('mortar launches and field guns have distinct reports before the impact event', () => {
  const audio = createMixer();
  audio.updateMovement([], 'orelia', cam, true);
  const sounds = [];
  audio._play = kind => sounds.push(kind);
  for (const weapon of ['mortar','gun']) {
    audio.consumeEvents([{ type:'CREW_FIRE', weapon, x:12, z:210 }]);
    audio.ctx.advance(audio.ctx.currentTime + .8);
  }
  assert.deepEqual(sounds, ['tube', 'fieldgun']);
  audio.dispose();
});

test('incoming shells whistle at the impact point and off-map warnings also alert the radio', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  const sounds = [];
  a._play = (kind, level, pan) => sounds.push({ kind, pan });
  for (const type of ['OFFMAP_INCOMING', 'INCOMING_SHELL', 'MORTAR_INCOMING']) {
    a.ctx.advance(a.ctx.currentTime + 1);
    a.consumeEvents([{ type, fromX: -80, fromZ: 210, x: 15, z: 210 }]);
    assert.deepEqual(sounds.map(s => s.kind), type === 'OFFMAP_INCOMING' ? ['whistle', 'alert'] : ['whistle']);
    assert.ok(sounds[0].pan > 0);
    if (sounds[1]) assert.equal(sounds[1].pan, 0);
    sounds.length = 0;
  }
  a.dispose();
});

test('penetrations and vehicle destruction place spall at the target', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  const sounds = [];
  a._play = (kind, level, pan) => sounds.push({ kind, pan });
  for (const type of ['ARMOR_PENETRATION', 'PENETRATION', 'VEHICLE_DESTROYED']) {
    a.ctx.advance(a.ctx.currentTime + 1);
    a.consumeEvents([{ type, fromX: 90, fromZ: 210, toX: -12, toZ: 210 }]);
    assert.equal(sounds[0].kind, 'armor_pen');
    assert.ok(sounds[0].pan < 0);
    sounds.length = 0;
  }
  a.dispose();
});

test('only audible distant heavy ordnance returns a delayed opposite-side valley echo', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  const sounds = [];
  a._play = (kind, level, pan, delay) => sounds.push({ kind, level, pan, delay });
  for (const [kind, x] of [['heavy', -110], ['cannon', 170], ['collapse', 310], ['fieldgun', -180]]) {
    const pos = { x, z: cam.z };
    const { dist } = a._space(pos, 600);
    a._report(kind, pos, .8, 600, 1, 0, .12);
    const [direct, echo] = sounds;
    assert.equal(direct.kind, kind);
    assert.equal(echo.kind, 'valley_echo');
    assert.ok(echo.pan * direct.pan < 0);
    assert.equal(echo.level, direct.level * .22);
    assert.equal(echo.delay, direct.delay + .24 + Math.min(.45, dist / 520));
    sounds.length = 0;
  }
  a.ctx.advance(1);
  a.playGunfire(unit, 'cannon');
  a.playExplosion({ x: 650, z: cam.z });
  a.playExplosion({ x: -120, z: cam.z }, 'medium');
  assert.ok(sounds.some(s => s.kind === 'cannon'));
  assert.ok(!sounds.some(s => s.kind === 'valley_echo'));
  a.dispose();
});

test('wreck fire follows visible vehicles, fades out at high zoom and stops on pause', () => {
  const a = createMixer();
  const wreck = { ...unit, alive: false, isVehicle: true };
  const enemy = { ...wreck, id: 'enemy', x: -5, faction: 'severia' };
  const move = (units, height = 50) => a.updateMovement(units, 'orelia', { ...cam, height }, true);
  const fires = () => [...a._active].filter(v => v.kind === 'firecrackle');
  move([enemy, { ...unit, alive: false }]);
  assert.equal(fires().length, 0);
  move([wreck, enemy]);
  const [fire] = fires();
  assert.ok(fire.gain.output.pan.value > 0);
  assert.equal(a._wreckMap.size, 1);
  a.ctx.advance(.2);
  move([wreck]);
  assert.equal(fires().length, 1);
  move([wreck], 250);
  assert.equal(fire.gain.gain.target.value, 0);
  a.ctx.advance(.25);
  assert.equal(fires().length, 0);
  move([wreck, { ...enemy, spottedByOrelia: true }]);
  assert.ok(fires()[0].gain.output.pan.value < 0);
  a.updateMovement([wreck], 'orelia', cam, false);
  assert.equal(a._active.size, 0);
  assert.equal(a._fireId, null);
  assert.equal(a._wreckMap.size, 2);
  assert.ok(a.ctx.voices.every(v => v.endTime <= a.ctx.currentTime));
  a.dispose();
  assert.equal(a._wreckMap.size, 0);
});

test('a burning wreck cools to a steady smolder over four minutes and resets cleanly', () => {
  const a = createMixer();
  const wreck = { ...unit, destroyed: true, isVehicle: true, x: 3 };
  const levels = [];
  a._play = (kind, level) => { if (kind === 'firecrackle') levels.push(level); };
  for (const time of [0, 120, 240, 300]) {
    a.ctx.advance(time);
    a.updateMovement([wreck], 'orelia', cam, true);
  }
  assert.ok(levels[0] > levels[1] && levels[1] > levels[2]);
  assert.ok(Math.abs(levels[2] / levels[0] - .15) < 1e-6);
  assert.equal(levels[2], levels[3]);
  // Pause/unpause and mute/unmute must preserve cooled wreck age rather than roaring back at full heat.
  a.updateMovement([wreck], 'orelia', cam, false);
  a.ctx.advance(310);
  a.updateMovement([wreck], 'orelia', cam, true);
  assert.equal(levels[4], levels[2]);
  a.setMuted(true);
  a.ctx.advance(320);
  a.setMuted(false);
  a.updateMovement([wreck], 'orelia', cam, true);
  assert.equal(levels[5], levels[2]);
  a.resetWrecks();
  assert.equal(a._wreckMap.size, 0);
  a.updateMovement([wreck], 'orelia', cam, true);
  assert.equal(levels[6], levels[0]);
  a.dispose();
  assert.equal(a._wreckMap.size, 0);
});

test('radio chatter uses reserved slots, throttles, ducks urgent messages and respects mute and pause', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  for (let i = 0; i < 36; i++) a._play('heavy', .1, 0, 0, 1, false, true);
  assert.equal(a._active.size, 32);
  a.playRadioChatter('info');
  const info = [...a._active].at(-1);
  assert.equal(info.kind, 'radio_squelch');
  assert.equal(info.gain.output.output, a.compressor);
  assert.equal(a.fieldGain.gain.automation.length, 0);
  a.ctx.advance(.34);
  a.playRadioChatter('danger');
  assert.equal(a.ctx.voices.length, 33);
  assert.equal(a.fieldGain.gain.automation.length, 0);
  a.ctx.advance(.35);
  a.playRadioChatter('danger');
  const danger = [...a._active].at(-1);
  assert.equal(danger.kind, 'radio_squelch');
  assert.equal(danger.gain.output.output, a.compressor);
  assert.ok(danger.gain.gain.value > info.gain.gain.value);
  const [duck, restore] = a.fieldGain.gain.automation;
  assert.ok(duck.value < 1 && restore.value === 1 && restore.time > duck.time);
  a.setMuted(true);
  a.ctx.advance(1);
  a.playRadioChatter();
  a.updateMovement([], 'orelia', cam, false);
  a.setMuted(false);
  a.playRadioChatter('urgent');
  assert.equal(a.ctx.voices.length, 34);
  a.dispose();
});

test('radio subscriptions forward tones, replace prior listeners and detach once on disposal', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  let emit, detached = 0;
  const subscribe = fn => {
    emit = fn;
    return () => { detached++; };
  };
  const detach = a.attachRadioChatter(subscribe);
  emit('info');
  assert.equal([...a._active].at(-1).kind, 'radio_squelch');
  a.attachRadioChatter(subscribe);
  detach();
  assert.equal(detached, 1);
  a.ctx.advance(.5);
  emit({ tone: 'urgent' });
  assert.ok(a.fieldGain.gain.automation[0].value < 1);
  a.dispose();
  a.dispose();
  emit('danger');
  assert.equal(detached, 2);
  assert.equal(a._active.size, 0);
});
