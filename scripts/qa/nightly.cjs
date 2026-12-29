'use strict';
// Each simulation process loads a single scenario. Browser checks run in their
// own process groups so even a lost GPU process can't block tomorrow's run.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawn,execFileSync} = require('node:child_process');
const {parseArgs} = require('node:util');
const root = path.resolve(__dirname,'../..');
const maps = [...new Set(Array.from(fs.readFileSync(path.join(root,'src/game/scenario.js'),'utf8')
  .matchAll(/requested === '([\w-]+)'/g),m=>m[1]))].sort();

function battle(map,seed) {
  process.env.CONTACT_FRONT_MAP=map;
  require('../../src/game/runSimCli.js');
  assert.equal(require('../../src/game/scenario.js').mapId,map);
  const {createGameState,stepGameState,createReplayRecorder,stepReplayPlayback,computeStateHash} = require('../../src/game/simCore.js');
  const {computeAiCommands} = require('../../src/game/aiCommander.js');
  const opts={seed,autoStartBattle:true};
  const s=createGameState(opts), rec=createReplayRecorder(opts);
  while (!s.done && s.tick<s.maxTicks) {
    const commands=[...computeAiCommands(s,'orelia'),...computeAiCommands(s,'severia')];
    rec.record(s.tick+1,commands);
    stepGameState(s,commands);
    for (const u of s.units) {
      if (![u.x,u.y,u.z,u.hp,u.morale,u.suppression,u.hullYaw,u.turretYaw].every(Number.isFinite)) {
        throw Error('Non-finite '+u.id+' at tick '+s.tick);
      }
    }
  }
  assert.ok(s.done && s.tick>0,'Battle did not finish');
  const replay=rec.finalize(s);
  const restored=stepReplayPlayback(JSON.parse(JSON.stringify(replay)),s.tick);
  assert.equal(restored.tick,s.tick);
  assert.equal(computeStateHash(restored),replay.finalHash,'Replay diverged');
  console.log(JSON.stringify({map,seed,tick:s.tick,winner:s.winner,hash:replay.finalHash}));
}

async function run() {
  const {positionals:[server,dir,...rest],values} = parseArgs({
    options:{at:{type:'string'},baseline:{type:'string'},seeds:{type:'string',default:'8'}},allowPositionals:true
  });
  const count=Number(values.seeds);
  assert.ok(server && dir && !rest.length && Number.isInteger(count) && count>=1 && count<=128,
    'Usage: nightly.cjs http://127.0.0.1:4173 NEW_DIR [--at HH:MM] [--seeds 1..128] [--baseline PREVIOUS_DIR]');
  const url=new URL(server);
  assert.ok(url.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Use a local HTTP server');
  assert.ok(maps.length>=4,'Check map discovery');
  const out=path.resolve(dir);
  const prior=values.baseline && path.resolve(values.baseline);
  const baseline=prior && JSON.parse(fs.readFileSync(path.join(prior,'report.json'),'utf8'));
  if (prior) assert.equal(baseline?.status,'passed','Use a completed, passing baseline');
  const {review,writeReport}=require('./mapReview.cjs');
  require.resolve('playwright');
  if(values.at!==undefined) {
    assert.match(values.at,/^(?:[01]\d|2[0-3]):[0-5]\d$/,'Expected --at HH:MM in local time');
    const start=new Date();
    start.setHours(...values.at.split(':').map(Number),0,0);
    if(start.getTime()<=Date.now()) start.setDate(start.getDate()+1);
    console.log('Waiting for one run at',start.toString());
    await new Promise(resolve=>setTimeout(resolve,start.getTime()-Date.now()));
  }
  const report={
    origin:url.origin,
    revision:execFileSync('git',['rev-parse','--short','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
    start:new Date().toISOString(), status:'running', maps, count,
    baseline:baseline?.revision, steps:[], frames:[], battles:[], failures:[]
  };
  fs.mkdirSync(out); // Never mix a failed run with old evidence.
  const save=()=>writeReport(out,report);
  const deadline=Date.now()+8*60*60*1000;
  let active;
  const stop=()=>{if(active?.pid)try{process.kill(-active.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH') throw e;}};
  for (const sig of ['SIGINT','SIGTERM']) process.once(sig,()=>{
    stop();
    report.status='interrupted';
    save();
    process.exit(1);
  });
  async function check(name,args,seconds,verify) {
    if (Date.now()>=deadline) throw Error('Eight-hour window exhausted');
    const log=path.join(out,name+'.log');
    const fd=fs.openSync(log,'w');
    const step={name,ok:false};
    report.steps.push(step);
    let timer;
    try {
      active=spawn(process.execPath,args,{cwd:root,detached:true,stdio:['ignore',fd,fd]});
      timer=setTimeout(()=>{step.timeout=true;stop();},Math.min(seconds*1000,deadline-Date.now()));
      const code=await new Promise((resolve,reject)=>active.once('error',reject).once('exit',resolve));
      if (code!==0 || step.timeout) throw Error(step.timeout?'timed out':'exit '+code);
      verify?.(fs.readFileSync(log,'utf8'));
      step.ok=true;
    } catch(e) {
      fs.appendFileSync(log,'\n'+e.message+'\n');
      report.failures.push(name+' failed. See '+name+'.log');
    } finally {
      clearTimeout(timer);
      active=null;
      fs.closeSync(fd);
      console.log(step.ok?'PASS':'FAIL',name);
      save();
    }
  }
  save();
  try {
    await check('campaign',[path.join(__dirname,'persistentWar.cjs'),url.origin,path.join(out,'campaign')],180);
    await check('explore',[path.join(__dirname,'explore.cjs'),url.origin,path.join(out,'explore')],180);
    await review(out,report,prior);
    save();
    for(let i=0;i<count;i++) for(const map of maps) {
      const seed=2026+i;
      await check(map+'-'+seed,[__filename,'battle',map,String(seed)],120,log=>{
        const result=JSON.parse(log);
        report.battles.push(result);
        const previous=baseline?.battles.find(b=>b.map===map && b.seed===seed);
        if (previous) {
          result.expected=previous.hash;
          assert.equal(result.hash,previous.hash,'Final state differs from baseline');
        }
      });
    }
  } catch(e) {
    report.failures.push(e.message);
  }
  report.finished=new Date().toISOString();
  report.status=report.failures.length?'failed':'passed';
  save();
  console.log(report.status,path.join(out,'index.html'));
  if(report.failures.length) process.exitCode=1;
}
if (process.argv[2]==='battle') battle(process.argv[3],Number(process.argv[4]));
else run().catch(e=>{console.error(e);process.exitCode=1;});
