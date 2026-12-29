'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({JSDOM} = require('jsdom')); }
catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
require('./runSimCli.js');
const {mountCampaignHQ} = require('./campaignHQ.js');
const {campaignKey,newCampaign,readCampaign,writeCampaign,finishCampaign} = require('./campaign.js');
const {buildings} = require('./laurelGateData.js');

function fixture(t) {
  const dom = new JSDOM('<main></main>',{url:'https://example.org/'});
  t.after(()=>dom.window.close());
  const proto = dom.window.HTMLDialogElement.prototype;
  proto.showModal ??= function(){ this.open = true; };
  proto.close ??= function(){ this.open = false; };
  const storage = dom.window.localStorage;
  const root = dom.window.document.querySelector('main');
  const get = q=>root.querySelector(q);
  const launches = [];
  const open = checkpoint=>mountCampaignHQ(root,{
    checkpoint,onClose(){},onLaunch:(c,i,resume)=>launches.push([i,resume])
  });
  return {storage,get,open,launches,click:q=>get(q).click()};
}

function cleared(n,fuel=2) {
  let c = newCampaign();
  for (let i=0; i<n; i++) {
    c=finishCampaign(c,{done:true,winner:'orelia',campaign:{chapter:i},convoy:{delivered:fuel},
      units:c.roster.map(u=>({...u,campaignName:u.name,alive:true,aliveCount:u.soldiers,faction:'orelia',ammo:0})),
      buildings:buildings.map(b=>({id:b.id,hp:b.maxHp}))});
  }
  return c;
}

const options = {skip:!JSDOM && 'Optional browser fixtures require jsdom'};
test('HQ previews cannot launch locked missions or overwrite unreadable saves', options,t=>{
  const {storage,open,click,get,launches} = fixture(t);
  const unmount = open();
  click('[data-stage="2"]');
  assert.equal(get('[data-launch]'),null);
  assert.equal(readCampaign(storage),null);
  click('[data-current]');
  click('[data-launch]');
  assert.deepEqual(launches,[[0,false]]);
  assert.equal(readCampaign(storage).chapter,0);
  unmount();
  storage.setItem(campaignKey,'corrupt');
  open();
  assert.ok(get('.hq-error'));
  assert.equal(storage.getItem(campaignKey),'corrupt');
});

test('HQ locks purchases around a live checkpoint and confirms before replacing it',options,t=>{
  const {storage,open,click,get,launches} = fixture(t);
  const c = cleared(2,1);
  writeCampaign(storage,c);
  open({chapter:2,tick:300,revision:c.revision});
  assert.match(get('.hq-brief').textContent,/Trestle/);
  assert.equal(get('[data-supply]'),null);
  click('[data-launch]');
  click('[data-restart]');
  click('[data-cancel]');
  assert.deepEqual(launches,[[2,true]]);
  click('[data-stage="0"]');
  click('[data-launch]');
  assert.ok(get('dialog[open]'));
  click('[data-confirm]');
  assert.deepEqual(launches,[[2,true],[0,false]]);
  assert.deepEqual(readCampaign(storage),c);
});

test('HQ confirms requisition, displays the accepted survivor roll and preserves original starts',options,t=>{
  const {storage,open,click,get} = fixture(t);
  const c=cleared(1);
  writeCampaign(storage,c);
  const unmount=open({chapter:0,tick:50,revision:'old'});
  click('[data-supply]');
  click('[data-buy="0"]');
  assert.equal(readCampaign(storage).points,c.points);
  click('[data-confirm]');
  assert.equal(readCampaign(storage).points,c.points-1);
  unmount();
  const final = cleared(5);
  writeCampaign(storage,final,readCampaign(storage).revision);
  open();
  assert.match(get('.hq-copy').textContent,/column is home/);
  assert.equal(get('.hq-manifest').children.length,final.roster.length);
  click('[data-stage="0"]');
  assert.equal(get('.hq-manifest').children.length,final.history[0].start.roster.length);
  assert.equal(get('[data-launch]').textContent,'Retry mission');
});

test('HQ previews replacement distribution, preserves cancellations and warns of armor damage', options,t=>{
  const {storage,open,click,get} = fixture(t);
  const c=cleared(1);
  Object.assign(c.roster[0],{soldiers:1,hp:100});
  Object.assign(c.roster[1],{soldiers:5,hp:500});
  Object.assign(c.roster[4],{damagedComponent:'tracks',eraBlocks:0});
  writeCampaign(storage,c);
  open();
  assert.match(get('.hq-manifest').textContent,/Speed −36%/);
  assert.match(get('.hq-manifest').textContent,/0\/4 reactive armor/);
  click('[data-supply]');
  click('[data-buy="0"]');
  const choose = () => {
    get('[data-priority]').value='Lark';
    get('[data-priority]').onchange();
    assert.match(get('[data-receipt]').textContent,/Lark  5 → 9\/12/);
  };
  choose();
  click('[data-cancel]');
  assert.deepEqual(readCampaign(storage),c);
  click('[data-buy="0"]');
  choose();
  click('[data-confirm]');
  assert.equal(readCampaign(storage).roster[1].soldiers,9);
  assert.equal(readCampaign(storage).points,c.points-2);
});
