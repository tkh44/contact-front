'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {RadioVoice}=require('./radioVoice.js');
const {RadioChatter,subscribeRadioChatter}=require('./radioChatter.js');
const {createMixer}=require('../../scripts/render_audio.cjs');
const {samples}=require('../../assets/audio/radio/manifest.json');

function fixture(t) {
  const previous=global.document;
  global.document={createElement:()=>({canPlayType:()=>'probably'})};
  t.after(()=>{if (previous) global.document=previous; else delete global.document;});
  const starts=[];
  const ctx={
    currentTime:0,
    createGain:()=>({gain:{setTargetAtTime(){}},connect(){}}),
    createBufferSource:()=>({connect(){},start(at){this.at=at; starts.push(this);},stop(at){this.stopAt=at;}}),
    decodeAudioData:async id=>({id,duration:3})
  };
  return {ctx,starts};
}

test('own-side banks match every radio manifest entry, deduplicate, and fall back to AAC', async t=>{
  const {ctx}=fixture(t), loaded=[];
  const voice=new RadioVoice(ctx,{},async url=>{
    loaded.push(url);
    return {ok:!url.endsWith('orelia_enter_building.ogg'),arrayBuffer:async()=>url};
  });
  for (const side of ['orelia','severia']) {
    await voice.prepare(side);
    const expected=samples.filter(s=>s.is_radio && s.faction.toLowerCase()===side);
    assert.equal(voice.loaded.size,expected.length);
    for(const s of expected) {
      const path=s.category==='ENTER_BUILDING'?s.url.replace('.ogg','.m4a'):s.url;
      assert.equal(voice.loaded.get(s.category).id,'./'+path);
    }
    await voice.prepare(side);
  }
  assert.equal(loaded.length,10);
  assert.ok(!loaded.some(s=>s.includes('trailer')));
  voice.dispose();
});

test('unavailable, stale, mismatched, repeated and overlapping messages never queue',async t=>{
  const {ctx,starts}=fixture(t);
  const voice=new RadioVoice(ctx,{},async url=>({ok:true,arrayBuffer:async()=>url}));
  const say=(category,urgent=false,side='orelia',speak=true)=>
    voice.transmit({category,urgency:urgent?'urgent':'normal'},{side,speak});
  const prepare=voice.prepare('orelia');
  assert.equal(say('PINNED_SMOKE',true),0);
  await prepare;
  assert.equal(starts.length,0);
  assert.equal(say('PINNED_SMOKE',true,'severia'),0);
  assert.equal(say('ENTER_BUILDING',false,'orelia',false),0);
  assert.ok(say('ENTER_BUILDING'));
  ctx.currentTime=1;
  assert.equal(say('VEHICLE_DESTROYED_ENEMY'),0);
  assert.ok(say('PINNED_SMOKE',true));
  assert.ok(starts[0].stopAt<starts[1].at);
  assert.equal(say('INCOMING_BARRAGE',true),0);
  starts[0].onended();
  assert.equal(voice.active.source,starts[1]);
  ctx.currentTime=8;
  assert.equal(say('PINNED_SMOKE',true),0);
  ctx.currentTime=34;
  assert.ok(say('PINNED_SMOKE',true));
  voice.stop();
  assert.equal(voice.active,null);
  assert.ok(starts[2].stopAt<=34.031);
  voice.dispose();
});

test('a late decode cannot bleed across factions or revive a disposed session',async t=>{
  const {ctx}=fixture(t);
  const voice=new RadioVoice(ctx,{},async url=>({ok:true,arrayBuffer:async()=>url}));
  await Promise.all([voice.prepare('orelia'),voice.prepare('severia')]);
  assert.equal(voice.loaded.size,3);
  const pending=voice.prepare('orelia');
  voice.dispose();
  await pending;
  assert.equal(voice.loaded.size,0);
});

test('no hidden death, contact or AI waypoint leaks through the radio',t=>{
  const seen=[];
  t.after(subscribeRadioChatter((entry,context)=>seen.push({entry,context})));
  const radio=new RadioChatter();
  const enemy={id:'a',faction:'severia',x:0,z:100,isVehicle:true,alive:true,spottedByOrelia:true};
  const state={units:[enemy],phase:'battle',playerFaction:'orelia'};
  radio.update(state);
  assert.equal(seen.length,1);
  radio.advance(24);
  enemy.spottedByOrelia=false;
  enemy.alive=false;
  radio.update(state);
  const attack={type:'AI_COUNTERATTACK',faction:'severia',unitId:'a',x:380,z:-80};
  radio.consumeEvents([attack,{type:'SQUAD_CONTACT',faction:'orelia',unitId:'b',targetId:'a'}],state);
  assert.equal(seen.length,1);
  enemy.alive=enemy.spottedByOrelia=true;
  radio.consumeEvents([attack],state);
  assert.equal(seen[1].entry.x,enemy.x);
  assert.equal(seen[1].entry.z,enemy.z);
});

test('entry confirms the actual location and never calls a bunker a farmhouse',t=>{
  const seen=[];
  t.after(subscribeRadioChatter((entry,context)=>seen.push({entry,context})));
  const radio=new RadioChatter();
  const friendly={id:'a',faction:'orelia',alive:true};
  const state={units:[friendly],phase:'battle',playerFaction:'orelia'};
  radio.update(state);
  for (const buildingName of ['Observation bunker','Birch Lane Farmhouse']) {
    radio.advance(24);
    radio.consumeEvents([{type:'SQUAD_ENTER_BUILDING',unitId:'a',faction:'orelia',buildingName}],state);
    assert.ok(seen.at(-1).entry.text.includes(buildingName));
  }
  assert.equal(seen[0].context.speak,false);
  assert.equal(seen[1].context.speak,true);
  radio.advance(3);
  friendly.moraleState='Pinned';
  radio.update(state);
  assert.equal(seen.at(-1).entry.category,'PINNED_SMOKE');
});

test('arrival acknowledgement works without speech and stops when paused',()=>{
  const a=createMixer();
  try {
    a.updateMovement([], 'orelia', null, true);
    const radio=new RadioChatter();
    radio.consumeEvents([{type:'AMMO_RESUPPLY'}],{phase:'battle',units:[],playerFaction:'orelia'});
    assert.deepEqual([...a._active].slice(-2).map(v=>v.kind),['radio_squelch','order']);
    a.updateMovement([], 'orelia', null,false);
    assert.equal(a._active.size,0);
  } finally {a.dispose();}
});
