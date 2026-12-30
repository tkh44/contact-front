const test=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {rampSlot,boardingLift}=require('./rampMotion.js');
const car={x:10,z:10,hullYaw:0};
test('pairs stagger at the same rear sill, with no deep stack inside the hull',()=>{
  const root={x:10,z:4};
  for(let i=0;i<12;i++) {
    const slot=rampSlot(car,root,i);
    assert.equal(root.z+slot.z,car.z-4.15);
    assert.equal(slot.delay,.11*Math.floor(i/2));
    assert.ok(Math.abs(slot.x-(i%2 ? .55:-.55))<1e-7);
  }
  assert.equal(rampSlot(car,{x:30,z:9},1),null);
});
test('flank exit adapts to hull yaw and cavalry footplate',()=>{
  const root={x:4,z:10};
  assert.equal(root.x+rampSlot(car,root,0).x,car.x-1.95);
  const light={...car,hullYaw:Math.PI/2,variant:'cavalry'};
  assert.equal(root.x+rampSlot(light,root,0).x,car.x-3);
  assert.equal(boardingLift(light,{worldX:7,worldZ:10}),.32);
});
test('step-up only at the sill with height driven by progress, including stops',()=>{
  const step=x=>boardingLift(car,{worldX:x,worldZ:10});
  assert.equal(step(5),0);
  assert.ok(step(7)>0 && step(7)<step(7.8));
  assert.equal(step(8.05),.56);
  assert.equal(boardingLift(null,null),0);
});
