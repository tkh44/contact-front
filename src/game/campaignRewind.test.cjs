const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {newCampaign,finishCampaign,writeCampaign,readCampaign,campaignOptions,changeOrders}=require('./campaign.js');
const {rewindCampaign,swapCampaign}=require('./campaignRewind.js');
const {mountCampaignHQ}=require('./campaignHQ.js');
const {buildings}=require('./laurelGateData.js');
let JSDOM;
try { ({JSDOM}=require('jsdom')); } catch(e) { if(e.code!=='MODULE_NOT_FOUND') throw e; }

function advance(run,n) {
  for(let i=0;i<n;i++) run=finishCampaign(run,{
    done:true,winner:'orelia',campaign:{chapter:run.chapter},convoy:{delivered:2},
    buildings:buildings.map(b=>({id:b.id,hp:b.maxHp})),
    units:run.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,aliveCount:u.soldiers}))
  });
  return run;
}

test('rewinding preserves the original, never nests saves or alters replay options, and guards stale switches',()=>{
  let data;
  const db={getItem:()=>data,setItem:(k,v)=>{ data=v; }};
  const original=writeCampaign(db,advance(newCampaign(),5));
  assert.throws(()=>rewindCampaign(original,5),/unavailable/);
  const earlier=rewindCampaign(original,2);
  assert.deepEqual(campaignOptions(earlier),campaignOptions(original,2));
  const other=writeCampaign(db,advance(changeOrders(earlier),1));
  assert.equal(other.fuel,1);
  assert.deepEqual(readCampaign(db).alternate,original);
  const back=writeCampaign(db,swapCampaign(other));
  assert.equal(back.chapter,5);
  assert.equal(back.fuel,2);
  assert.deepEqual(back.history,original.history);
  assert.equal(back.alternate.alternate,undefined);
  assert.throws(()=>writeCampaign(db,swapCampaign(other)),/changed/);
  const next=writeCampaign(db,rewindCampaign(back,0));
  assert.equal(next.alternate.alternate,undefined);
  next.alternate.alternate=original;
  assert.throws(()=>writeCampaign(db,next),/invalid/);
});

test('HQ confirms rewind and keeps the route map in sync after changing and restoring orders',{skip:!JSDOM},t=>{
  const dom=new JSDOM('<main></main>',{url:'https://example.org/'});
  t.after(()=>dom.window.close());
  const proto=dom.window.HTMLDialogElement.prototype;
  proto.showModal ??= function(){ this.open=true; };
  proto.close ??= function(){ this.open=false; };
  const db=dom.window.localStorage;
  const root=dom.window.document.querySelector('main');
  const get=q=>root.querySelector(q);
  const click=q=>get(q).click();
  const original=writeCampaign(db,advance(newCampaign(),5));
  const unmount=mountCampaignHQ(root,{});
  click('[data-stage="2"]');
  click('[data-rewind]');
  click('[data-cancel]');
  assert.deepEqual(readCampaign(db),original);
  click('[data-rewind]');
  click('[data-confirm]');
  click('[data-order="1"]');
  click('[data-route-map]');
  assert.match(get('.op-intel').textContent,/Rail Trestle/);
  click('[data-dismiss]');
  click('[data-swap]');
  click('[data-confirm]');
  assert.match(get('.hq-copy').textContent,/column is home/);
  assert.equal(readCampaign(db).alternate.fuel,1);
  unmount();
  mountCampaignHQ(root,{checkpoint:{revision:readCampaign(db).revision,chapter:2,tick:300}});
  for (const selector of ['[data-rewind]','[data-swap]','[data-order]']) assert.equal(get(selector),null);
});
