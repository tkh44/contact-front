'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMixer, fixture } = require('../../scripts/render_audio.cjs');
const { synthesizeSound, SOUND_RATE } = require('./combatAudio.js');
const { mapId, isAxle, isLaurelGate } = require('./scenario.js');

const cam = { x: 0, z: 210, height: 50, yaw: 0 };
const laneImpact = mapId === 'orchard' ? 'chip' : 'grit'; // cobbles across the Orchard firing lane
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
  assert.deepEqual(volley('autocannon_30mm', 30), ['autocannon', 'autocannon', 'autocannon', laneImpact]);
  assert.ok(sounds[0].pan < 0 && sounds[3].pan > 0);
  assert.ok(sounds[0].delay < sounds[1].delay && sounds[1].delay < sounds[2].delay);
  assert.deepEqual(volley('cannon_125mm', 125), ['cannon']);
  const burst = volley('mg', 5.45, 'rifle');
  assert.ok(burst.length === 4 || burst.length === 5);
  assert.equal(burst.at(-1),laneImpact);
  assert.ok(burst.slice(0,-1).every(sound => sound === 'mg'));
  assert.ok(sounds[1].delay - sounds[0].delay < .09);
  assert.deepEqual(volley('rifle', 5.45), ['rifle','rifle',laneImpact]);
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
  const beds = [...a._active].map(v => v.kind);
  assert.deepEqual(beds, mapId === 'siversk' ? ['breeze'] :
    ['breeze', isLaurelGate ? 'river' : 'orchard'], 'local ambient beds alone');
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
    'whistle', 'firecrackle', 'armor_pen', 'valley_echo', 'radio_squelch',
    'shell_pass', 'incoming', 'battle_tail', 'chip', 'splash', 'cookoff']) {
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

test('pressure, approach and falling debris have distinct energy envelopes across the bank', () => {
  const energy = pcm => pcm.reduce((sum, x) => sum + x*x, 0);
  for (let i = 0; i < 3; i++) {
    const body = name => {
      const pcm = synthesizeSound(name, i);
      let low = 0, sum = 0;
      for (const x of pcm) {
        low += (x - low) * .038; // roughly 200 Hz at 32 kHz
        sum += low * low;
      }
      return sum / energy(pcm);
    };
    const weights = ['rifle', 'mg', 'autocannon', 'cannon'].map(body);
    assert.ok(weights[0] > .22 && weights.every((w,j) => !j || w > weights[j-1]));
    assert.ok(body('shell_pass') > 3 * body('crack'));
    const rush = synthesizeSound('incoming', i);
    assert.ok(energy(rush.slice(.12*SOUND_RATE, .17*SOUND_RATE)) > 10 * energy(rush.slice(0, .05*SOUND_RATE)));
    const tail = name => {
      const pcm = synthesizeSound(name, i);
      return energy(pcm.subarray(SOUND_RATE / 2)) / energy(pcm);
    };
    assert.ok(tail('collapse') > .3 && tail('cookoff') > .12 && tail('heavy') < .1);
  }
});

test('burst variants never repeat consecutively and rejected voices do no bank work', () => {
  const a = createMixer();
  for (let i = 0; i < 40; i++) a._play('mg', .1, 0);
  const sources = a.ctx.voices;
  assert.equal(sources.length, 28);
  assert.ok(sources.every((v, i) => !i || v.buffer !== sources[i-1].buffer));
  assert.ok(a._buffers.size <= 3);
  const size = a._buffers.size;
  a._play('battle_tail', .1, 0);
  assert.equal(a._buffers.size, size);
  a.dispose();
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

test('closest pass and hit win independently of muzzle distance, with audible stereo travel', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  a.ctx.advance(5); // let the wind finish
  const trace = (fromX, toX, z, caliberMm) => ({type:'TRACER', weaponKind:'rifle',
    fromX, fromZ:z, toX, toZ:z, caliberMm});
  a.consumeEvents([trace(50,-120,232,5.45), trace(-170,90,210,30), trace(-205,-14,210,5.45)]);
  const active = [...a._active];
  const pass = active.find(v => v.kind === 'shell_pass');
  const hit = active.find(v => v.kind === laneImpact);
  assert.ok(pass && hit && !active.some(v => v.kind === 'crack'));
  assert.ok(hit.gain.output.pan.value < 0 && hit.source.startTime > pass.source.startTime);
  assert.ok(Math.abs(pass.source.startTime - 5 - 170/890) < 1e-6);
  // Isolate the pass from the other rendered sources, including wall returns.
  for (const v of active) if (v !== pass) v.gain.gain.value = 0;
  const pcm = a.ctx.mix(5.6, 1);
  const balance = (start, end) => {
    const frame = t => Math.ceil((pass.source.startTime + t/pass.source.playbackRate.value) * SOUND_RATE);
    let left = 0, right = 0;
    for (let i = frame(start); i < frame(end); i++) {
      left += pcm[i*2] ** 2;
      right += pcm[i*2+1] ** 2;
    }
    return left / right;
  };
  assert.ok(balance(0,.009) > 4 && balance(.048,.078) < .1);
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

test('hidden sources cannot create direct, incoming, reflected, wreck or radio cues for either side', () => {
  for (const faction of ['orelia', 'severia']) {
    const a = createMixer();
    const enemy = { ...unit, isVehicle:true, speed:0, faction:faction === 'orelia' ? 'severia' : 'orelia' };
    const spotted = faction === 'orelia' ? 'spottedByOrelia' : 'spottedBySeveria';
    const shot = {unitId:enemy.id, faction:enemy.faction, weaponKind:'rifle', x:-155, z:210};
    const burst = [{...shot,type:'MUZZLE_FLASH'},
      {...shot,type:'TRACER',fromX:-155,fromZ:210,toX:18,toZ:210,caliberMm:5.45}];
    a.updateMovement([enemy, {...unit,id:'passenger',faction,carrierId:'truck'}], faction, cam, true);
    assert.equal(a._movement.size, 0);
    const initial = a.ctx.voices.length;
    a.consumeEvents([...burst, {...shot,type:'CREW_FIRE'}, {...shot,type:'ATGM_LAUNCH'},
      {...shot,type:'RICOCHET'}, {...shot,type:'HULL_DAMAGE',amount:90},
      {type:'OFFMAP_CALLED',faction:enemy.faction}, {...shot,type:'GUNFIRE',unitId:'unknown'}]);
    assert.equal(a.ctx.voices.length, initial);
    assert.equal(a._quietAt, 0);
    enemy[spotted] = true;
    a.consumeEvents(burst);
    const voices = [...a._active];
    const tail = voices.find(v => v.kind === 'battle_tail');
    const report = voices.find(v => v.kind === 'rifle');
    assert.ok(tail.source.startTime > report.source.startTime);
    assert.ok(tail.gain.output.pan.value * report.gain.output.pan.value < 0);
    a.ctx.advance(.4);
    a.consumeEvents(burst);
    assert.equal([...a._active].filter(v => v.kind === 'battle_tail').length, 1);
    enemy[spotted] = false;
    enemy.alive = false;
    const cookoff = {type:'EXPLOSION',kind:'vehicle_cookoff',faction,x:enemy.x,z:enemy.z};
    const count = a.ctx.voices.length;
    a.consumeEvents([...burst,cookoff]);
    assert.equal(a.ctx.voices.length, count);
    enemy[spotted] = true;
    a.consumeEvents([cookoff]);
    assert.equal([...a._active].at(-1).kind, 'cookoff');
    a.dispose();
    assert.equal(a._units.size, 0);
  }
});

test('kinetic hits time hull and cookoff at the victim without a second HE blast', () => {
  const a = createMixer();
  const wreck = {...unit, isVehicle:true, alive:false, x:32};
  a.updateMovement([wreck], 'orelia', cam, true);
  const target = {x:wreck.x, z:wreck.z};
  const shot = {type:'TRACER',unitId:'tank',weaponKind:'cannon_125mm',caliberMm:125,
    fromX:-166,fromZ:cam.z,toX:wreck.x,toZ:cam.z,hit:true};
  a.consumeEvents([{type:'HULL_DAMAGE',...target,amount:130,unitId:wreck.id,attackerId:'tank'},
    {type:'EXPLOSION',...target,kind:'vehicle_cookoff',faction:'severia'},
    {type:'EXPLOSION',...target,kind:'tank_ap',caliberMm:125,radius:3}, shot]);
  const voices = [...a._active];
  const start = kind => voices.find(v => v.kind === kind).source.startTime;
  assert.ok(start('shell_pass') < start('armor_pen'));
  assert.ok(Math.abs(start('armor_pen') - .2 - a._space(target,395).dist / 640) < 1e-6);
  assert.ok(start('cookoff') > start('armor_pen') + .1);
  assert.ok(!voices.some(v => ['grit','heavy','medium'].includes(v.kind)));
  a.dispose();
});

test('terrain at the endpoint determines the impact, including kinetic misses', () => {
  const a = createMixer();
  const heard = [];
  a._play = kind => heard.push(kind);
  const points = {
    siversk: [[0,0,'steel'],[42,0,'splash'],[0,210,'chip'],[42,210,'grit']],
    orchard: [[42,0,'chip'],[-300,-240,'grit']],
    axle: [[0,0,'chip'],[42,210,'grit']],
    laurelgate: [[42,0,'steel'],[-75,115,'splash'],[0,0,'chip'],[0,210,'grit']]
  };
  for (const [x,z,kind] of points[mapId]) {
    a.ctx.advance(a.ctx.currentTime + 1);
    a.updateMovement([], 'orelia', {...cam,x,z}, true);
    heard.length = 0;
    a.consumeEvents([{type:'EXPLOSION',kind:'tank_ap',x,z,radius:1.5,caliberMm:125}]);
    assert.deepEqual(heard,[kind]);
  }
  a.dispose();
});

test('resolved mortar rush leads the blast and physical damage progresses to collapse', () => {
  const a = createMixer();
  a.updateMovement([], 'orelia', cam, true);
  const heard = [];
  a._play = (kind, gain, pan, delay) => heard.push({kind,gain,pan,delay});
  const pos = {x:15,z:210};
  a.consumeEvents([{...pos,type:'EXPLOSION',kind:'mortar_he',caliberMm:82},
    {...pos,type:'BUILDING_DAMAGED',stage:1}]);
  const [rush, blast, chips] = heard;
  assert.deepEqual(heard.map(v=>v.kind), ['incoming','medium','chip']);
  assert.ok(rush.pan > 0 && rush.pan === blast.pan && blast.delay - rush.delay > .15);
  a.ctx.advance(1);
  a.consumeEvents([{...pos,type:'BUILDING_DAMAGED',stage:3}]);
  assert.ok(heard.at(-1).gain > chips.gain);
  a.consumeEvents([{...pos,type:'BUILDING_RUBBLED',stage:4}]);
  assert.equal(heard.at(-1).kind,'collapse');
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

test('Siversk has river water, Orchard has birds, and battle silences the birds', () => {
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
  for (const id of ['otf_rifle',isAxle ? 'sga_support' : 'otf_support']) {
    const s = createGameState({oreliaLoadout:[id],severiaLoadout:['sga_rifle'],seed:71,autoStartBattle:true});
    // Axle has a fixed roster. Isolate the two teams on an open firing lane.
    const shooter = s.units.find(u => u.typeId === id);
    const enemy = s.units.find(u => u.faction !== shooter.faction && u.typeId.endsWith('_rifle'));
    if (isAxle) s.units = [shooter,enemy];
    const [x,z,tx,tz] = isLaurelGate ? [-220,0,-170,0] : [0,165,0,90];
    Object.assign(shooter,{x,z,y:getElevationAt(x,z),holdFire:false});
    Object.assign(enemy,{x:tx,z:tz,y:getElevationAt(tx,tz),holdFire:true});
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
