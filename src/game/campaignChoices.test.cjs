const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {newCampaign,finishCampaign,writeCampaign,campaignOptions,validCampaignSetup,changeOrders,
  operationalChoice,requisition}=require('./campaign.js');
const {campaignSites}=require('./campaignBattle.js');

function win(c,delivered=2) {
  return finishCampaign(c,{done:true,winner:'orelia',campaign:{chapter:c.chapter},convoy:{delivered},
    units:c.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,aliveCount:u.soldiers}))});
}

test('three free orders exchange only the arriving team, preserve purchases and never duplicate a reserve',()=>{
  let run=newCampaign();
  assert.equal(operationalChoice(run),null);
  for (const role of ['otf_rifle','otf_scout','otf_breach']) {
    run=win(run);
    const choice=operationalChoice(run);
    const other=changeOrders(run);
    assert.equal(other.roster[choice.slot].typeId,role);
    assert.equal(other.roster[choice.slot].name,run.roster[choice.slot].name);
    assert.equal(other.points,run.points);
    assert.ok(validCampaignSetup(campaignOptions(other)));
    assert.deepEqual(changeOrders(other),run);
    if (run.chapter===1) {
      const extra=requisition(other,'rifle');
      assert.deepEqual(changeOrders(extra),requisition(run,'rifle'));
    }
    run=other;
  }
});

test('only successful convoys may divert fuel, changing map objectives without rewriting receipts',()=>{
  const convoy=win(newCampaign());
  assert.throws(()=>changeOrders(win(convoy,1)),/unavailable/);
  const rich=win(convoy,3);
  const diverted=changeOrders(rich);
  assert.equal(diverted.history[1].delivered,3);
  assert.equal(diverted.fuel,1);
  assert.deepEqual(campaignSites(2,diverted.fuel),campaignSites(2,1));
  assert.notDeepEqual(campaignSites(2,diverted.fuel),campaignSites(2,rich.fuel));
  const later=win(diverted);
  assert.deepEqual(campaignOptions(later,2),campaignOptions(diverted));
  const db={getItem:()=>null,setItem(){}};
  writeCampaign(db,later);
  delete later.history[1].alternative;
  assert.throws(()=>writeCampaign(db,later,null),/invalid/);
});
