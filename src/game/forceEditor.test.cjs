const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
require('./runSimCli.js');
const {forcePlanner, PLANNER_BUDGET}=require('./forcePlanner.js');
const {UNIT_CATALOG,buildTaskForce}=require('./simCore.js');

function markup(loadout, options={}) {
  const catalog=UNIT_CATALOG.orelia;
  const spent=loadout.reduce((sum,id)=>sum+catalog.find(u=>u.id===id).cost,0);
  return forcePlanner({faction:'orelia',catalog,loadout,spent,section:'infantry',
    summary:u=>u.shortName,solo:true,...options});
}

test('the editor has one way back to deployment and no battle or side switching shortcuts',()=>{
  const roster=buildTaskForce('orelia','balanced');
  const html=markup(roster);
  assert.match(html,/Choose force/);
  assert.equal((html.match(/id="btn-deploy-arrange"/g)||[]).length,1);
  assert.match(html,/id="btn-close-briefing">Cancel/);
  assert.match(html,/id="btn-deploy-arrange"\s*>Apply force/);
  assert.doesNotMatch(html,/btn-deploy-launch|data-set-faction|data-set-mode|Start battle/);
  assert.match(html,/data-force="balanced" aria-pressed="true"/);
  assert.match(markup(roster,{changed:true}),/will reposition your units/);
  assert.doesNotMatch(markup(roster,{solo:false}),/btn-deploy-arrange|btn-close-briefing|choice-head/);
});

test('off-map packages count their actual calls and need field units',()=>{
  const entries=['otf_mortar_smoke','otf_mortar_he'];
  const html=markup(entries);
  assert.match(html,/0 field units · 6 off-map calls/);
  assert.match(html,/Fire support<span>140 pt/);
  assert.match(html,/id="btn-deploy-arrange" disabled/);
  assert.match(markup([...entries,'otf_rifle']),/1 field unit · 6 off-map calls/);
  assert.match(markup([]),/Add at least one field unit/);
});

test('show how much must be freed before adding a unit and block overspend',()=>{
  const left=30,spent=PLANNER_BUDGET-left;
  const html=markup(['otf_rifle'],{spent});
  assert.match(html,/30 pts left/);
  assert.match(html,/90 pt<em>60 short/);
  assert.match(html,/data-req-add="otf_rifle"\s+disabled/);
  assert.match(markup(['otf_rifle'],{spent:PLANNER_BUDGET+15}),/id="btn-deploy-arrange" disabled/);
});

test('all five presets fit the simulation budget on each editable map for both sides',()=>{
  const run=`
    require('./runSimCli.js');
    const {PLANNER_BUDGET}=require('./forcePlanner.js');
    const {buildTaskForce,createGameState}=require('./simCore.js');
    const assert=require('node:assert/strict');
    for (const scheme of ['balanced','guns','infantry','armor','mobile']) {
      const oreliaLoadout=buildTaskForce('orelia',scheme),severiaLoadout=buildTaskForce('severia',scheme);
      const state=createGameState({seed:2026,oreliaLoadout,severiaLoadout});
      for (const [side,ids] of Object.entries({orelia:oreliaLoadout,severia:severiaLoadout})) {
        assert.equal(state.factions[side].budget,PLANNER_BUDGET);
        assert.deepEqual(state.factions[side].loadout,ids);
      }
    }
  `;
  for(const map of ['orchard','siversk','laurelgate']) {
    execFileSync(process.execPath,['-e',run],{cwd:__dirname,env:{...process.env,CONTACT_FRONT_MAP:map}});
  }
});
