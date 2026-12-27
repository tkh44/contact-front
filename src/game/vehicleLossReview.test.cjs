'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
const { getElevationAt } = require('./mapData.js');
const { reviewPanel, withVehicleLosses } = require('./reviewPanel.js');

const options = {
  faction:'orelia', callsign:u=>u.shortName, time:tick=>String(Math.floor(tick / SIM_TICK_RATE)) + 's',
  canReplay:true, sources:{atgm:'Guided missile', tank_ap:'Tank AP'}
};
const empty = { html:'', choices:[] };
const wreck = (name, tick) => ({
  faction:'orelia', isVehicle:true, alive:false, hp:0, shortName:name,
  lastHullHit:{tick, x:12, z:-7, source:'tank_ap', arc:'side', attackerId:'hidden-team'}
});

test('Vehicle loss links follow the control links and use only friendly hit locations', () => {
  const state = createGameState({ autoStartBattle:true });
  state.tick = 900;
  state.controlHistory = [{ tick:80, id:state.vls[0].id, before:null, after:'orelia', points:20 }];
  const earlier = wreck('03 IFV', 391);
  const later = wreck('04 Tank', 749);
  Object.assign(later.lastHullHit, { source:'atgm', arc:'rear', x:-99 });
  state.units = [later, {...wreck('Enemy tank', 200), faction:'severia'}, earlier,
    {...wreck('Survivor', 100), alive:true, hp:20}, {...wreck('Squad', 45), isVehicle:false}];
  const control = reviewPanel(state, SIM_TICK_RATE, String, true);
  const review = withVehicleLosses(control, state, options);
  assert.equal(control.choices.length, 1);
  assert.ok(review.html.startsWith(control.html));
  assert.deepEqual(review.choices, [
    ...control.choices,
    { tick:391, flag:{ name:'03 IFV lost', x:12, z:-7 } },
    { tick:749, flag:{ name:'04 Tank lost', x:-99, z:-7 } }
  ]);
  assert.match(review.html, /Your vehicle losses \(2\)/);
  assert.match(review.html, /13s.*03 IFV · Tank AP · side/);
  assert.match(review.html, /24s.*04 Tank · Guided missile · rear/);
  assert.doesNotMatch(review.html, /Enemy tank|Survivor|hidden-team|Squad/);
  for (const action of ['watch','inspect']) {
    assert.deepEqual([...review.html.matchAll(new RegExp('data-' + action + '="(\\d+)"', 'g'))].map(m=>m[1]), ['0','1','2']);
  }
});

test('A damaged delivery does not become a loss, and no replay means inspect only', () => {
  const delivery = { html:'<section>Delivery log</section>', choices:[] };
  const lost = { ...wreck('Truck 1', 47), isConvoy:true, convoyStatus:'lost' };
  Object.assign(lost.lastHullHit, { source:'mortar_he', arc:'splash' });
  const delivered = { ...lost, shortName:'Truck 2', hp:27, convoyStatus:'delivered' };
  const review = withVehicleLosses(delivery, {tick:60, units:[delivered, lost]}, { ...options, canReplay:false });
  assert.ok(review.html.startsWith(delivery.html));
  assert.match(review.html, /Truck 1 · Mortar HE · splash/);
  assert.match(review.html, /data-inspect="0"/);
  assert.doesNotMatch(review.html, /Truck 2|data-watch/);
  assert.equal(review.choices.length, 1);
});

test('Old reports and incomplete records have no empty section or invalid jump', () => {
  const units = [
    { ...wreck('Legacy', 1), lastHullHit:undefined }, wreck('Future', 501),
    { ...wreck('No position', 5), lastHullHit:{tick:5, source:'atgm', arc:'front'} }
  ];
  assert.equal(withVehicleLosses(empty, { units, tick:500 }, options), empty);
});

test('The final recorded hit on a real hull drives the victim’s report', () => {
  const s = createGameState({ autoStartBattle:true, seed:7, oreliaLoadout:['otf_atgm'], severiaLoadout:['sga_tank'] });
  const [gun,tank] = s.units;
  for (const u of [gun,tank]) {
    const z = u === gun ? 38 : -37, yaw = u === gun ? Math.PI : 0;
    Object.assign(u, { x:0,z,y:getElevationAt(0,z),holdFire:true,hullYaw:yaw,targetFacingYaw:yaw,turretYaw:yaw });
  }
  stepGameState(s);
  const fire = {cmd:'ORDER_UNITS', orderType:'FIRE', faction:'orelia', unitIds:[gun.id], targetUnitId:tank.id, x:tank.x,z:tank.z};
  const impacts = [];
  for (let i = 0; i < 15 * SIM_TICK_RATE && tank.alive; i++) {
    stepGameState(s, i ? [] : [fire]);
    if (s.events.some(e=>e.type === 'HULL_DAMAGE' && e.unitId === tank.id)) impacts.push(s.tick);
  }
  assert.equal(impacts.length, 3);
  assert.equal(withVehicleLosses(empty, s, options), empty);
  const review = withVehicleLosses(empty, s, { ...options, faction:'severia' });
  assert.equal(review.choices.length, 1);
  assert.equal(review.choices[0].tick, impacts.at(-1));
  assert.match(review.html, /Guided missile · front/);
});
