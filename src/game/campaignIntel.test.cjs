'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
require('./runSimCli.js');
const {campaignOptions,validCampaignSetup,newCampaign,finishCampaign,writeCampaign,
  readCampaign,offers,requisition}=require('./campaign.js');
const {rewindCampaign}=require('./campaignRewind.js');
const {createGameState,stepGameState,createReplayRecorder,computeStateHash,stepReplayPlayback}=require('./simCore.js');
const {makeCheckpoint,restoreSave,validateCheckpoint}=require('./soloSave.js');
const {validRecording}=require('./replaySession.js');
const {mountCampaignHQ}=require('./campaignHQ.js');
let JSDOM;
try { ({JSDOM}=require('jsdom')); }
catch(e) { if (e.code!=='MODULE_NOT_FOUND') throw e; }

function win(c,enemies=[],losses=0) {
  const units=c.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',
    alive:true,aliveCount:u.soldiers-(u.name==='Lark'?losses:0)}));
  return finishCampaign(c,{done:true,winner:'orelia',campaign:{chapter:c.chapter},
    convoy:{delivered:2},units:[...units,...enemies]});
}
const known={typeId:'sga_rifle',faction:'severia',alive:true,aliveCount:5,
  maxCount:12,order:'FALLBACK',lastKnownPos:{orelia:{x:123,z:230,tick:42}}};
const contact={typeId:'sga_rifle',call:'Wolf',vacancies:3};
function advance(chapter) {
  let c=newCampaign();
  while(c.chapter<chapter) c=win(c,[{...known,campaignName:c.contact?.call}],c.chapter===2 ? 6 : 0);
  return c;
}

if (process.argv[2]==='--field') {
  const c=advance(Number(process.argv[3]));
  const opts=campaignOptions(c);
  assert.deepEqual(opts.campaign.contact,contact);
  const s=createGameState(opts);
  const enemy=s.units.find(u=>u.campaignName==='Wolf');
  assert.equal(enemy.typeId,'sga_rifle');
  assert.equal(enemy.spottedByOrelia,false);
  assert.equal(enemy.aliveCount,9);
  assert.equal(enemy.soldiers.filter(p=>p.alive).length,9);
  assert.equal(s.factions.severia.stats.soldiersLost,0);
  assert.equal(s.factions.severia.stats.soldiersInitial,
    s.units.filter(u=>u.faction==='severia' && !u.isVehicle).reduce((sum,u)=>sum+u.aliveCount,0));
  const recorder=createReplayRecorder(opts);
  const orders=[{cmd:'START_BATTLE',faction:'orelia'}];
  recorder.record(1,orders);
  stepGameState(s,orders);
  for(let i=0;i<35;i++) stepGameState(s);
  const checkpoint=JSON.parse(JSON.stringify(makeCheckpoint(s,recorder,{commands:[],starts:[]},[],[],[])));
  assert.ok(validateCheckpoint(checkpoint));
  assert.equal(computeStateHash(restoreSave(checkpoint)),computeStateHash(s));
  const replay=JSON.parse(JSON.stringify(recorder.finalize(s)));
  assert.ok(validRecording(replay));
  assert.equal(computeStateHash(stepReplayPlayback(replay,s.tick)),replay.finalHash);
  replay.initialOpts.campaign.contact.vacancies=8;
  assert.ok(!validRecording(replay));
} else {
  for(const [i,map] of ['axle','siversk','laurelgate'].entries()) {
    test('known enemy on '+map+' returns under fog with matching replay and checkpoint',()=>{
      execFileSync(process.execPath,[__filename,'--field',String(i+1)],
        {env:{...process.env,CONTACT_FRONT_MAP:map}});
    });
  }
  test('intel survives retries without disclosing unseen, killed or unsupported contacts',()=>{
    const c=advance(3);
    assert.deepEqual(rewindCampaign(c,1).contact,contact);
    assert.equal(rewindCampaign(c,0).contact,undefined);
    const retry=win(newCampaign(),[{...known,lastKnownPos:null},{...known,alive:false},
      {...known,typeId:'sga_mortar_light'}]);
    assert.equal(retry.contact,undefined);
    assert.ok(validCampaignSetup(campaignOptions(retry)));
    assert.equal(validCampaignSetup({...campaignOptions(c),severiaLoadout:['sga_scout']}),false);
    const opts=campaignOptions(c,1);
    for (const bad of [null,{...contact,call:'Viper'},{...contact,typeId:'sga_tank'},
      {...contact,vacancies:-1},{...contact,vacancies:4},{...contact,vacancies:1.2}]) {
      opts.campaign.contact=bad;
      assert.equal(validCampaignSetup(opts),false);
    }
  });
  test('prioritizing a three-tour squad leader brings one extra replacement',()=>{
    const c=advance(3);
    assert.deepEqual(offers(c).find(o=>o.id==='people').veterans,['Lark']);
    assert.equal(requisition(c,'people').roster[1].soldiers,11);
    assert.equal(requisition(c,'people','Lark').roster[1].soldiers,12);
    assert.equal(c.roster[1].soldiers,6);
    // The same six losses include the leader this time.
    c.history[2].lostSlots[1]=63;
    assert.deepEqual(offers(c).find(o=>o.id==='people').veterans,[]);
    assert.equal(requisition(c,'people','Lark').roster[1].soldiers,11);
  });
  test('HQ shows earned distinctions and confirms the chosen recovery benefit',{skip:!JSDOM},t=>{
    const dom=new JSDOM('<main></main>',{url:'https://example.org/'});
    t.after(()=>dom.window.close());
    const {document,localStorage,HTMLDialogElement}=dom.window;
    HTMLDialogElement.prototype.showModal ??= function(){ this.open=true; };
    HTMLDialogElement.prototype.close ??= function(){ this.open=false; };
    const get=q=>document.querySelector(q);
    writeCampaign(localStorage,advance(3));
    mountCampaignHQ(get('main'),{onClose(){},onLaunch(){}});
    assert.match(get('.hq-copy').textContent,/Wolf.*Siversk.*3 short/);
    assert.match(get('.hq-manifest').textContent,/Command Cross/);
    assert.match(get('.hq-manifest').textContent,/Engineer Medal/);
    assert.match(get('.hq-manifest').textContent,/Service Star/);
    get('[data-supply]').click();
    get('[data-buy="0"]').click();
    get('[data-priority]').value='Lark';
    get('[data-priority]').onchange();
    assert.match(get('[data-receipt]').textContent,/Lark  6 → 12/);
    get('[data-confirm]').click();
    assert.equal(readCampaign(localStorage).roster[1].soldiers,12);
  });
}
