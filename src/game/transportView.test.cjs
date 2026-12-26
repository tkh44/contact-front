const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const {createGameState,stepGameState,inspectTransport} = require('./simCore.js');
const {boardingQueue,boardingPreview,loadingStatus} = require('./transportView.js');
const {CommandPlan} = require('./commandPlan.js');

function setup() {
  const s = createGameState({autoStartBattle:true,
    oreliaLoadout:['otf_rifle','otf_rifle','otf_btr','otf_btr','otf_ifv','otf_command','otf_atgm'],
    severiaLoadout:['sga_rifle']});
  const [a,b,car,spare,small,hq,at] = s.units.filter(t=>t.faction==='orelia');
  return {s,a,b,car,spare,small,hq,at};
}
const board = (vehicle,...teams) => ({cmd:'BOARD',faction:'orelia',vehicleId:vehicle.id,
  unitIds:[vehicle.id,...teams.map(t=>t.id)]});

test('each vehicle shows only its own reservations as commands are planned, released and undone',()=>{
  const {s,a,b,car,spare} = setup();
  stepGameState(s,[board(car,a)]);
  assert.equal(a.boardTargetId,car.id);
  const plan = new CommandPlan();
  const preview = ()=>boardingPreview(s,[b],car,plan.commands);
  assert.match(preview().reasonText,/12 seats · 0 free · 12 reserved/);
  assert.equal(boardingPreview(s,[a],car,plan.commands).reason,'PLANNED');
  for(const unit of [a,car]) {
    plan.add({cmd:'ORDER_UNITS',orderType:'STOP',faction:a.faction,unitIds:[unit.id]});
    assert.equal(preview().after,12);
    b.moraleState='Pinned';
    assert.equal(preview().reason,'BOARD_UNDER_FIRE');
    b.moraleState='Stable';
    plan.undo();
    assert.equal(preview().freeSeats,0);
  }
  plan.add(board(spare,a));
  assert.equal(preview().canBoard,true);
  assert.deepEqual(boardingQueue(s,spare,plan.commands).incoming,[a]);
  assert.equal(loadingStatus(a,spare),'Planned');
  assert.equal(inspectTransport(s,null,car).reserved,12);
  plan.add(board(car,b));
  stepGameState(s,plan.drain());
  assert.equal(a.boardTargetId,spare.id);
  assert.equal(b.boardTargetId,car.id);
});

test('group boarding preview accounts for every selected team, without double-counting an active approach',()=>{
  const {s,a,small,hq,at}=setup();
  const inspect=(teams,orders)=>boardingPreview(s,teams,small,orders);
  assert.match(inspect([a]).reasonText,/Need 12 seats · 8 free/);
  assert.equal(inspect([hq,at]).after,7);
  const queued=board(small,hq,at);
  assert.equal(inspect([a],[queued]).freeSeats,1);
  assert.equal(inspect([hq,at],[queued]).reason,'PLANNED');
  assert.deepEqual(inspect([hq,at],[board(small,hq)]).teams,[at]);
  const ride={cmd:'ORDER_UNITS',orderType:'RIDE',faction:hq.faction,unitIds:queued.unitIds};
  assert.equal(boardingQueue(s,small,[ride]).reserved,7);
  hq.alive=false;
  assert.equal(boardingQueue(s,small,[ride]).reserved,3);
});
