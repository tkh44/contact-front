const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {attachRouteMap}=require('./campaignRouteMap.js');
let JSDOM;
try { ({JSDOM}=require('jsdom')); } catch(e) { if(e.code!=='MODULE_NOT_FOUND') throw e; }

for (const fuel of [0,1,2]) test('operational map previews the correct crossing with '+fuel+' fuel and delegates to HQ', {skip:!JSDOM}, t=>{
  const dom=new JSDOM('<main class="campaign-hq"><header class="hq-header"></header><button data-stage="2" aria-pressed="true"></button><button data-stage="4"></button></main>');
  t.after(()=>dom.window.close());
  const doc=dom.window.document;
  const find=s=>doc.querySelector(s);
  const c={chapter:fuel?2:1,fuel,history:[]};
  let clicked=0;
  find('[data-stage="4"]').onclick=()=>clicked++;
  attachRouteMap(doc.body,c,fuel?{chapter:2}:null);
  find('dialog').showModal=function(){this.open=true;};
  find('dialog').close=function(){this.open=false;};
  find('[data-route-map]').click();
  assert.equal(find('[data-stop="2"]').dataset.condition,fuel?'Saved':'Locked');
  assert.match(find('.op-intel').textContent,[/One delivery/,/Rail Trestle/,/Steel Span/][fuel]);
  find('[data-stop="4"]').click();
  assert.equal(clicked,0);
  assert.match(find('.op-intel').textContent,/90s/);
  find('[data-orders]').click();
  assert.equal(clicked,1);
  assert.equal(find('dialog').open,false);
});
