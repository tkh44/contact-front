// Rebuild before testing. Every child sees the same bundle, isolated from
// the public game and from other runs' campaign records and screenshots.
'use strict';
const {spawn}=require('node:child_process');
const {mkdtempSync,openSync,closeSync,readFileSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const out=mkdtempSync(join(tmpdir(),'two-bells-'));
const env={...process.env};
delete env.LAB_URL;
console.log('Private review files:',out);
let passed=0;
const failures=[];
function check(name,script,...args){
  const log=join(out,name+'.log');
  const fd=openSync(log,'w');
  const p=spawn(process.execPath,[script,out,...args],{
    cwd:__dirname,env,stdio:['ignore',fd,fd]
  });
  closeSync(fd);
  return new Promise((resolve,reject)=>{
    p.once('error',reject);
    p.once('close',code=>{
      if(code===0){passed++;console.log('PASS',name)}
      else{
        failures.push(name);
        console.error('FAIL',name,readFileSync(log,'utf8').slice(-1400));
      }
      resolve(code===0);
    });
  });
}
const tests=[
  ['middle','journey-check.cjs','--middle','--record'],
  ['drain','journey-check.cjs','--record'],
  ['rush','journey-check.cjs','--alternate','--record'],
  ['long','journey-check.cjs','--long','--middle','--record'],
  ['north','journey-check.cjs','--long','--north'],
  ['circuit','journey-check.cjs','--long','--north','--middle','--circuit','--record'],
  ['verify','verify.cjs'],['fountain','fountain-check.cjs','0','18','24'],
  ...'estate shift through last gate front right harvest lantern river district watch wheel light anne'
    .split(' ').map(name=>[name,name+'-check.cjs']),
  ['battle','battle-regression.cjs']
];
async function run(){
  if(!await check('build','build.mjs'))throw Error('Build failed');
  const worker=async()=>{while(tests.length)await check(...tests.shift())};
  await Promise.all([worker(),worker(),worker()]);
  // These tests consume the six complete journeys or launch Chrome.
  for(const name of ['fare-check','folio-check','route-pair','continuity-regression','client-regression','atlas-check']){
    await check(name,name+'.cjs');
  }
  await Promise.all([
    check('phone','desk-check.cjs','320x568','390x844','667x375','851x600'),
    check('landscape','desk-check.cjs','320x740','568x320','740x360','768x1024','915x412'),
    check('desktop','desk-check.cjs','844x390','1024x768','1280x720','1440x960','1920x1080')
  ]);
  console.log(passed+' passed including build, '+failures.length+' failed',failures.join(', '));
  if(failures.length)process.exitCode=1;
}
run().catch(error=>{console.error(error);process.exitCode=1});
