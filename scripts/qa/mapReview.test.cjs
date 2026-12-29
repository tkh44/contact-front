'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {measure,review}=require('./mapReview.cjs');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

function frame(delta=0) {
  const data=[];
  for(let i=0;i<100;i++) {
    const shade=i%2 ? 10 : 145;
    data.push(i<delta?shade+80:shade,shade,shade,255);
  }
  return {width:1280,height:720,data};
}

test('a first run cannot report a pixel comparison',()=>{
  assert.equal(measure(frame()).changed,null);
  assert.deepEqual(measure(frame(),frame()).problems,[]);
});
test('flag widespread channel changes without rejecting minor variation',()=>{
  assert.deepEqual(measure(frame(8),frame()).problems,[]);
  const result=measure(frame(9),frame());
  assert.equal(result.changed,9);
  assert.match(result.problems[0],/visual change/);
});
test('blank and resized frames cannot pass silently',()=>{
  const blank=frame();
  blank.data.fill(192);
  assert.match(measure(blank).problems[0],/contrast/);
  assert.throws(()=>measure(frame(),{...frame(),width:1920}),/mismatch/);
  assert.throws(()=>measure({...frame(),width:600}),/viewport/);
});
test('a missing map produces actionable failures for both views',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cf-maps-'));
  t.after(()=>fs.rmdirSync(dir));
  const r={maps:['orchard'],frames:[],failures:[]};
  await review(dir,r);
  assert.equal(r.failures.length,2);
  assert.match(r.failures[1],/orchard-detail.jpg/);
});
