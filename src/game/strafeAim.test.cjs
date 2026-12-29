const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./runSimCli.js');
const {dragAxis}=require('./strafeAim.js');
const {airPlan}=require('./airSupport.js');

for (const side of ['orelia','severia']) test(side+' drags resolve all bearings to the nearest degree',()=>{
  const start={x:31,z:91};
  const base=airPlan(side,start.x,start.z,true);
  for (let heading=0;heading<360;heading++) {
    for (const error of [-.49,.49]) {
      const a=Math.atan2(base.dz,base.dx)+(heading+error)*Math.PI/180;
      const end={x:start.x+9*Math.cos(a),z:start.z+9*Math.sin(a)};
      assert.equal(dragAxis(side,start,end),heading/45);
    }
  }
});
