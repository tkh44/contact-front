'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {newCampaign, campaignOptions, finishCampaign, offers, writeCampaign, readCampaign} = require('./campaign.js');
const {optionalOrder, optionalStatus, optionalResult} = require('./campaignGoals.js');
const {buildings} = require('./laurelGateData.js');

function win(c, chapter = c.chapter) {
  const {campaign} = campaignOptions(c,chapter);
  return {campaign, done:true, winner:'orelia', convoy:{delivered:2,lost:0},
    vls:[{id:chapter===2?'vl7':'vl2',owner:'orelia',guarded:true,contested:false}],
    buildings:buildings.map(b=>({id:b.id,hp:b.maxHp/2,maxHp:b.maxHp})),
    units:campaign.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,
      aliveCount:u.soldiers,ammo:1,rockets:0,atgmAmmo:0}))};
}

test('guarding a cache is optional and only supplies the proposed winning timeline',()=>{
  const c=newCampaign(), state=win(c);
  const reward=finishCampaign(c,state);
  assert.equal(reward.history[0].optional,true);
  assert.equal(offers(reward).some(o=>o.id==='supply'),false);
  assert.ok(reward.roster.every(u=>u.ammo===u.maxAmmo && u.rockets===u.maxRockets && u.atgmAmmo===u.maxAtgmAmmo));
  for (const change of [{contested:true},{owner:'severia'},{guarded:false}]) {
    const retry=win(reward,0);
    Object.assign(retry.vls[0],change);
    const next=finishCampaign(reward,retry);
    assert.equal(next.history[0].optional,false);
    assert.equal(next.chapter,1);
    assert.equal(next.points,reward.points);
    assert.ok(offers(next).some(o=>o.id==='supply'));
    assert.equal(reward.history[0].optional,true);
  }
  state.winner='severia';
  assert.equal(finishCampaign(c,state),c);
});

test('all five orders, delivery losses, lodge threshold, finale citation and legacy reports',()=>{
  let c=newCampaign();
  for (let i=0;i<5;i++) {
    const s=win(c);
    assert.ok(optionalOrder(i));
    assert.ok(optionalStatus(s).met);
    const trial=structuredClone(s);
    if(i===1) trial.convoy.lost=1;
    else if(i===3) trial.buildings.find(b=>b.id==='visitor_lodge_hq').hp-=.01;
    else trial.vls[0].guarded=false;
    assert.equal(optionalStatus(trial).met,false);
    c=finishCampaign(c,s);
    assert.match(optionalResult(c.history[i]),i===4?/citation/:/replenished/);
  }
  assert.equal(c.roster[0].ammo,1);
  const storage={getItem(){return this.data},setItem(_,v){this.data=v}};
  writeCampaign(storage,c);
  assert.deepEqual(readCampaign(storage),c);
  delete c.history[0].optional;
  writeCampaign(storage,c);
  assert.equal(optionalResult(readCampaign(storage).history[0]),'');
  c.history[0].optional='false';
  assert.throws(()=>writeCampaign(storage,c),/invalid/);
});
