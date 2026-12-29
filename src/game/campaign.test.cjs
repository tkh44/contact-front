'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {buildings} = require('./laurelGateData.js');
const {getUnitDefinition} = require('./simCore.js');
const {
  campaignKey, newCampaign, readCampaign, writeCampaign, offers, requisition,
  missionDefs, campaignOptions, finishCampaign, validCampaignSetup, missionBrief
} = require('./campaign.js');

function memory() {
  const data = new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
}

// Domain fixtures represent the settlement boundary. The simulation decides
// the winner and checks actual presence, delivery and holding durations.
function battle(c, chapter=c.chapter, delivered=2) {
  const {campaign} = campaignOptions(c,chapter);
  return {campaign,done:true,winner:'orelia',convoy:{delivered},
    buildings:buildings.map(b=>({id:b.id,hp:b.maxHp})),
    units:campaign.roster.map(u=>({...u,faction:'orelia',alive:true,
      campaignName:u.name,aliveCount:u.soldiers}))};
}
const win = c=>finishCampaign(c,battle(c));

test('one operation follows five stages on four existing maps',()=>{
  let c=newCampaign();
  const storage=memory();
  assert.equal(readCampaign(storage),null);
  const count=[6,9,12,14,14];
  for (let i=0;i<5;i++) {
    assert.equal(c.chapter,i);
    assert.equal(c.roster.length,count[i]);
    const opts=campaignOptions(c);
    assert.equal(opts.mapId,['orchard','axle','siversk','laurelgate','laurelgate'][i]);
    assert.equal(opts.movementVersion,2);
    assert.equal(opts.autoStartBattle,false);
    assert.equal(validCampaignSetup({...opts,autoStartBattle:true}),i===1 || i===4);
    assert.ok(validCampaignSetup(opts));
    assert.equal(opts.oreliaLoadout.filter(id=>id==='otf_mortar_he').length,i===0?1:2);
    assert.equal(opts.oreliaLoadout.filter(id=>id==='otf_mortar_smoke').length,i===0?1:2);
    assert.ok(opts.oreliaLoadout.reduce((a,id)=>a+getUnitDefinition(id).cost,0)<=opts.budget);
    assert.equal(new Set(c.roster.map(u=>u.name)).size,c.roster.length);
    c=win(c);
    if (i<2) c=requisition(c,'ifv');
    assert.ok(c.points<=8);
    writeCampaign(storage,c);
    assert.deepEqual(readCampaign(storage),c);
  }
  assert.equal(getUnitDefinition('otf_ifv').seats,8);
  assert.equal(c.chapter,missionDefs.length);
  assert.deepEqual(offers(c),[]);
  assert.throws(()=>campaignOptions(c),/unavailable/);
  assert.equal(c.roster[0].veteran,5);
  assert.equal(c.history[0].start.roster[0].veteran,0);
  assert.equal(c.points,8);
});

test('casualties, supply consumption and hull damage carry over independently',()=>{
  const c=newCampaign(), s=battle(c);
  const rifle=s.units.find(u=>u.typeId==='otf_rifle');
  Object.assign(rifle,{aliveCount:6,ammo:5,rockets:0});
  const tank=s.units.find(u=>u.typeId==='otf_tank');
  Object.assign(tank,{hp:56.8,ammo:24});
  const d=finishCampaign(c,s);
  assert.equal(d.history[0].losses,6);
  assert.equal(d.roster[1].soldiers,6);
  assert.equal(d.roster[1].ammo,120);
  assert.equal(d.roster[1].rockets,0);
  assert.equal(d.roster[4].hp,56.8);
  assert.equal(d.roster[4].ammo,24);
  const e=requisition(requisition(requisition(d,'people'),'repair'),'supply');
  assert.equal(e.roster[1].soldiers,10);
  assert.equal(e.roster[1].hp,1000);
  assert.equal(e.roster[1].ammo,300);
  assert.equal(e.roster[1].rockets,2);
  assert.equal(e.roster[4].hp,tank.maxHp);
  assert.equal(e.points,0);
  assert.throws(()=>requisition(e,'rifle'),/unavailable/);
  assert.throws(()=>requisition(e,'supply'),/unavailable/);
  assert.equal(d.roster[1].soldiers,6);
  assert.equal(c.roster[1].soldiers,12);
  assert.equal(d.history[0].start.roster[1].soldiers,12);
});

test('a costly win receives a viable relief detail without reviving dead units',()=>{
  let c=newCampaign();
  for(let chapter=0;chapter<4;chapter++) {
    const s=battle(c);
    for(const u of s.units.slice(1)) u.alive=false;
    c=finishCampaign(c,s);
    const result=c.history.at(-1);
    assert.equal(result.vehiclesLost,s.units.filter(u=>u.isVehicle).length);
    assert.equal(result.losses,s.units.slice(1).filter(u=>!u.isVehicle).reduce((n,u)=>n+u.soldiers,0));
    assert.ok(c.roster.length>=6);
    assert.equal(c.roster[0].veteran,chapter+1);
    assert.ok(c.roster.slice(1).every(u=>!u.veteran && !s.units.some(dead=>dead.campaignName===u.name)));
    assert.ok(c.roster.filter(u=>!u.isVehicle && u.soldiers>=3).length>=3);
    assert.ok(validCampaignSetup(campaignOptions(c)));
  }
});

test('retry branches from its exact saved force, discards later chapters only on accept and never stacks rewards',()=>{
  const storage=memory();
  const axle=requisition(win(newCampaign()),'rifle');
  const rich=win(axle);
  const original=win(win(rich));
  writeCampaign(storage,original);
  const retry=campaignOptions(original,1);
  assert.deepEqual(retry,campaignOptions(axle));
  retry.campaign.roster[0].ammo=0;
  assert.deepEqual(campaignOptions(original,1),campaignOptions(axle));
  const failed=battle(original,1,0);
  failed.winner='severia';
  assert.equal(finishCampaign(original,failed),original);
  const replacement=finishCampaign(original,battle(original,1,1));
  assert.equal(replacement.chapter,2);
  assert.equal(replacement.fuel,1);
  assert.equal(replacement.history.length,2);
  assert.ok(rich.roster.some(u=>u.typeId==='otf_btr'));
  assert.ok(!replacement.roster.some(u=>u.typeId==='otf_btr'));
  assert.notEqual(missionBrief(2,rich.fuel),missionBrief(2,replacement.fuel));
  assert.equal(replacement.points,axle.points+5);
  assert.deepEqual(finishCampaign(replacement,battle(replacement,1,1)),replacement);
  assert.deepEqual(readCampaign(storage),original);
  writeCampaign(storage,replacement);
  assert.deepEqual(readCampaign(storage),replacement);
  assert.throws(()=>campaignOptions(replacement,3),/unavailable/);
  assert.throws(()=>finishCampaign(replacement,battle(replacement,1,0)),/receipt/);
});

test('simultaneous depot unloads keep the receipt while capping the two-load reward',()=>{
  const axle=win(newCampaign());
  const rich=win(axle);
  const all=finishCampaign(axle,battle(axle,1,3));
  assert.equal(all.history[1].delivered,3);
  assert.equal(all.points,rich.points);
  assert.deepEqual(campaignOptions(all),campaignOptions(rich));
  const storage=memory();
  writeCampaign(storage,all);
  assert.deepEqual(readCampaign(storage),all);
});

test('the pass keeps rubble and partial damage only on the return mission',()=>{
  const assault=win(win(win(newCampaign())));
  const s=battle(assault);
  s.buildings[3].hp=0;
  s.buildings[8].hp=71.2;
  const defense=finishCampaign(assault,s);
  s.buildings[3].hp=100;
  const options=campaignOptions(defense);
  assert.equal(options.campaign.buildings[3].hp,0);
  assert.equal(options.campaign.buildings[8].hp,71.2);
  assert.deepEqual(campaignOptions(defense,3).campaign.buildings,[]);
  assert.ok(validCampaignSetup(options));
  options.campaign.buildings[1]=options.campaign.buildings[0];
  assert.ok(!validCampaignSetup(options));
});

test('reject malformed setup, corrupted or unsupported saves, stale tabs and failed persistence',()=>{
  const c=newCampaign();
  const storage=memory();
  const opts=campaignOptions(c);
  for(const bad of [{mapId:'siversk'},{budget:0},{movementVersion:1},{oreliaLoadout:['otf_tank']},
    {playerFaction:'severia'},{severiaLoadout:['otf_tank']}]) {
    assert.equal(validCampaignSetup({...opts,...bad}),false);
  }
  for (const change of [{typeId:'sga_tank'},{typeId:'otf_mortar_smoke'},{ammo:1e9},{soldiers:3.5},
    {hp:NaN},{atgmAmmo:-1},{role:'<b>'},{name:'<svg>'},{veteran:9}]) {
    const bad=structuredClone(opts);
    Object.assign(bad.campaign.roster[0],change);
    assert.equal(validCampaignSetup(bad),false);
  }
  for(const raw of ['{','null','{"version":9}','{"version":1,"revision":"x"}']) {
    storage.setItem(campaignKey,raw);
    assert.throws(()=>readCampaign(storage),/incompatible/);
    assert.throws(()=>writeCampaign(storage,c),/incompatible/);
    assert.equal(storage.getItem(campaignKey),raw);
  }
  const good=memory();
  writeCampaign(good,c);
  const stale=readCampaign(good);
  const next=win(c);
  writeCampaign(good,next);
  assert.throws(()=>writeCampaign(good,stale),/changed/);
  assert.deepEqual(readCampaign(good),next);
  const reset=newCampaign();
  assert.throws(()=>writeCampaign(good,reset),/changed/);
  writeCampaign(good,reset,next.revision);
  const rev=reset.revision;
  good.setItem=()=>{ throw new Error('quota'); };
  assert.throws(()=>writeCampaign(good,reset),/quota/);
  assert.equal(reset.revision,rev);
  assert.deepEqual(readCampaign(good),reset);
});

test('a depleted rear guard can buy one relief IFV on the last grant',()=>{
  const c=win(win(win(newCampaign())));
  c.points=0;
  const depleted=battle(c);
  for (const unit of depleted.units) if (unit.isVehicle) unit.alive=false;
  const relief=finishCampaign(c,depleted);
  assert.equal(relief.points,4);
  assert.equal(offers(relief).find(o=>o.id==='ifv').cost,4);
  const funded=requisition(relief,'ifv');
  assert.equal(funded.points,0);
  assert.equal(funded.roster.at(-1).typeId,'otf_ifv');
  assert.equal(offers(funded).find(o=>o.id==='ifv')?.cost,5);
});
