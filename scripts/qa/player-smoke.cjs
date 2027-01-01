// Run against a site /play/ URL. All five isolated contexts wait at deployment together.
'use strict';
const assert=require('node:assert/strict');
const {session,settings,launchBrowser,checkBattleViewport}=require('./player.cjs');
const base=process.argv[2];
// Both Axle widths matter. The convoy overlay once stole Start Battle at 720p.
const maps=['orchard','axle','siversk','laurelgate','axle'];
const sessions=[];

async function phase(task) {
  const results=await Promise.allSettled(maps.map((map,i)=>task(map,i)));
  const errors=results.filter(r=>r.status==='rejected');
  if(errors.length) throw new AggregateError(errors.map(e=>e.reason),'Playtest failed');
}
async function smoke(){
  const args=['orchard','--mode','campaign','--size','1366x768'];
  if(base) args.push('--base',base);
  const campaign=await session(settings(args));
  try {
    await campaign.page.locator('[data-launch]').first().click();
    await campaign.run('click #btn-start-battle-now');
    await campaign.page.locator('#btn-hud-pause').waitFor();
    await checkBattleViewport(campaign.page);
    await campaign.run('shot');
    assert.deepEqual(campaign.errors,[]);
  } finally {await campaign.close();}
  const browser=await launchBrowser();
  try {
    await phase(async (map,i)=>{
      // Stagger cold starts to avoid overlapping five decoder bursts.
      await new Promise(resolve=>setTimeout(resolve,i*2000));
      const args=[map,'--size',i%2?'1920x1080':'1280x720'];
      if(base) args.push('--base',base);
      const s=sessions[i]=await session(settings(args),browser);
      await s.run('click #place-battle');
      await s.run('expect start battle');
      // A usable HUD can precede the first fully revealed battlefield.
      // Wait at deployment so the five games still start together.
      const {page}=s;
      await page.locator('#recon-reveal-veil[data-state="ready"]').waitFor({
        state:'attached',timeout:40000
      });
    });
    await phase(async(map,i)=>{
      const {run,errors}=sessions[i];
      const dest=i%2?'1110 510':'740 340';
      for(const line of ['click #btn-start-battle-now','wait 800','click #btn-hud-pause',
        'expect paused','squad 1','wait 500']) await run(line);
      if(map==='orchard') {
        await run('click Sneak');
        await run('expect Crawl quietly');
        await run('key Escape');
        for(const label of ['Mortar HE','Mortar smoke']) {
          await run('click '+label);
          await run('expect click ground');
          await run('key Escape');
          await run('expect command team');
        }
      }
      for(const line of ['right '+dest,'expect 1 planned','shot',
        'key Space','wait 400']) await run(line);
      await checkBattleViewport(sessions[i].page);
      const {text}=await run('look');
      const image=await run('shot');
      console.log(map,i,image,text.slice(0,280));
      assert.doesNotMatch(text,/PAUSED|1 planned/i);
      assert.match(text,/01 \| [^|]+ \| MOVE\b/i);
      assert.deepEqual(errors,[]);
    });
  } finally {
    try {await Promise.all(sessions.map(s=>s.close()));}
    finally {await browser.close();}
  }
}
smoke().catch(e=>{console.error(e);process.exitCode=1;});
