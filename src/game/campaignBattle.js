import { validContact } from './campaignIntel.js';
import { reserveVacancies, validShortfall } from './campaignAttrition.js';
import { validHoles } from './campaignScars.js';
import { componentInfo, COMPONENT_STEPS } from './vehicleDamage.js';

// Campaign objectives use the same control footprints as a regular capture.
// Track only deterministic state here so a replay or resumed save needs no HQ.
const junction = { map:'orchard', sites:['vl1'], title:'Junction', seconds:20 };
const convoy = { map:'axle', sites:[], title:'Fuel convoy' };
const crossing = { map:'siversk', sites:['vl1','vl2'], title:'Steel Span + North Bridgehead', seconds:25 };
const ford = { map:'siversk', sites:['vl6','vl4'], title:'Rail Trestle + Grain Silo', seconds:25 };
// New Siversk missions use the existing capture threshold. The column can
// follow a cleared crossing without an escort sitting on the deck.
const reliefSpan = {map:'siversk', sites:['vl1','vl3'], route:'Steel Span'};
const reliefRail = {map:'siversk', sites:['vl6','vl3'], route:'Rail Trestle'};
const pass = { map:'laurelgate', sites:['vl3','vl5'], title:'Laurel Gate + Citadel', seconds:45 };
const defense = { map:'laurelgate', sites:['vl3'], title:'Laurel Gate', seconds:90 };
const lossSeconds = 25;
const breachSeconds = 30;
const loadingSeconds = 90;
const departureSeconds = 15;

export function canDispatch(state) {
  const op = state.campaign;
  return state.phase === 'battle' && op?.bridgeDefense && !op.dispatched &&
    op.holdTicks >= loadingSeconds*op.tickRate && held(state.vls.find(v=>v.id==='vl3'));
}

export function dispatchEvacuation(state, faction) {
  if (faction === 'orelia' && canDispatch(state)) state.campaign = {...state.campaign, dispatched:true};
}

function mission(chapter, fuel, relief) {
  if (chapter === 2 && relief) return fuel >= 2 ? reliefSpan : reliefRail;
  return [junction, convoy, fuel >= 2 ? crossing : ford, pass, defense][chapter];
}

export function campaignSites(chapter, fuel, relief) {
  // The Fork and either pair of bend + depot remain viable until dispatch.
  if (chapter === 1) return ['vl1','vl2','vl3','vl4','vl5'];
  return mission(chapter, fuel, relief)?.sites.slice() || [];
}

export function campaignObjective(chapter, fuel, relief, bridgeDefense = true) {
  const goal = mission(chapter, fuel, relief);
  if (goal?.route) return 'Take the '+goal.route+' and Town Square Flats. Win as soon as both are yours and clear of enemies.';
  if (goal === convoy) return 'Unload 2 trucks. If 2 are lost, deliver the last one.';
  if (goal === defense && bridgeDefense) return 'Hold the east exit for '+loadingSeconds+'s, send the last truck, then guard it for '+departureSeconds+'s. A contest pauses progress. Lose if the enemy controls the exit alone for '+breachSeconds+'s.';
  if (goal === defense) return 'Defend Laurel Gate for 90s from contact. Enemy wins after 25s in control.';
  return goal ? 'Hold ' + goal.title + ' uncontested for ' + goal.seconds + 's.' : '';
}

// Describe the actual rules for this save, including earlier campaign versions.
export function campaignDeployment({chapter, fuel, relief, bridgeDefense}) {
  const goal = mission(chapter, fuel, relief);
  if (goal === defense && bridgeDefense) return {
    heading:'Defend the bridge’s east exit',
    intent:`Hold for ${loadingSeconds}s after contact. Send the last truck and cover it for ${departureSeconds}s. You lose if the enemy holds the exit uncontested for ${breachSeconds}s.`
  };
  if (goal === convoy) return {
    heading:'Secure the Fork and open a route to either depot',
    intent:campaignObjective(chapter, fuel, relief)
  };
  if (goal?.route) return {
    heading:'Take the '+goal.route+' and Town Square Flats',
    intent:'Clear both of enemy troops to open the road for the column.'
  };
  if (goal === defense) return {
    heading:'Defend Laurel Gate',
    intent:campaignObjective(chapter, fuel, relief, false)
  };
  return {
    heading:goal === pass ? 'Take Laurel Gate and Sugarlands Citadel' : 'Take the '+goal.title.replace(' + ', ' and '),
    intent:goal.sites.length === 1
      ? `Keep a team at the Junction and hold it uncontested for ${goal.seconds}s.`
      : `Guard both objectives at the same time for ${goal.seconds}s. Keep enemy troops out of both.`
  };
}

export function reliefSecured(v) {
  return v.owner === 'orelia' && !v.contested && !v.enemyPresent;
}

export function campaignProgress(state) {
  if (!state.campaign) return '';
  const { chapter, fuel, holdTicks, lostTicks, contact, tickRate } = state.campaign;
  const goal = mission(chapter, fuel, state.campaign.relief);
  if (goal === convoy) {
    const { delivered, lost } = state.convoy;
    return delivered + '/' + (lost >= 2 ? 1 : 2) + ' delivered · ' + lost + ' lost';
  }
  if (state.campaign.bridgeDefense) {
    if (state.done) return state.winner==='orelia' ? 'Column safe' : 'Defense ended';
    const exit = state.vls.find(v=>v.id==='vl3');
    if (lostTicks) return 'Retake east exit · defeat in '+Math.ceil(breachSeconds-lostTicks/tickRate)+'s';
    if (exit.contested) return 'Clear east exit · evac paused';
    if (exit.enemyPresent) return 'Enemy at east exit · counterattack';
    if (!held(exit)) return 'Guard east exit · evac paused';
    if (!contact) return 'Hold east exit · attack from west';
    if (state.campaign.dispatched) return 'Last truck · '+Math.ceil(loadingSeconds+departureSeconds-holdTicks/tickRate)+'s to safety';
    if (canDispatch(state)) return 'East exit clear · send last truck';
    return 'East exit · loading '+Math.floor(holdTicks/tickRate)+'/'+loadingSeconds+'s';
  }
  if (lostTicks) return 'Retake Gate · ' + Math.ceil(lossSeconds - lostTicks/tickRate) + 's left';
  if (goal === defense && !contact) return 'Gate · Attack from west';
  const flags = goal.sites.map(id => state.vls.find(v => v.id === id));
  if (goal.route) {
    const [crossing,flats] = flags;
    if (!reliefSecured(crossing)) {
      if (crossing.contested || crossing.owner === 'orelia') return 'Clear '+goal.route;
      return (reliefSecured(flats) ? 'Reopen ' : 'Take ')+goal.route;
    }
    if (reliefSecured(flats)) return 'Flats relieved';
    return flats.contested || flats.owner === 'orelia' ? 'Clear Flats' : 'Relieve Flats';
  }
  const missing = flags.filter(v => !held(v));
  if (chapter === 2 && missing.length === 2) {
    const names = goal === crossing ? ['Span','North'] : ['Trestle','Silo'];
    return flags.map((v,i)=>(v.contested ? 'Clear ' : v.owner === 'orelia' ? 'Guard ' : 'Take ')+names[i]).join(' · ');
  }
  if (missing.length === 1) {
    const flag = missing[0];
    return (flag.contested ? 'Clear ' : flag.owner === 'orelia' ? 'Guard ' : 'Take ') + flag.name;
  }
  const label = goal === crossing ? 'Span + Bridgehead' : goal === ford ? 'Trestle + Silo' :
    goal === pass ? 'Gate + Citadel' : goal.title;
  const seconds = opSeconds(state, goal);
  return label + ' · ' + Math.floor(holdTicks/tickRate) + '/' + seconds + 's';
}

export function prepareCampaign(state, campaign, mapId, tickRate) {
  const {chapter, fuel = 0} = campaign;
  if (!Number.isInteger(chapter) || ![0,1,2].includes(fuel) || mission(chapter, fuel)?.map !== mapId ||
      state.playerFaction !== 'orelia') throw new Error('Campaign mission does not match this battlefield.');
  if (campaign.relief !== undefined && (chapter !== 2 || campaign.relief !== true)) throw new Error('Invalid relief orders.');
  if (campaign.slowOrders!==undefined && campaign.slowOrders!==true) throw new Error('Invalid command pace.');
  if (!validContact(campaign)) throw new Error('Invalid returning contact.');
  if (!validShortfall(campaign)) throw new Error('Invalid enemy reserve strength.');
  state.campaign = {chapter, fuel, tickRate, holdTicks:0, lostTicks:0, contact:false};
  if (campaign.relief) state.campaign.relief = true;
  if (campaign.slowOrders) state.campaign.slowOrders=true;
  if (chapter !== 4) return;
  if (state.battlefieldVersion >= 8) {
    state.campaign.bridgeDefense = true;
    // The bridge runs from x=27 to 61. Include the eastern ramp, road
    // and B2 bunker, leaving the western arch as expendable ground.
    Object.assign(state.vls.find(v=>v.id==='vl3'),{x:94,z:6,radius:41,name:'East exit'});
  }
  if (!validHoles(campaign)) throw new Error('Invalid return battlefield.');
  for (const {x,z,radius} of campaign.craters || []) {
    state.craters.push({id:'overnight_'+state.craters.length,x,z,radius,cover:.42});
  }
  // The west bank has fallen overnight. Our force is facing back towards
  // town, with the damage from the previous assault still on the ground.
  for (const b of state.buildings) {
    const hp = campaign.buildings?.find(item => item.id === b.id)?.hp;
    if (!Number.isFinite(hp) || hp >= b.hp) continue;
    b.hp = Math.max(0,hp);
    if (!b.hp) b.state = 'rubbled';
    else if (b.hp <= .62*b.maxHp) b.state = 'cutaway2';
  }
  for (const v of state.vls) {
    const side = v.id === 'vl1' ? -1 : v.id === 'vl3' || v.id === 'vl5' ? 1 : 0;
    v.owner = side < 0 ? 'severia' : side > 0 ? 'orelia' : null;
    v.capture = side * 100;
    v.progress = Math.abs(v.capture);
  }
}

export function applyVeteran(unit, record) {
  if (record.typeId !== unit.typeId) throw new Error('Campaign roster order mismatch.');
  unit.campaignName = record.name;
  unit.veteran = record.veteran;
  for (const key of ['ammo','rockets','atgmAmmo']) {
    if (Number.isInteger(record[key])) unit[key] = Math.max(0, Math.min(unit[key], record[key]));
  }
  if (Number.isFinite(record.hp)) unit.hp = Math.max(.01, Math.min(unit.maxHp, record.hp));
  if (unit.isVehicle) {
    if (Number.isInteger(record.eraBlocks)) unit.eraBlocks=Math.max(0,Math.min(unit.maxEraBlocks,record.eraBlocks));
    if (typeof record.damagedComponent==='string' && componentInfo(record)) {
      unit.damagedComponent=record.damagedComponent;
      unit.componentService=Number.isInteger(record.componentService)
        ? Math.max(0,Math.min(COMPONENT_STEPS-1,record.componentService)) : 0;
    }
    return;
  }
  setStrength(unit,record.soldiers);
}

function setStrength(unit,soldiers) {
  // Survivors occupy the first available stations. Do not emit casualty
  // events or subtract yesterday's casualties from today's starting strength.
  if (Number.isInteger(soldiers)) unit.aliveCount = Math.max(1, Math.min(unit.maxCount, soldiers));
  unit.hp = Math.min(unit.hp, unit.aliveCount * 100);
  for (const soldier of unit.soldiers) {
    soldier.alive = soldier.index < unit.aliveCount;
    soldier.hp = soldier.alive ? unit.hp/unit.aliveCount : 0;
    soldier.injured = soldier.alive && soldier.hp <= 55;
  }
}

// Keep the authored roster order, IDs, station assignments and wave timing.
// The second element of each type forms the returning foot reserve.
export function applyReserveLosses(state,campaign) {
  if (campaign?.contact) {
    const {call,typeId,vacancies}=campaign.contact;
    const u=state.units.find(u=>u.faction==='severia' && u.typeId===typeId);
    if (!u) throw new Error('Missing returning contact.');
    u.campaignName=call;
    setStrength(u,u.maxCount-vacancies);
    state.factions.severia.stats.soldiersInitial-=vacancies;
  }
  if (!campaign?.enemyShortfall) return;
  for (const [role,vacancies] of Object.entries(reserveVacancies(campaign.enemyShortfall))) {
    if (!vacancies) continue;
    const unit=state.units.filter(u=>u.faction==='severia' && u.typeId===role)[1];
    if (!unit || vacancies>=unit.maxCount) throw new Error('Missing return reserve.');
    setStrength(unit,unit.maxCount-vacancies);
    state.factions.severia.stats.soldiersInitial-=vacancies;
  }
}

function opSeconds(state, goal) {
  // No idle minute after the last attacker falls. The gate must still be
  // physically secured before the road can reopen.
  return goal === defense && !state.units.some(u => u.alive && !u.crewOut && u.faction === 'severia')
    ? 10 : goal.seconds;
}

function held(v) {
  return v.guarded && !v.contested && v.owner === 'orelia';
}

function finish(state, winner, reason) {
  state.done = true;
  state.phase = 'ended';
  state.winner = winner;
  state.winReason = reason;
}

export function stepCampaign(state) {
  const op = state.campaign, goal = mission(op.chapter, op.fuel, op.relief);
  const force = state.units.filter(u => u.alive && u.faction === 'orelia' && !u.isConvoy);
  const active = force.filter(u=>!u.crewOut);
  if (goal === convoy) {
    const { delivered, lost } = state.convoy;
    if (delivered >= 2) return finish(state,'orelia','Two fuel trucks unloaded. The northern route is open.');
    const repair = force.some(u => u.variant === 'engineer');
    const stranded = !active.length || !state.units.some(u => u.isConvoy && u.alive &&
      (u.arrivalTick || !u.immobilized || repair));
    if (delivered && (lost === 2 || stranded)) return finish(state,'orelia','One truck unloaded. The evacuation moves to the ford.');
    if (lost === 3) return finish(state,'severia','All three fuel trucks were destroyed.');
    if (stranded) return finish(state,'severia',force.length
      ? 'No truck can reach the pump and no engineers remain.' : 'The convoy lost its last escort.');
    return;
  }
  if (goal.route) {
    const captors = active.filter(u=>u.variant!=='supply');
    if (!captors.length) return finish(state,'severia','The column lost its last fighting team.');
    if (captors.every(u=>u.moraleState === 'Routed')) return finish(state,'severia','The column broke and withdrew.');
    if (goal.sites.every(id=>reliefSecured(state.vls.find(v=>v.id===id)))) {
      finish(state,'orelia','Town Square Flats relieved. The '+goal.route+' is open to the column.');
    }
    return;
  }
  if (op.bridgeDefense && !active.some(u=>u.variant!=='supply' && !u.immobilized) &&
      !state.vls.find(v=>v.id==='vl3').guarded) {
    return finish(state,'severia','No fighting team can reach the east exit. The column withdrew.');
  }
  if (!active.length || (active.some(u=>u.variant==='engineer') ? force : active).length < goal.sites.length) {
    return finish(state,'severia',force.length ? 'Too few teams remain to guard both objectives.' : 'The column was destroyed.');
  }
  if (active.every(u => u.moraleState === 'Routed')) return finish(state,'severia','The column broke and withdrew.');

  if (goal === defense) {
    const gate = state.vls.find(v => v.id === 'vl3');
    op.lostTicks = gate.owner === 'severia' && gate.enemyPresent && !gate.contested ? op.lostTicks+1 : 0;
    if (op.bridgeDefense) {
      if (op.lostTicks === 1 || op.lostTicks === (breachSeconds-10)*op.tickRate) {
        state.events.push({type:'EVAC_AT_RISK',x:gate.x,z:gate.z,seconds:Math.ceil(breachSeconds-op.lostTicks/op.tickRate)});
      }
      if (op.lostTicks >= breachSeconds*op.tickRate)
        return finish(state,'severia','Severia held the east exit uncontested for '+breachSeconds+' seconds. The evacuation road was cut.');
      const attackers=state.units.filter(u=>u.alive && !u.crewOut && u.faction==='severia');
      if (!op.contact) op.contact = !attackers.length || attackers.some(u=>u.inContact || u.recentAttackerId ||
        Math.hypot(u.x-gate.x,u.z-gate.z)<=150);
      if (!op.contact || !held(gate)) return;
      // The column waits for the player's signal. Contested seconds never
      // advance the evacuation or erase work already done on the near bank.
      if (!op.dispatched) {
        const ready = loadingSeconds*op.tickRate;
        if (op.holdTicks < ready) {
          op.holdTicks = attackers.length ? op.holdTicks+1 : ready;
          if (op.holdTicks === ready) state.events.push({type:'EVAC_READY',x:gate.x,z:gate.z});
        }
        return;
      }
      if (op.holdTicks === loadingSeconds*op.tickRate && attackers.length)
        state.events.push({type:'EVAC_DEPARTED',x:gate.x,z:gate.z,seconds:departureSeconds});
      if (!attackers.length || ++op.holdTicks >= (loadingSeconds+departureSeconds)*op.tickRate)
        finish(state,'orelia','You sent the last truck through the east exit. The wounded are safe.');
      return;
    }
    if (op.lostTicks >= lossSeconds*op.tickRate) return finish(state,'severia','The counterattack secured Laurel Gate.');
    // A clock alone cannot beat the counterattack. It must actually arrive,
    // engage the defenders, or be destroyed on the approaches.
    if (!op.contact) {
      const enemies = state.units.filter(u => u.alive && !u.crewOut && u.faction === 'severia');
      op.contact = !enemies.length || enemies.some(u => u.inContact || u.recentAttackerId ||
        Math.hypot(u.x-gate.x, u.z-gate.z) <= 125);
      if (!op.contact) return;
    }
  }
  const secured = goal.sites.every(id => held(state.vls.find(v => v.id === id)));
  op.holdTicks = secured ? op.holdTicks+1 : 0;
  if (state.battlefieldVersion>=8 && op.holdTicks === (goal.seconds-10)*op.tickRate)
    state.events.push({type:'CAMPAIGN_HOLD',title:goal.title});
  if (op.holdTicks >= opSeconds(state, goal) * op.tickRate) {
    finish(state,'orelia',goal === defense ? 'The counterattack failed. Laurel Gate is secure.'
      : goal.title + ' held for ' + goal.seconds + ' seconds.');
  }
}

// A mobile assault group replaces the static bunker garrison on the return.
// Wave two advances after the first screen. All orders are ordinary replayable
// commands. The commander only sees contacts supplied by the faction sight filter.
export const returnForce = [
  'sga_scout','sga_recon','sga_rifle','sga_breach','sga_support',
  'sga_ifv','sga_command','sga_rifle','sga_breach','sga_tank','sga_atgm','sga_mortar_smoke'
];

export function returnSlot(faction, index) {
  const attacker = faction === 'severia';
  // Base slots for legacy replays and the initial roster. The current
  // mission then records the chosen formation across the bridge.
  const x = attacker ? -149 - 18*(index%5) - 50*Math.floor(index/5) : 72 + 16*Math.floor(index/3);
  const z = attacker ? [0,-6,29,-29,16][index%5] : [5,-16,26][index%3];
  return {x,z,facingYaw:(attacker ? 1 : -1)*Math.PI/2};
}

export function gateCounterattack(state, allies, busy, contacts = []) {
  const orders = [];
  const flank = (state.seed & 1) ? 1 : -1;
  const gate = state.vls.find(v => v.id === 'vl3');
  // A single sighting should not draw the whole column out of position.
  // Two teams or a vehicle on one shoulder warrant a change of approach.
  let pressure = 0;
  for (const contact of contacts) {
    if (Math.hypot(contact.x-gate.x,contact.z-gate.z) > 105 || Math.abs(contact.z-gate.z) < 8) continue;
    const weight = contact.isVehicle || contact.variant === 'support' ? 2 : 1;
    pressure += Math.sign(contact.z-gate.z)*weight;
  }
  const strongSide = Math.abs(pressure) >= 2 ? Math.sign(pressure) : 0;
  for (const u of allies) {
    if (busy.has(u.id) || u.waypoints.length || u.garrisonBuildingId || u.moraleState !== 'Stable') continue;
    const index = Number(u.id.split('_')[1])-1;
    const reinforce = strongSide && index >= 5 && ['sga_rifle','sga_breach'].includes(u.typeId);
    // The foot reserve needs a head start to arrive before the defense
    // clock runs down. Leave armor and the command group on schedule.
    if (index >= 5 && state.timeSec < (reinforce ? 22 : 32)) continue;
    if (Math.hypot(u.x-gate.x,u.z-gate.z) <= 28) continue;
    // Commit the second pair to the less defended gate trench. Give
    // each its own entry, then let the original orders stand on contact.
    if (reinforce && !state.campaign.bridgeDefense) {
      const offset = u.typeId === 'sga_rifle' ? -5 : 5;
      const berm = strongSide > 0 ? {x:5+offset,z:-20} : {x:4+offset,z:31+Math.round(offset*.21)};
      const order = {cmd:'ORDER_UNITS', faction:'severia', unitIds:[u.id], orderType:'MOVE'};
      const wide = u.x < -55;
      if (wide) orders.push({...order,orderType:'FAST_MOVE',x:-42,z:gate.z-strongSide*38+offset});
      orders.push({...order,...berm,...(wide ? {queue:true} : {})});
      continue;
    }
    if (state.campaign.bridgeDefense) {
      // Assault troops cross while the covering elements and guns engage.
      const offset=(index%3-1)*flank;
      const push=!u.isVehicle && !u.crewWeapon && u.variant!=='support' && u.modelKey!=='atgm';
      orders.push({cmd:'ORDER_UNITS',faction:'severia',unitIds:[u.id],
        orderType:push ? 'FAST_MOVE' : 'ATTACK_MOVE',x:gate.x+(index%4)*3,z:gate.z+offset*14});
      continue;
    }
    const lane = (index%3-1)*flank;
    orders.push({cmd:'ORDER_UNITS', faction:'severia', unitIds:[u.id],
      orderType: u.isVehicle || u.variant === 'support' ? 'ATTACK_MOVE' : 'MOVE',
      x:gate.x+(index%4)*4, z:gate.z+lane*18});
  }
  if (state.timeSec >= 22 && state.timeSec < 25 && state.factions.severia.offmap.smoke &&
      !state.factions.severia.offmap.smokeCooldown) {
    const screen = state.campaign.bridgeDefense ? {x:56,z:6+(strongSide || flank)*4} : strongSide ? {x:-14,z:gate.z+strongSide*21} : {x:-42,z:-9*flank};
    const near = s => Math.hypot(s.x-screen.x,s.z-screen.z)<30;
    if (!state.smokes.some(s=>s.ttl>3*state.campaign.tickRate && near(s)) &&
        !state.pendingStrikes.some(s=>s.strikeKind==='smoke' && near(s))) {
      orders.push({cmd:'CALL_OFFMAP', faction:'severia', strikeKind:'smoke', ...screen});
    }
  }
  return orders;
}
