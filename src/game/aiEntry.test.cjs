const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState} = require('./simCore.js');
const {computeAiCommands} = require('./aiCommander.js');
const {getElevationAt} = require('./mapData.js');

for (const side of ['orelia','severia']) {
  test(side + ' commander orders a covered entry only on real contact with a nearby garrison', () => {
    const s = createGameState({autoStartBattle:true,
      oreliaLoadout:side==='orelia'?['otf_rifle','otf_support']:['otf_rifle'],
      severiaLoadout:side==='severia'?['sga_rifle','sga_support']:['sga_rifle']});
    const b=s.buildings.find(b=>b.id==='bldg_house_sb_west');
    const [lead,mg]=s.units.filter(u=>u.faction===side);
    const enemy=s.units.find(u=>u.faction!==side);
    for (const [u,dx,dz] of [[lead,-4,38],[mg,4,46],[enemy,0,0]]) {
      u.x=b.x+dx; u.z=b.z+dz; u.y=getElevationAt(u.x,u.z);
    }
    enemy.garrisonBuildingId=b.id;
    b.garrisonIds.push(enemy.id);
    s.tick=side==='orelia'?2095:2078;
    s.timeSec=s.tick/30;
    const key=side==='orelia'?'spottedByOrelia':'spottedBySeveria';
    const entry=()=>computeAiCommands(s,side).filter(c=>c.orderType==='ASSAULT' && c.buildingId===b.id);
    enemy[key]=false;
    assert.deepEqual(entry(),[]);
    enemy[key]=true;
    mg.holdFire=true;
    assert.deepEqual(entry(),[]);
    mg.holdFire=false;
    const commands=computeAiCommands(s,side);
    assert.deepEqual(entry().map(c=>c.unitIds),[[lead.id,mg.id]]);
    stepGameState(s,commands);
    assert.equal(lead.order,'ASSAULT');
    assert.equal(mg.order,'ASSAULT');
    assert.equal(mg.assaultSupport?.hold,true);
  });
}
