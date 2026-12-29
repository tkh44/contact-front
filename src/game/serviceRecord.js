// A campaign chapter fields at most 14 units of 12 people. Every arrival gets
// a unique name from its chapter, unit and slot, without touching battle RNG.
// The lists and permutation are part of the version 1 service record format.
import { getUnitDefinition, SIM_TICK_RATE } from './simCore.js';

const given = 'Ari Bela Colin Dima Emil Finn Galen Hugo Ivan Jakob Kai Lev Marek Nico Olin Pavel Quinn Raf Stefan Theo Uri Viktor Walt Yann Zane Leon Mika Tomas Andrei Anton James Daniel'.split(' ');
const family = 'Kovac Silva Shaw Reid Marin Santos Berg Sato Singh Diaz Varga Mercer Ross Ortiz Eriksen Chen Berger Madsen Cruz Vogel Hale Idris Vanek Lin Kline Rocha Bell Novak Khan Rios Price Costa'.split(' ');
const titles = {
  officer:'Officer', leader:'Squad lead', drone_op:'Drone operator', rto:'Radio operator',
  rifle:'Rifleman', sniper:'Sniper', spotter:'Observer', mg:'Machine gunner', at:'Anti-armor',
  gunner:'Gunner', loader:'Loader', engineer:'Engineer', breacher:'Breacher', assault:'Assault',
  thermobaric:'Demolitions', commander:'Vehicle commander', driver:'Driver'
};
const crew = ['commander','gunner','driver'];
const grades = {
  officer:['2Lt','Lt','Capt'], leader:['Sgt','SSgt','SFC'], commander:['Sgt','SSgt','SFC'],
  soldier:['Pvt','Pfc','Cpl']
};
const rank = (trade, tours) => (grades[trade] ?? grades.soldier)[Math.floor(tours / 2)];

function recruit(chapter, team, slot, role) {
  const id = chapter * 168 + team * 12 + slot;
  const n = (id * 79 + 453) % 1024;
  return {id, name:given[n % 32]+' '+family[n >> 5], trade:role, tours:0, rank:rank(role,0)};
}

// Capture the actual stations in the field. Count-only fixtures and legacy
// settlements without an individual outcome use the surviving front slots.
export function lossMask(unit, start) {
  if (start.isVehicle) return Number(!unit.alive);
  if (!unit.alive) return (1 << start.soldiers) - 1;
  if (!Array.isArray(unit.soldiers)) return (1 << start.soldiers) - (1 << unit.aliveCount);
  return unit.soldiers.reduce((mask,s) =>
    s.index < start.soldiers && !s.alive ? mask | (1 << s.index) : mask, 0);
}

export function validLosses(entry) {
  if (entry.lostSlots === undefined) return entry.lossTimes === undefined; // Saves from before named rolls.
  const {roster} = entry.start;
  if (!Array.isArray(entry.lostSlots) || entry.lostSlots.length !== roster.length) return false;
  const times=entry.lossTimes;
  if (times!==undefined && (!Array.isArray(times) || times.length!==roster.length ||
      times.some((row,i)=> !Array.isArray(row) || row.length!==roster[i].soldiers ||
        row.some(t=>t!==null && (!Number.isSafeInteger(t) || t<=0))))) return false;
  let losses=0, vehicles=0;
  for (const [i,mask] of entry.lostSlots.entries()) {
    if (!Number.isInteger(mask) || mask < 0 || mask >= 1 << roster[i].soldiers) return false;
    if (roster[i].isVehicle) vehicles += mask;
    else for (let m=mask; m; m &= m-1) losses++;
  }
  return losses === entry.losses && vehicles === entry.vehiclesLost;
}

// Rebuild from accepted chapters only. The newest service record is disposable
// until the player commits a retry. No extra fields enter replay initialOpts.
export function serviceRecord(campaign) {
  const reports = [], rolls = [];
  let veterans = new Map();
  for (let chapter=0; chapter<=campaign.chapter; chapter++) {
    const entry = campaign.history[chapter];
    const roster = entry ? entry.start.roster : campaign.roster;
    const returning = new Map();
    const report = {lost:[], missing:[], promoted:[], qualified:[], returned:0, recorded:!!entry?.lostSlots};
    const roll = roster.map((team,i)=>{
      const members = veterans.get(team.name) ?? [];
      const roles = team.isVehicle ? crew : getUnitDefinition(team.typeId).roles;
      const count = team.isVehicle ? roles.length : team.soldiers;
      const survivors = [];
      const people = Array.from({length:count},(_,slot)=>{
        const person = members[slot] ?? recruit(chapter,i,slot,roles[slot]);
        const duty = roles[slot];
        if (report.recorded) {
          const mask = entry.lostSlots[i];
          const lost = team.isVehicle ? mask !== 0 : !!(mask & (1 << slot));
          if (lost) {
            const group = team.isVehicle ? report.missing : report.lost;
            const tick=entry.lossTimes?.[i][team.isVehicle ? 0 : slot];
            group.push({...person, team:team.name, duty, tick, chapter});
          } else {
            const tours = person.tours+1;
            const next = {...person,tours,rank:rank(person.trade,tours)};
            survivors.push(next);
            report.returned++;
            if (next.rank !== person.rank) report.promoted.push({...next,team:team.name,duty});
            if (tours === 1) report.qualified.push({...next,team:team.name,duty});
          }
        }
        return {...person,duty};
      });
      if (survivors.length) returning.set(team.name,survivors);
      return people;
    });
    rolls.push(roll);
    if (entry) {
      for (const casualties of [report.lost,report.missing]) {
        casualties.sort((a,b)=>(a.tick ?? Infinity)-(b.tick ?? Infinity));
      }
      reports.push(report);
    }
    veterans = returning;
  }
  return {rolls,reports};
}

export function dutyLabel(person) {
  return titles[person.duty] ?? 'Rifleman';
}
export function specialty(person) {
  return person.tours ? (person.tours>=3 ? 'Veteran ' : 'Qualified ') +
    (titles[person.trade] ?? 'Rifleman').toLowerCase() : 'First deployment';
}

function rollLine(person) {
  // Names, ranks and roles come from fixed tables. Team callsigns are
  // restricted to letters, digits and a hyphen by validTeam().
  const seconds = Math.floor(person.tick/SIM_TICK_RATE);
  const when = person.tick ? Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0') : '';
  const chapter = person.chapter!==undefined ? 'M'+(person.chapter+1)+' ' : '';
  return `<li>${chapter ? '<time>'+chapter+when+'</time>' : ''}<b>${person.rank} ${person.name}</b><span>${person.team} · ${dutyLabel(person)}</span></li>`;
}

export function rollSection(heading,people,open=false) {
  return people.length ? `<details class="pw-roll" ${open?'open':''}><summary>${heading} · ${people.length}</summary>
    <ul>${people.map(rollLine).join('')}</ul></details>` : '';
}

export function serviceDebrief(campaign) {
  const report = serviceRecord(campaign).reports.at(-1);
  if (!report?.recorded) return '';
  return `<details class="pw-service"><summary>Personnel · ${report.returned} returned · ${report.promoted.length} promoted</summary>
    ${rollSection('Personnel lost',report.lost,true)}
    ${rollSection('Crew unaccounted for',report.missing,true)}
    ${rollSection('Promotions',report.promoted)}
    ${rollSection('First qualifications',report.qualified)}
    ${!report.lost.length && !report.missing.length ? '<p>Everyone returned.</p>' : ''}
  </details>`;
}
