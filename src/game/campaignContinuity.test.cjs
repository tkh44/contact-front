'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
process.env.CONTACT_FRONT_MAP='axle';
require('./runSimCli.js');
const {createGameState, computeStateHash} = require('./simCore.js');
const {newCampaign,finishCampaign,offers,requisition,validCampaignSetup,campaignOptions,readCampaign,writeCampaign}=require('./campaign.js');

function win(c,changes={}) {
  return finishCampaign(c,{campaign:c,done:true,winner:'orelia',convoy:{delivered:2},
    units:c.roster.map(u=>({...u,alive:true,aliveCount:u.soldiers,campaignName:u.name,faction:'orelia',...changes[u.typeId]}))});
}
const bison = c=>c.roster.find(u=>u.name==='Bison');
const field = c=>createGameState(campaignOptions(c,1));
const tank = c=>field(c).units.find(u=>u.campaignName==='Bison');

test('Orchard damage and partial service survive storage, Axle launch and exact retry',()=>{
  const storage = {getItem(){return this.raw},setItem(k,v){this.raw=v}};
  const damage = {eraBlocks:0,damagedComponent:'optics',componentService:2,hp:128.5};
  writeCampaign(storage,win(newCampaign(),{otf_tank:damage}));
  const c=readCampaign(storage);
  const u=tank(c);
  for (const [k,v] of Object.entries(damage)) assert.equal(u[k],v);
  const next=win(c,{otf_tank:{damagedComponent:null,componentService:0}});
  assert.equal(bison(next).damagedComponent,undefined);
  assert.equal(computeStateHash(field(c)),computeStateHash(field(next)));
  assert.equal(bison(c).eraBlocks,0);
  const repaired=tank(requisition(c,'repair'));
  assert.equal(repaired.hp,repaired.maxHp);
  assert.equal(repaired.eraBlocks,4);
  assert.ok(!repaired.damagedComponent);
});

test('disabled survivors can move, crew recovers, reactive armor alone warrants workshop',()=>{
  const carry=damage=>win(newCampaign(),{otf_tank:damage});
  const unit=tank(carry({immobilized:true}));
  assert.equal(unit.immobilized,false);
  assert.equal(unit.damagedComponent,'tracks');
  assert.ok(!bison(carry({damagedComponent:'crew'})).damagedComponent);
  const spent=carry({eraBlocks:2});
  assert.ok(offers(spent).some(item=>item.id==='repair'));
  assert.equal(tank(requisition(spent,'repair')).eraBlocks,4);
  const clean=carry({});
  assert.equal(Object.hasOwn(bison(clean),'eraBlocks'),false);
  for (const record of [{eraBlocks:5},{componentService:1},{damagedComponent:'unknown'},
      {damagedComponent:'tracks',componentService:3}]) {
    const opts=campaignOptions(clean);
    Object.assign(bison(opts.campaign),record);
    assert.equal(validCampaignSetup(opts),false);
  }
});

test('replacement priority spills into other teams, a lost engineer can be replaced with a new team',()=>{
  const c=win(newCampaign(),{otf_command:{aliveCount:1},otf_rifle:{aliveCount:5}});
  const priority=requisition(c,'people','Kestrel');
  assert.deepEqual(priority.roster.slice(0,2).map(u=>u.soldiers),[4,6]);
  assert.throws(()=>requisition(c,'people','Bison'),/unavailable/);
  const next=win(priority,{otf_engineer:{alive:false}});
  const reserve=requisition(next,'engineer');
  assert.equal(reserve.roster.at(-1).typeId,'otf_engineer');
  assert.equal(reserve.roster.at(-1).veteran,0);
  assert.equal(reserve.points,next.points-3);
  assert.throws(()=>requisition(reserve,'engineer'),/unavailable/);
});
