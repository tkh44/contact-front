const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {RadioChatter}=require('./radioChatter.js');
const {RadioVoice}=require('./radioVoice.js');
const {flightClips}=require('./flightCalls.js');

for (const side of ['orelia','severia']) test(side+' pilots announce their own runs and warn only nearby defenders',()=>{
  const state={phase:'battle',playerFaction:side,units:[{x:0,z:0,alive:true,faction:side}]};
  const call={type:'OFFMAP_CALLED',strikeKind:'he',faction:side,x:0,z:20,flight:'jet'};
  const net=new RadioChatter({emitGlobal:false});
  const send=e=>net.consumeEvents([{...call,...e}],state);
  const pilot=side==='orelia'?'FALCON':'VIPER';
  send({});
  assert.equal(net.entries.at(-1).callsign,pilot+'-1');
  net.advance(6);
  send({flight:'strafe'});
  assert.equal(net.entries.at(-1).callsign,pilot+'-2');
  net.advance(6);
  send({faction:'enemy',x:200});
  assert.equal(net.entries.length,0);
  send({faction:'enemy'});
  assert.equal(net.entries.at(-1).category,'AIR_ALERT');
});

test('air voice bank loads once and plays just the requested clip',async t=>{
  const previous=global.document;
  global.document={createElement:()=>({canPlayType:()=>''})};
  t.after(()=>previous ? global.document=previous : delete global.document);
  const starts=[],files=[];
  const ctx={currentTime:0,createGain:()=>({gain:{setTargetAtTime(){}},connect(){}}),
    createBufferSource:()=>({connect(){},start:(...args)=>starts.push(args.slice(1)),stop(){}}),
    decodeAudioData:async id=>({id,duration:7})};
  const voice=new RadioVoice(ctx,{},async url=>{
    files.push(url);
    return {ok:true,arrayBuffer:async()=>url};
  });
  for (const side of ['orelia','severia']) {
    await voice.prepare(side);
    await Promise.all([voice.prepareFlight(side),voice.prepareFlight(side)]);
    assert.equal(files.filter(x=>x.endsWith('/flight/'+side+'.m4a')).length,1);
    for (const [category,clip] of Object.entries(flightClips[side])) {
      ctx.currentTime+=8;
      assert.ok(voice.transmit({category,urgency:'urgent'},{side,speak:true}));
      assert.deepEqual(starts.at(-1),clip);
    }
  }
  voice.dispose();
  assert.equal(voice.flight,null);
});
