const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

test('preload scene, live and replay workers with a replay-only predecessor, keep the active page, reject conflicting assets',async t=>{
  const {bundles,addBundles}=await import('./releaseSolo.mjs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cf-stage-'));
  t.after(()=>fs.rmSync(dir,{recursive:true}));
  function build(key){
    const root=path.join(dir,key);
    fs.mkdirSync(path.join(root,'assets/play'),{recursive:true});
    fs.mkdirSync(path.join(root,'assets/runtime'));
    fs.writeFileSync(path.join(root,'assets/play/index.html'),'<script id="game-entry" type="module" src="./runtime/app-'+key+'.js"></script>');
    fs.writeFileSync(path.join(root,'assets/runtime/app-'+key+'.js'),'/runtime/replayWorker-'+key+'.js');
    fs.writeFileSync(path.join(root,'assets/runtime/replayWorker-'+key+'.js'),key);
    return root;
  }
  const old=build('old'), next=build('new');
  fs.appendFileSync(path.join(next,'assets/runtime/app-new.js'),' /runtime/liveWorker-new.js');
  assert.throws(()=>bundles(next),/Missing live/);
  fs.writeFileSync(path.join(next,'assets/runtime/liveWorker-new.js'),'live');
  assert.deepEqual(bundles(next),['app-new.js','replayWorker-new.js','liveWorker-new.js']);
  fs.appendFileSync(path.join(next,'assets/runtime/app-new.js'),' /runtime/sceneWorker-new.js');
  assert.throws(()=>bundles(next),/Missing scene/);
  fs.writeFileSync(path.join(next,'assets/runtime/sceneWorker-new.js'),'scene');
  addBundles(next,old);
  addBundles(old,next);
  assert.deepEqual(bundles(old),['app-old.js','replayWorker-old.js']);
  assert.deepEqual(bundles(next),['app-new.js','replayWorker-new.js','liveWorker-new.js','sceneWorker-new.js']);
  for (const root of [old,next]) assert.equal(fs.readdirSync(path.join(root,'assets/runtime')).length,6);
  fs.writeFileSync(path.join(old,'assets/runtime/app-new.js'),'wrong');
  assert.throws(()=>addBundles(next,old),/collision/);
  fs.unlinkSync(path.join(next,'assets/runtime/replayWorker-new.js'));
  assert.throws(()=>bundles(next),/Missing replay/);
});
