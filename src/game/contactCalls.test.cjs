'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('./runSimCli.js');
const {RadioChatter}=require('./radioChatter.js');
const {RadioVoice}=require('./radioVoice.js');
const {contactClips}=require('./contactCalls.js');

for (const side of ['orelia','severia']) test(side+' shout is squad-relative, allied, and tied to a living caller and HQ',()=>{
  const radio=new RadioChatter({emitGlobal:false});
  const team={id:side+'_4',faction:side,alive:true,x:12,z:13};
  const officer={id:side+'_1',faction:side,isOfficer:true,alive:true};
  const state={units:[officer,team],phase:'battle',playerFaction:side};
  const call={type:'CONTACT_DIRECTION',direction:'left',unitId:team.id,faction:side,x:888,z:999};
  const send=()=>radio.consumeEvents([call],state);
  const reports=[];
  const feed=new RadioChatter({emitGlobal:false,onContact:r=>reports.push(r)});
  feed.consumeEvents([call],state);
  feed.consumeEvents([call],state);
  assert.deepEqual(reports.map(r=>[r.unitId,r.x,r.z]),[[team.id,12,13]]);
  assert.equal(feed.entries.length,0);
  radio.consumeEvents([{...call,direction:'bogus'},{...call,faction:'other'}],state);
  radio.consumeEvents([call],state,'other');
  for(const bad of [{carrierId:'v'},{isVehicle:true},{alive:false},{faction:'other'}]){
    const u={...team,...bad};
    radio.consumeEvents([call],{...state,units:[u]});
  }
  assert.equal(radio.entries.length,0);
  send();send();
  assert.equal(radio.entries.length,1);
  const entry=radio.entries[0];
  assert.equal(entry.callsign,side==='orelia'?'KESTREL-04':'ROOK-04');
  assert.equal(entry.checkIn,4);
  assert.match(entry.text,/Contact left!/);
  assert.deepEqual([entry.x,entry.z],[12,13]);
  radio.advance(9);
  call.direction='rear';
  send();
  assert.equal(radio.entries.at(-1).direction,'rear');
  assert.equal(radio.entries.at(-1).checkIn,undefined);
  radio.advance(46);officer.alive=false;send();
  assert.equal(radio.entries.at(-1).checkIn,undefined);
  radio.reset();officer.alive=true;send();
  assert.equal(radio.entries.at(-1).checkIn,4);
});

test('decoded sprite offsets select the correct shout, number and reply, all cancelled on pause',async t=>{
  const old=global.document;
  global.document={createElement:()=>({canPlayType:()=>'probably'})};
  t.after(()=>old ? global.document=old : delete global.document);
  const starts=[],stops=[],fetches=[];
  const ctx={currentTime:0,createGain:()=>({gain:{setTargetAtTime(){}},connect(){}}),
    createBufferSource:()=>({connect(){},start:(...args)=>starts.push(args),stop:t=>stops.push(t)}),
    decodeAudioData:async id=>({id,duration:45})};
  const api=new RadioVoice(ctx,{},async (url,options)=>{
    if (url.includes('contact/')) assert.equal(options.cache,'no-cache');
    fetches.push(url);
    return {ok:!url.endsWith('orelia.ogg'),arrayBuffer:async()=>url};
  });
  await api.prepare('orelia');
  await Promise.all([api.prepareContact('orelia'),api.prepareContact('orelia')]);
  assert.equal(fetches.filter(url=>url.includes('contact/')).length,2);
  assert.match(api.contact.id,/orelia.m4a/);
  const msg={category:'CONTACT_DIRECTION',urgency:'urgent',direction:'right',checkIn:4};
  assert.equal(api.transmit(msg,{side:'severia',speak:true}),0);
  assert.ok(api.transmit(msg,{side:'orelia',speak:true})>3);
  const bank=contactClips.orelia;
  assert.deepEqual(starts.map(s=>s.slice(1)),[bank.right,bank[4],bank.ack]);
  api.stop();assert.equal(stops.length,3);
  ctx.currentTime=2;
  assert.equal(api.transmit(msg,{side:'orelia',speak:true}),0);
  api.resetTiming();
  assert.ok(api.transmit(msg,{side:'orelia',speak:true})>3);
  assert.equal(fetches.filter(url=>url.includes('contact/')).length,2);
  await api.prepare('severia');
  assert.equal(api.contact,null);
  api.dispose();
  for(const side of Object.keys(contactClips)) {
    for(const ext of ['ogg','m4a']) assert.ok(fs.statSync(__dirname+'/../../assets/audio/contact/'+side+'.'+ext).size>1000);
    let end=0;
    for(const [offset,length] of Object.values(contactClips[side]).sort(([a],[b])=>a-b)) {
      assert.ok(length>.25 && offset>end);
      end=offset+length;
    }
  }
});
