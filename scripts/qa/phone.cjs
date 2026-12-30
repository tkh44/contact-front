// Screen-only Explore checks. Five sessions reach a common barrier before input.
// The optional image decoder is the same one used by Nightwatch.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadImage,createCanvas}=require('@napi-rs/canvas');
const {session,settings}=require('./player.cjs');
const base=process.argv[2];
const games=[['orchard'],['axle','844x390'],['siversk','932x430'],
  ['laurelgate','412x915'],['laurelgate','915x412']];

async function pixels(file,{width,height}) {
  const image=await loadImage(fs.readFileSync(file));
  assert.equal(image.width,width);
  assert.equal(image.height,height);
  const w=Math.round(width/4), h=Math.round(height/4);
  const ctx=createCanvas(w,h).getContext('2d');
  ctx.drawImage(image,0,0,w,h);
  return ctx.getImageData(0,0,w,h).data;
}

// A little rippling water is expected. Large changes must follow each
// gesture separately. Reset must get us back close to the first frame.
function changed(a,b) {
  let n=0;
  for(let i=0;i<a.length;i+=4) {
    if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>22) n++;
  }
  return +(400*n/a.length).toFixed(2);
}

async function exercise({map,cfg,player:{run,errors}}) {
  const {width,height}=cfg.viewport,x=Math.floor(width/2),y=Math.floor(height/2);
  async function frame() {
    await run('wait 400');
    return pixels(await run('shot'),cfg.viewport);
  }
  // The mission return link stays on screen even with the tap controls closed.
  const restingControls=async()=>{
    const labels=(await run('controls')).map(c=>c.label);
    assert.equal(labels.length,1);
    assert.match(labels[0],/^(Missions|Briefing)$/);
    return labels[0];
  };
  const back=await restingControls();
  const start=await frame();
  await run(`pinch ${x} ${y} 40 100`);
  const zoom=await frame();
  await run(`pinch ${x} ${y} 80 80 30`);
  const rotate=await frame();
  await run(`pan ${x} ${y} ${x+95} ${y-72}`);
  const pan=await frame();
  assert.equal(await restingControls(),back);
  await run(`tap ${x} ${y}`);
  await run('expect Reset');
  const controls=await run('controls');
  const reset=controls.find(c=>c.label==='Reset');
  assert.ok(reset);
  const panel=controls.find(c=>c.label==='Conditions');
  assert.ok(panel,'Conditions should appear with the other map controls');
  await run('tap '+panel.at.join(' '));
  await run('expect Restore mission look');
  await run('tap '+panel.at.join(' '));
  await run('expect Reset');
  await run('shot');
  await run('tap '+reset.at.join(' '));
  const end=await frame();
  assert.equal(await restingControls(),back);
  const diff={zoom:changed(start,zoom),turn:changed(zoom,rotate),pan:changed(rotate,pan),reset:changed(start,end)};
  console.log(map,cfg.size,cfg.out,'changed %',diff);
  for(const action of ['zoom','turn','pan']) {
    assert.ok(diff[action]>diff.reset+6,map+' '+action+' did not move the scene');
  }
  assert.ok(diff.reset<8,map+' failed to return to the opening view');
  assert.deepEqual(errors,[]);
}

async function all(jobs) {
  const failures=(await Promise.allSettled(jobs)).filter(r=>r.status==='rejected');
  if(failures.length) throw new AggregateError(failures.map(f=>f.reason),'Phone QA failed');
}

async function smoke() {
  const open=[];
  try {
    await all(games.map(async ([map,size])=>{
      const args=[map,'--mode','explore','--phone'];
      if(base) args.push('--base',base);
      if(size) args.push('--size',size);
      const cfg=settings(args);
      open.push({map,cfg,player:await session(cfg)});
    }));
    await all(open.map(exercise));
  } finally {await Promise.all(open.map(s=>s.player.close()));}
}
smoke().catch(error=>{console.error(error);process.exitCode=1;});
