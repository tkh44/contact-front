'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='orchard';
require('./runSimCli.js');
const {campaignOptions,finishCampaign,newCampaign,requisition,writeCampaign,readCampaign,campaignKey}=require('./campaign.js');
const {openMission}=require('./campaignSession.js');
const {buildings}=require('./laurelGateData.js');
const {createGameState,createReplayRecorder,stepGameState}=require('./simCore.js');
const {makeCheckpoint}=require('./soloSave.js');
const {serviceRecord,serviceDebrief,specialty}=require('./serviceRecord.js');

function win(c,chapter=c.chapter) {
  const {campaign}=campaignOptions(c,chapter);
  return {done:true,winner:'orelia',campaign,convoy:{delivered:2},
    buildings:buildings.map(b=>({id:b.id,hp:b.maxHp})),
    units:campaign.roster.map(u=>({...u,faction:'orelia',campaignName:u.name,
      soldiers:Array.from({length:u.soldiers},(_,index)=>({index,alive:true})),
      alive:true,aliveCount:u.soldiers}))};
}
function storage() {
  const data=new Map();
  return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}

test('a specific soldier can fall, survivors keep their identity and replacements start fresh',()=>{
  const c=newCampaign(), s=win(c);
  const first=serviceRecord(c).rolls[0];
  const before=first[1];
  assert.equal(new Set(first.flat().map(p=>p.name)).size,first.flat().length);
  s.units[1].soldiers[2].alive=false;
  s.units[1].aliveCount--;
  s.units[4].alive=false;
  const next=finishCampaign(c,s);
  const after=requisition(next,'people');
  const {rolls,reports}=serviceRecord(after);
  assert.deepEqual(rolls[1][1].slice(0,-1).map(p=>p.id),before.filter((_,i)=>i!==2).map(p=>p.id));
  const fresh=rolls[1][1].at(-1);
  assert.equal(fresh.tours,0);
  assert.ok(!before.some(p=>p.name===fresh.name));
  assert.equal(reports[0].lost[0].id,before[2].id);
  assert.deepEqual(reports[0].missing.map(p=>p.name),first[4].map(p=>p.name));
  assert.equal(next.history[0].losses,1);
  assert.equal(next.history[0].vehiclesLost,1);
  assert.match(serviceDebrief(next),/Crew unaccounted for · 3/);
});

test('officers, survivors and vehicle crews earn their own service records across all five missions',()=>{
  let c=newCampaign();
  const db=storage();
  for(let i=0;i<5;i++) {
    c=finishCampaign(c,win(c));
    writeCampaign(db,c);
    c=readCampaign(db);
  }
  const {rolls,reports}=serviceRecord(c);
  assert.equal(rolls[0][0][0].name,rolls[5][0][0].name);
  assert.equal(rolls[5][0][0].rank,'Capt');
  assert.equal(rolls[5][4][2].name,rolls[0][4][2].name);
  assert.equal(specialty(rolls[5][4][2]),'Veteran driver');
  assert.equal(rolls[5][4][2].tours,5);
  assert.equal(rolls[5][6][0].tours,4);
  assert.equal(reports[1].promoted.length,rolls[0].flat().length);
  const s=win(c,1);
  s.units[0].alive=false;
  const retry=finishCampaign(c,s);
  assert.equal(serviceRecord(retry).reports.length,2);
  assert.equal(serviceRecord(retry).reports[1].lost.length,4);
  assert.deepEqual(serviceRecord(readCampaign(db)).rolls,rolls);
  assert.deepEqual(campaignOptions(c,1),campaignOptions(retry,1));
});

test('legacy totals keep their original launch snapshots and do not invent names for casualties',()=>{
  const c=newCampaign(),s=win(c);
  s.units[0].alive=false;
  const old=finishCampaign(c,s);
  delete old.history[0].lostSlots;
  const db=storage(),before=campaignOptions(old);
  writeCampaign(db,old);
  const saved=readCampaign(db);
  assert.deepEqual(campaignOptions(saved),before);
  assert.equal(serviceRecord(saved).reports[0].lost.length,0);
  assert.equal(saved.history[0].losses,4);
  const next=finishCampaign(saved,win(saved));
  assert.equal(serviceRecord(next).rolls[2][0][0].tours,1);
  for (const patch of [{lostSlots:[99]}, {lossTimes:'bad'}, {lostSlots:next.history[1].lostSlots.map(()=>1)}]) {
    const bad=structuredClone(next);
    Object.assign(bad.history[1],patch);
    db.setItem(campaignKey,JSON.stringify(bad));
    assert.throws(()=>readCampaign(db),/incompatible/);
  }
});

test('the casualty timeline survives a checkpoint without touching replay options',()=>{
  const db=storage(),c=newCampaign();
  writeCampaign(db,c);
  const launch=resume=>openMission(db,{chapter:0,revision:c.revision,map:'orchard',resume});
  const a=launch(false);
  a.activate();
  const state=createGameState(a.options),rec=createReplayRecorder(a.options);
  const commands=[{cmd:'START_BATTLE',faction:'orelia'}];
  rec.record(1,commands);
  stepGameState(state,commands);
  const team=state.units.find(u=>u.campaignName==='Lark');
  const hit=i=>({type:'CASUALTY',faction:'orelia',unitId:team.id,soldierId:team.soldiers[i].id});
  a.observeLosses({units:state.units,tick:1,events:[hit(4)]});
  const save=makeCheckpoint(state,rec,{commands:[],starts:[]},[],[],[]);
  a.save(save);
  const b=launch(true);
  assert.deepEqual(b.checkpoint.history,save.history);
  b.activate();
  b.observeLosses({units:state.units,tick:2160,events:[hit(2)]});
  const result=win(c);
  for(const i of [2,4])result.units[1].soldiers[i].alive=false;
  result.units[1].aliveCount-=2;
  b.settle(result);
  const details=serviceRecord(readCampaign(db));
  assert.deepEqual(details.reports[0].lost.map(p=>p.tick),[1,2160]);
  assert.match(serviceDebrief(b.result),/M1 1:12/);
});
