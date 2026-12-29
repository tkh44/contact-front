const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {forcePlanner}=require('./forcePlanner.js');
const {UNIT_CATALOG, RELAY_FIRE_SECONDS, RELAY_LINK_RANGE, RALLY_COOLDOWN_SECONDS}=require('./simCore.js');
const {strikeProfile}=require('./strikeProfile.js');
const {RALLY_RELIEF, RECOVERY_BONUS}=require('./commandSupport.js');

function rows(faction) {
  const catalog=UNIT_CATALOG[faction];
  const html=forcePlanner({faction,catalog,loadout:[],spent:0,section:'infantry',summary:u=>u.role,solo:true});
  const byId=new Map([...html.matchAll(/data-unit="(\w+)"[^>]*>[\s\S]*?<small>([^<]+)<\/small>/g)].map(([,id,description])=>[id,description]));
  assert.equal(byId.size,catalog.length);
  assert.doesNotMatch(html,/undefined|NaN/);
  return {byId,html,catalog};
}

for (const faction of ['orelia','severia']) {
  test(faction+' force lines show real capacities, salvo timing, setup and engagement limits',()=>{
    const {byId,catalog}=rows(faction);
    for (const u of catalog) {
      const text=byId.get(u.id);
      assert.ok(text,u.id);
      if (u.seats) assert.ok(text.includes(u.seats+' seats'));
      if (u.atgmAmmo) assert.ok(text.includes(u.atgmRange+' m'));
      if (u.setupSeconds) assert.ok(text.includes(u.setupSeconds+' s setup'));
      if (u.maxCrewSmoke) assert.ok(text.includes(u.maxCrewSmoke+' smoke'));
      if (u.supportKind) {
        const strike=strikeProfile(faction,u.supportKind);
        if (u.supportKind==='he') {
          assert.ok(text.includes(strike.shellsCount+' blasts or 48 m strafe'));
          assert.match(text,/Shared calls/);
        } else assert.ok(text.includes(strike.shellsCount+' × '+strike.caliberMm+' mm'));
        assert.ok(text.includes(strike.delaySec+' s'));
      }
    }
  });
  test(faction+' shows distinct command recovery, rally and smoke guidance',()=>{
    const {byId,html,catalog}=rows(faction);
    const officer=catalog.find(u=>u.isOfficer);
    const command=byId.get(officer.id);
    assert.ok(command.includes(officer.commandRadius+' m'));
    assert.ok(command.includes(RECOVERY_BONUS+'% faster'));
    assert.ok(command.includes(RALLY_RELIEF+' every '+RALLY_COOLDOWN_SECONDS+' s'));
    assert.ok(html.includes(RELAY_FIRE_SECONDS+' s of suppression through one smoke screen'));
    assert.ok(html.includes('within '+RELAY_LINK_RANGE+' m of your rifles'));
  });
}
