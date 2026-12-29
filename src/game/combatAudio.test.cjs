'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMixer, fixture } = require('../../scripts/render_audio.cjs');
const {
  CombatAudio,
  synthesizeSound,
  SOUND_RATE,
  SPEED_OF_SOUND,
  MAX_MUZZLE_BOOM_DELAY,
  MAX_STEREO_PAN,
  muzzleBoomDelay,
  distanceLowpassHz,
  projectStereoPan
} = require('./combatAudio.js');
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
  assert.deepEqual(volley('thermobaric', 93, 'cannon_125mm'), ['breach']);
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
  for (const name of ['tube', 'fieldgun', 'rifle', 'suppressed', 'mg', 'autocannon', 'cannon', 'rocket', 'guided', 'breach', 'grenade', 'heavy', 'medium', 'collapse',
    'steel', 'ricochet', 'grit', 'smoke', 'motor', 'track', 'tyre', 'suspension', 'shift', 'bowWave', 'boot', 'breeze', 'select', 'order', 'alert',
    'diesel','coast','crack','lark','orchard','river',
    'whistle', 'firecrackle', 'armor_pen', 'infantry_hit', 'valley_echo', 'radio_squelch',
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
    assert.ok(echo.level > direct.level * .04 && echo.level <= direct.level * .276);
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

function createWebAudioMock() {
  const created = { filters: [], oscillators: [], panners: [], gains: [], sources: [] };
  class MockParam {
    constructor(v = 0) { this.value = v; this.events = []; }
    setValueAtTime(value, time) { this.value = value; this.events.push({ op: 'set', value, time }); }
    linearRampToValueAtTime(value, time) { this.events.push({ op: 'linear', value, time }); }
    exponentialRampToValueAtTime(value, time) { this.events.push({ op: 'exp', value, time }); }
    setTargetAtTime(value, time, tau) { this.target = { value, time, tau }; this.events.push({ op: 'target', value, time, tau }); }
    cancelScheduledValues(time) { this.events = this.events.filter(e => e.time < time); }
  }
  class MockWebAudioContext {
    constructor() { this.currentTime = 0; this.state = 'running'; }
    createBuffer(ch, count, rate) {
      const data = new Float32Array(count);
      return { getChannelData: () => data, duration: count / rate };
    }
    createBufferSource() {
      const node = {
        playbackRate: { value: 1 },
        outputs: [],
        connect(dst) { this.outputs.push(dst); },
        start(when) { this.startTime = when; },
        stop(when) { this.stopTime = when; }
      };
      created.sources.push(node);
      return node;
    }
    createOscillator() {
      const node = {
        type: 'sine',
        frequency: new MockParam(440),
        outputs: [],
        connect(dst) { this.outputs.push(dst); },
        start(when) { this.startTime = when; },
        stop(when) { this.stopTime = when; }
      };
      created.oscillators.push(node);
      return node;
    }
    createBiquadFilter() {
      const node = {
        type: 'lowpass',
        frequency: new MockParam(350),
        Q: new MockParam(1),
        outputs: [],
        connect(dst) { this.outputs.push(dst); }
      };
      created.filters.push(node);
      return node;
    }
    createGain() {
      const node = {
        gain: new MockParam(1),
        outputs: [],
        connect(dst) { this.outputs.push(dst); }
      };
      created.gains.push(node);
      return node;
    }
    createStereoPanner() {
      const node = {
        pan: new MockParam(0),
        outputs: [],
        connect(dst) { this.outputs.push(dst); }
      };
      created.panners.push(node);
      return node;
    }
    createDynamicsCompressor() {
      return {
        threshold: new MockParam(-24), knee: new MockParam(30), ratio: new MockParam(12),
        attack: new MockParam(.003), release: new MockParam(.25), connect() {}
      };
    }
    async close() { this.state = 'closed'; }
  }
  const prev = globalThis.window;
  globalThis.window = { AudioContext: MockWebAudioContext, addEventListener() {}, removeEventListener() {} };
  try {
    const audio = new CombatAudio({ radioChatter: false });
    audio.unlock();
    return { audio, created };
  } finally {
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  }
}

test('supersonic ballistic crack precedes distance-delayed subsonic muzzle boom across high-velocity weapons', () => {
  assert.equal(SPEED_OF_SOUND, 343);
  assert.equal(MAX_MUZZLE_BOOM_DELAY, .28);
  assert.equal(muzzleBoomDelay(0), 0);
  assert.equal(muzzleBoomDelay(-10), 0);
  assert.equal(muzzleBoomDelay(NaN), 0);
  assert.ok(Math.abs(muzzleBoomDelay(34.3) - .1) < 1e-9);
  assert.ok(Math.abs(muzzleBoomDelay(68.6) - .2) < 1e-9);
  assert.equal(muzzleBoomDelay(150), .28);

  const { audio } = createWebAudioMock();
  audio.updateMovement([], 'orelia', cam, true);

  const cases = [
    { kind: 'rifle', events: [
      { type: 'MUZZLE_FLASH', unitId: 'r1', weaponKind: 'rifle', x: -85, z: cam.z },
      { type: 'TRACER', unitId: 'r1', weaponKind: 'rifle', fromX: -85, fromZ: cam.z, toX: 45, toZ: cam.z, caliberMm: 5.45 }
    ], passKind: 'crack', boomKind: 'rifle', filterType: 'bandpass' },
    { kind: 'mg', events: [
      { type: 'MUZZLE_FLASH', unitId: 'm1', weaponKind: 'mg', x: -80, z: cam.z },
      { type: 'TRACER', unitId: 'm1', weaponKind: 'mg', fromX: -80, fromZ: cam.z, toX: 45, toZ: cam.z, caliberMm: 7.62 }
    ], passKind: 'crack', boomKind: 'mg', filterType: 'bandpass' },
    { kind: 'autocannon_30mm', events: [
      { type: 'MUZZLE_FLASH', unitId: 'a1', weaponKind: 'autocannon_30mm', x: -95, z: cam.z },
      { type: 'TRACER', unitId: 'a1', weaponKind: 'autocannon_30mm', fromX: -95, fromZ: cam.z, toX: 50, toZ: cam.z, caliberMm: 30 }
    ], passKind: 'shell_pass', boomKind: 'autocannon', filterType: 'lowpass' },
    { kind: 'cannon_125mm', events: [
      { type: 'MUZZLE_FLASH', unitId: 't1', weaponKind: 'cannon_125mm', x: -120, z: cam.z },
      { type: 'TRACER', unitId: 't1', weaponKind: 'cannon_125mm', fromX: -120, fromZ: cam.z, toX: 60, toZ: cam.z, caliberMm: 125 }
    ], passKind: 'shell_pass', boomKind: 'cannon', filterType: 'lowpass' },
    { kind: 'at_100mm', events: [
      { type: 'CREW_FIRE', unitId: 'g1', weapon: 'gun', x: -110, z: cam.z, targetX: 60, targetZ: cam.z, caliberMm: 100 }
    ], passKind: 'shell_pass', boomKind: 'fieldgun', filterType: 'lowpass' }
  ];

  for (const c of cases) {
    audio.ctx.currentTime += 2;
    audio._active.clear();
    audio.consumeEvents(c.events);
    const active = [...audio._active];
    const pass = active.find(v => v.kind === c.passKind);
    const boom = active.find(v => v.kind === c.boomKind);
    assert.ok(pass && boom, c.kind + ' should emit both supersonic pass and muzzle boom');
    const dist = audio._space({ x: c.events[0].fromX ?? c.events[0].x, z: cam.z }, 600).dist;
    const expectedBoom = audio.ctx.currentTime + muzzleBoomDelay(dist);
    assert.ok(Math.abs(boom.source.startTime - expectedBoom) < 1e-6, c.kind + ' boom delay matches dist/343 clamp');
    assert.ok(pass.source.startTime < boom.source.startTime, c.kind + ' crack arrives before muzzle boom');
    assert.equal(pass.filter.type, c.filterType, c.kind + ' pass filter type');
    assert.equal(boom.filter.type, 'lowpass', c.kind + ' boom lowpass filter');
  }

  // Direct at_100mm MUZZLE_FLASH also routes cleanly to fieldgun.
  audio.ctx.currentTime += 2;
  audio._active.clear();
  audio.consumeEvents([{ type: 'MUZZLE_FLASH', unitId: 'at1', weaponKind: 'at_100mm', x: -60, z: cam.z }]);
  assert.ok([...audio._active].some(v => v.kind === 'fieldgun'));
  audio.dispose();
});

test('distance low-pass curve drops smoothly with range and camera altitude and wires BiquadFilterNode', () => {
  const ranges = [0, 40, 100, 180, 350, 600];
  const cutoffs = ranges.map(d => distanceLowpassHz(d, 50, false));
  for (let i = 1; i < cutoffs.length; i++) {
    assert.ok(cutoffs[i] < cutoffs[i - 1], 'cutoff must decrease monotonically with distance');
  }
  assert.ok(cutoffs[0] >= 12000 && cutoffs.at(-1) >= 650 && cutoffs.at(-1) <= 1000);
  assert.ok(distanceLowpassHz(80, 180, false) < distanceLowpassHz(80, 50, false), 'higher altitude softens cutoff');
  assert.ok(Number.isFinite(distanceLowpassHz(NaN, NaN, false)));

  const { audio } = createWebAudioMock();
  audio.updateMovement([], 'orelia', { x: 0, z: 210, height: 50, yaw: 0 }, true);
  audio.playGunfire({ x: 18, z: 210 }, 'cannon');
  const nearVoice = [...audio._active].find(v => v.kind === 'cannon');
  audio.ctx.currentTime += 1;
  audio._active.clear();
  audio.playGunfire({ x: 260, z: 210 }, 'cannon');
  const farVoice = [...audio._active].find(v => v.kind === 'cannon');
  assert.ok(nearVoice.filter && farVoice.filter);
  assert.equal(nearVoice.filter.type, 'lowpass');
  assert.equal(farVoice.filter.type, 'lowpass');
  assert.ok(nearVoice.filter.frequency.value > 8000, 'near bridge fight stays crisp');
  assert.ok(farVoice.filter.frequency.value < 3200, 'distant cross-river fire rolls off smoothly');
  assert.ok(farVoice.filter.frequency.value < nearVoice.filter.frequency.value);

  // Radio commands bypass distance low-pass filtering so UI cues remain clear.
  audio.playRadioClick('order');
  const radioVoice = [...audio._active].find(v => v.kind === 'order');
  assert.equal(radioVoice.filter, null);
  audio.dispose();
});

test('ricochet wires dual-oscillator swept synth + high-Q resonant filter and differentiates armor vs infantry hits', () => {
  const { audio } = createWebAudioMock();
  audio.updateMovement([], 'orelia', cam, true);
  audio.consumeEvents([{ type: 'RICOCHET', x: 28, z: cam.z }]);
  const active = [...audio._active];
  const pcmVoice = active.find(v => v.kind === 'ricochet');
  const synth = active.find(v => v.kind === 'ricochet_synth');
  assert.ok(pcmVoice && synth, 'RICOCHET triggers both transient PCM and live dual-oscillator synth');
  assert.equal(synth.osc1.type, 'sawtooth');
  assert.equal(synth.osc2.type, 'sine');
  const f1Set = synth.osc1.frequency.events.find(e => e.op === 'set');
  const f1End = synth.osc1.frequency.events.find(e => e.op === 'exp');
  const f2Set = synth.osc2.frequency.events.find(e => e.op === 'set');
  const f2End = synth.osc2.frequency.events.find(e => e.op === 'exp');
  assert.ok(f1Set && f1End && f1End.value < f1Set.value * .4, 'primary oscillator sweeps downward');
  assert.ok(f2Set && f2End && f2Set.value > f1Set.value * 1.4 && f2End.value < f2Set.value * .4, 'secondary metallic harmonic sweeps downward');
  assert.ok(synth.filter && synth.filter.type === 'bandpass' && synth.filter.Q.value >= 6, 'high-Q resonant bandpass ring');
  assert.equal(synth.osc1.outputs[0], synth.filter);
  assert.equal(synth.osc2.outputs[0], synth.filter);
  assert.equal(synth.filter.outputs[0], synth.gain);
  assert.equal(synth.gain.outputs[0], synth.panner);
  assert.equal(synth.panner.outputs[0], audio.fieldGain);
  assert.ok(synth.panner.pan.value > 0 && Math.abs(synth.panner.pan.value) <= MAX_STEREO_PAN);

  // Pausing immediately stops both oscillators and clears active voices.
  audio.updateMovement([], 'orelia', cam, false);
  assert.equal(audio._active.size, 0);
  assert.equal(synth.osc1.stopTime, audio.ctx.currentTime);
  assert.equal(synth.osc2.stopTime, audio.ctx.currentTime);

  // Spectral separation: HULL_DAMAGE (armor_pen) has heavy sub-bass punch, RICOCHET is bright metallic,
  // and infantry CASUALTY / SUPPRESSION_HIT is dry non-metallic mid-band and respects spotting.
  const bandRatios = name => {
    const pcm = synthesizeSound(name, 0);
    let sumSq = 0, lp150 = 0, lp1500 = 0, subSq = 0, hiSq = 0;
    const a150 = 1 - Math.exp(-2 * Math.PI * 150 / SOUND_RATE);
    const a1500 = 1 - Math.exp(-2 * Math.PI * 1500 / SOUND_RATE);
    for (const x of pcm) {
      sumSq += x * x;
      lp150 += (x - lp150) * a150;
      lp1500 += (x - lp1500) * a1500;
      subSq += lp150 * lp150;
      hiSq += (x - lp1500) * (x - lp1500);
    }
    return { sub: subSq / sumSq, hi: hiSq / sumSq, len: pcm.length };
  };
  const hull = bandRatios('armor_pen');
  const rico = bandRatios('ricochet');
  const inf = bandRatios('infantry_hit');
  assert.ok(hull.sub > .25 && hull.sub > 4 * inf.sub, 'armor_pen carries heavy sub-bass hull punch');
  assert.ok(rico.hi > .35 && rico.sub < .05, 'ricochet carries crisp high-frequency metallic ring');
  assert.ok(inf.len < hull.len * .4 && inf.sub < .12, 'infantry_hit is short and non-boomy');

  audio.updateMovement([{ ...unit, id: 'hidden_inf', faction: 'severia' }], 'orelia', cam, true);
  audio._active.clear();
  audio.consumeEvents([{ type: 'CASUALTY', unitId: 'hidden_inf', faction: 'severia', x: 12, z: cam.z }]);
  assert.equal(audio._active.size, 0, 'unspotted enemy casualty produces no audio leak');
  audio.consumeEvents([{ type: 'CASUALTY', unitId: 'friendly_inf', faction: 'orelia', x: 12, z: cam.z }]);
  assert.ok([...audio._active].some(v => v.kind === 'infantry_hit'));
  audio.dispose();
});

test('camera-yaw stereo panning projects onto camera right vector and clamps strictly within [-0.78, 0.78]', () => {
  assert.equal(MAX_STEREO_PAN, .78);
  // Default yaw = 0 falls back cleanly to world +X.
  assert.ok(projectStereoPan(40, 0, 50, 0) > 0);
  assert.ok(projectStereoPan(-40, 0, 50, 0) < 0);
  assert.equal(projectStereoPan(0, 60, 50, 0), 0);
  assert.equal(projectStereoPan(40, 0, 50, undefined), projectStereoPan(40, 0, 50, 0));

  // Rotate camera 90 degrees (+PI/2): right vector is (0, -1), so -Z is right and +Z is left.
  assert.ok(projectStereoPan(0, -40, 50, Math.PI / 2) > 0);
  assert.ok(projectStereoPan(0, 40, 50, Math.PI / 2) < 0);
  assert.ok(Math.abs(projectStereoPan(40, 0, 50, Math.PI / 2)) < 1e-12);

  // Rotate camera 180 degrees (PI): right vector is (-1, 0), flipping left/right ears.
  assert.ok(projectStereoPan(40, 0, 50, Math.PI) < 0);
  assert.ok(projectStereoPan(-40, 0, 50, Math.PI) > 0);

  // Extreme flank distances at low camera altitude never exceed [-0.78, 0.78].
  const a = createMixer();
  for (const yaw of [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    a.setListener(0, 0, 20, yaw);
    for (const [x, z] of [[1000, 0], [-1000, 0], [0, 1000], [0, -1000], [700, -700], [-700, 700]]) {
      const { pan } = a._space({ x, z }, 2000);
      assert.ok(pan >= -MAX_STEREO_PAN && pan <= MAX_STEREO_PAN, `pan ${pan} out of [-0.78, 0.78]`);
    }
  }
  a.setListener(0, 210, 20, 0);
  a.updateMovement([], 'orelia', { x: 0, z: 210, height: 20, yaw: 0 }, true);
  a.playGunfire({ x: 250, z: 210 }, 'cannon');
  const cannon = [...a._active].find(v => v.kind === 'cannon');
  assert.ok(cannon.panner.pan.value > .6 && cannon.panner.pan.value <= MAX_STEREO_PAN);
  a.dispose();
});

test('20-unit heavy firefight and offline mixes stay <= -1.5 dBFS with zero NaN/clipping and pause invariance', () => {
  for (const stress of [false, true]) {
    const { samples, maxVoices } = fixture(stress);
    let peak = 0, sumSq = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      assert.ok(Number.isFinite(s), 'no NaN/Infinity in offline PCM');
      const a = Math.abs(s);
      if (a > peak) peak = a;
      sumSq += s * s;
    }
    const peakDbfs = 20 * Math.log10(peak);
    const rmsDbfs = 20 * Math.log10(Math.sqrt(sumSq / samples.length));
    assert.ok(peak < 1 && peakDbfs <= -1.5, `peak ${peakDbfs.toFixed(2)} dBFS exceeds -1.5 dBFS guardrail`);
    assert.ok(rmsDbfs > -42 && rmsDbfs < -12, `rms ${rmsDbfs.toFixed(2)} dBFS out of expected range`);
    assert.ok(maxVoices <= 36);
  }

  // Heavy 20-unit simultaneous firefight + wreck pause-invariance check.
  const a = createMixer();
  const wreck = { ...unit, id: 'w0', alive: false, isVehicle: true, x: 6, z: cam.z };
  const units = [wreck, ...Array.from({ length: 20 }, (_, i) => ({
    ...unit, id: 'u' + i, x: (i - 10) * 14, z: cam.z + (i % 3 - 1) * 18,
    isVehicle: i % 4 === 0, speed: 3 + (i % 5)
  }))];
  let maxActive = 0;
  for (let tick = 0; tick < 90; tick++) {
    a.ctx.advance(tick / 30);
    if (tick % 3 === 0) a.updateMovement(units, 'orelia', cam, true);
    const evs = [];
    for (let i = 0; i < 20; i++) {
      const x = (i - 10) * 14;
      const w = i % 5 === 0 ? 'cannon_125mm' : i % 3 === 0 ? 'autocannon_30mm' : i % 2 === 0 ? 'mg' : 'rifle';
      evs.push({ type: 'MUZZLE_FLASH', unitId: 'u' + i, weaponKind: w, x, z: cam.z });
      if (i % 4 === 0) evs.push({ type: 'RICOCHET', unitId: 'u' + i, x: x + 4, z: cam.z });
      if (i % 7 === 0) evs.push({ type: 'HULL_DAMAGE', unitId: 'u' + i, amount: 80, x: x + 2, z: cam.z });
      if (i % 6 === 0) evs.push({ type: 'CASUALTY', unitId: 'u' + i, x: x - 3, z: cam.z });
    }
    a.consumeEvents(evs);
    maxActive = Math.max(maxActive, a._active.size);
  }
  const wreckBeforePause = a._wreckMap.get('w0')?.firstSeenAt;
  a.ctx.advance(3.1);
  a.updateMovement(units, 'orelia', cam, false);
  assert.equal(a._active.size, 0, 'pause clears all active voices');
  assert.equal(a._wreckMap.get('w0')?.firstSeenAt, wreckBeforePause, 'pause preserves wreck cooling clock');
  const pcm = a.ctx.mix(4, a.masterVolume);
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    assert.ok(Number.isFinite(pcm[i]));
    const v = Math.abs(pcm[i]);
    if (v > peak) peak = v;
  }
  const peakDbfs = 20 * Math.log10(peak);
  assert.ok(maxActive <= 36, `maxActive ${maxActive} exceeds cap`);
  assert.ok(peak < 1 && peakDbfs <= -1.5, `20-unit firefight peak ${peakDbfs.toFixed(2)} dBFS exceeds -1.5 dBFS`);
  a.dispose();
});

test('scout precision fire produces one short report and suppressed carbines fire a quieter pair', () => {
  const audio = createMixer();
  audio.updateMovement([], 'orelia', cam, true);
  const sounds = [];
  audio._play = (kind, gain) => sounds.push({kind, gain});
  function volley(flags) {
    audio.ctx.advance(audio.ctx.currentTime + .8);
    sounds.length = 0;
    const tags = {unitId:'patrol', weaponKind:'rifle', ...flags};
    audio.consumeEvents([
      {type:'MUZZLE_FLASH', x:-12, z:210, ...tags},
      {type:'TRACER', fromX:-12, fromZ:210, toX:18, toZ:210, caliberMm:7.62, ...tags}
    ]);
    return sounds.slice();
  }
  const rifle = volley({});
  const sniper = volley({sniper:true, suppressed:true});
  const patrol = volley({suppressed:true});
  assert.deepEqual(sniper.map(s=>s.kind), ['suppressed',laneImpact]);
  assert.deepEqual(patrol.map(s=>s.kind), ['suppressed','suppressed',laneImpact]);
  assert.ok(rifle[0].gain > sniper[0].gain && sniper[0].gain > patrol[0].gain);
  assert.ok(synthesizeSound('suppressed').length < synthesizeSound('rifle').length / 2);
  assert.deepEqual(volley({sniper:true, faction:'severia'}), []);
  audio.dispose();
});

test('guided launch, disposable AT flash and breacher have distinct report envelopes',()=>{
  const audio=createMixer();
  audio.updateMovement([], 'orelia', cam, true);
  const played=[];
  audio._play=kind=>played.push(kind);
  audio.consumeEvents([
    {type:'ATGM_LAUNCH',fromX:8,fromZ:210},
    {type:'MUZZLE_FLASH',weaponKind:'atgm',x:9,z:210},
    {type:'MUZZLE_FLASH',weaponKind:'thermobaric',x:10,z:210},
    {type:'EXPLOSION',kind:'grenade',x:11,z:210,caliberMm:40}
  ],[]);
  assert.deepEqual(played,['guided','rocket','breach','grenade']);
  for (let variant=0; variant<3; variant++) {
    const tail=kind=>{
      const samples=synthesizeSound(kind,variant);
      const energy=chunk=>chunk.reduce((sum,v)=>sum+v*v,0);
      return energy(samples.subarray(.2*SOUND_RATE))/energy(samples);
    };
    assert.ok(tail('guided')>.25);
    assert.ok(tail('breach') > tail('rocket'));
  }
  audio.dispose();
});

test('rotated rooms, live collapse, replay restore and forest dampening affect only audible reports',()=>{
  const {audio}=createWebAudioMock();
  const {INITIAL_FORESTS,getTerrainTypeAt}=require('./mapData.js');
  const tree=INITIAL_FORESTS.find(f=>getTerrainTypeAt(f.x,f.z)==='forest');
  const wall={x:0,z:202,width:22,depth:5,rotY:Math.PI/2};
  const fire=(source,buildings,faction='orelia')=>{
    const {x,z}=source;
    audio.ctx.currentTime++;
    audio.updateMovement([], 'orelia', {...cam,x,z}, true);
    audio._active.clear();
    audio.consumeEvents([{type:'MUZZLE_FLASH',weaponKind:'mg',x,z,faction}],buildings);
    return [...audio._active].filter(v=>v.kind==='mg');
  };
  const room=fire(cam,[wall]);
  const rubble=fire(cam,[{...wall,state:'rubbled'}]);
  const restored=fire(cam,[wall]);
  const cutoff=voices=>voices[0].filter.frequency.value;
  const expectedHz=distanceLowpassHz(18,50);
  assert.ok(cutoff(room)<cutoff(rubble));
  assert.equal(cutoff(restored),cutoff(room));
  assert.ok(room.at(-1).source.startTime-room[0].source.startTime<.035);
  assert.ok(rubble.at(-1).source.startTime-rubble[0].source.startTime>.10);
  assert.ok(cutoff(fire(tree,[])) < .8 * expectedHz);
  assert.deepEqual(fire(cam,[wall],'severia'),[]);
  audio.dispose();
});

test('near explosions muffle field only after arrival, restore highs and reset on pause',()=>{
  const {audio}=createWebAudioMock();
  const field=audio.fieldGain.outputs[0];
  const step=time=>{audio.ctx.currentTime=time; audio.updateMovement([], 'orelia', cam, true);};
  step(0);
  audio.playExplosion({...cam,x:100});
  step(.20);
  assert.equal(field.frequency.events.length,0);
  audio.playExplosion(cam,'heavy',.3);
  step(.49);
  assert.equal(field.frequency.events.length,0);
  step(.60);
  const [dip,recover]=field.frequency.events;
  assert.ok(dip.time>.60 && dip.value<4000);
  assert.ok(recover.time>dip.time && recover.value>=14000);
  audio.playRadioClick('order');
  assert.equal([...audio._active].find(v=>v.kind==='order').panner.outputs[0],audio.compressor);
  audio.updateMovement([], 'orelia', cam, false);
  assert.equal(field.frequency.events.length,1);
  assert.equal(field.frequency.events[0].value,recover.value);
  audio.dispose();
});

test('vehicle load follows grade and suspended mass settles on smooth ground',()=>{
  const {chassisBeat,driveLoad,runningGear}=require('./vehicleAudio.js');
  const voice={speed:5};
  const sample=(x,y,at)=>{
    chassisBeat(voice,{x,y,z:210,speed:5},at);
    return driveLoad(voice,5,false).load;
  };
  const flat=sample(0,2,0);
  const uphill=sample(1,2.15,.2);
  assert.ok(uphill>flat);
  assert.equal(runningGear(voice,false).kind,'suspension');
  sample(2,2.3,.4);
  assert.notEqual(runningGear(voice,false).kind,'suspension');
  assert.ok(sample(3,2.15,.6)<flat);
  assert.notEqual(runningGear(voice,false).kind,'suspension','compression cooldown');
  sample(35,21,.8);
  assert.notEqual(runningGear(voice,false).kind,'suspension','no bump across a seek');
  sample(36,19,4);
  assert.notEqual(runningGear(voice,false).kind,'suspension','no bump across a stalled frame');
});

test('only visible moving vehicles produce mechanical cues and braking never loops',()=>{
  for (const faction of ['orelia','severia']) {
    const audio=createMixer();
    const sounds=[];
    audio._play=(kind)=>sounds.push(kind);
    const moving={...unit,isVehicle:true,mobility:'wheeled',y:2,faction:faction==='orelia'?'severia':'orelia'};
    const spot=faction==='orelia'?'spottedByOrelia':'spottedBySeveria';
    const step=(t,x,y,speed)=>{
      audio.ctx.advance(t);
      audio.updateMovement([{...moving,x,y,speed}],faction,cam,true);
    };
    step(0,1,2,3);
    step(.5,2,3,6);
    assert.equal(audio._movement.size,0);
    moving[spot]=true;
    step(1,3,4,3);
    step(1.5,4,4.2,6);
    assert.ok(sounds.includes('shift') && sounds.includes('suspension'));
    moving[spot]=false;
    sounds.length=0;
    step(2,5,2,9);
    step(2.5,6,2,0);
    const cues=['shift','suspension','motor','coast','tyre','bowWave'];
    assert.ok(!sounds.some(s=>cues.includes(s)));
    moving[spot]=true;
    step(3,8,2,9);
    step(3.5,9,2,6);
    step(4,10,2,3);
    step(4.5,11,2,0);
    assert.equal(sounds.filter(s=>s==='coast').length,1);
    audio.updateMovement([],faction,cam,false);
    assert.equal(audio._movement.size,0);
    audio.dispose();
  }
});

if (mapId==='siversk') test('Siversk road edge, bridge joints and western ford respond to simulated movement',()=>{
  const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
  const { getElevationAt } = require('./mapData.js');
  for (const [id,x,z,tx,tz,seconds] of [
    ['otf_btr',0,210,25,210,6],['otf_tank',0,58,0,21,7],['sga_ifv',-308,-53,-308,0,8]
  ]) {
    const orelia=id.startsWith('otf');
    const state=createGameState({
      oreliaLoadout:[orelia?id:'otf_rifle'],severiaLoadout:[orelia?'sga_rifle':id],
      seed:2026,autoStartBattle:true
    });
    const v=state.units.find(u=>u.typeId===id);
    Object.assign(v,{x,z,y:getElevationAt(x,z),hullYaw:Math.atan2(tx-x,tz-z),holdFire:true});
    const order={cmd:'ORDER_UNITS',faction:v.faction,orderType:'FAST_MOVE',x:tx,z:tz,unitIds:[v.id]};
    const camera={x:(x+tx)/2,z:(z+tz)/2,height:39,yaw:0};
    const audio=createMixer(), cues=[];
    audio._play=kind=>cues.push(kind);
    for (let tick=0;tick<seconds*SIM_TICK_RATE;tick++) {
      stepGameState(state,tick?[]:[order]);
      audio.ctx.advance(tick/SIM_TICK_RATE);
      audio.updateMovement([v],v.faction,camera,true);
    }
    assert.ok(cues.includes('shift'),id);
    assert.ok(cues.includes('suspension'),id);
    assert.equal(cues.includes('bowWave'),!orelia,id);
    if (id==='otf_tank') assert.ok(cues.filter(k=>k==='suspension').length >= 2);
    audio.dispose();
  }
});
