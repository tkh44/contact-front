// Interleaved roster indices keep the two files together in column, at a
// crossing and when they exchange covering and advancing roles.
export const rifleRoles = Object.freeze([
  'leader','mg','at','rifle','rifle','rifle',
  'mg','rifle','rifle','rifle','rifle','rifle'
]);

// One fireteam shoots at a time. Losses reduce its weight of fire, including
// the disproportionate loss of the automatic rifle. The other file still
// fires at its own full strength. A lone survivor cannot double the cadence.
export function rifleBurst(unit, live) {
  const supporting = unit.boundState.active;
  const element = supporting ? unit.boundState.phase ^ 1 : unit.nextElement || 0;
  // Detached files have one gun and one cadence. While bounding, only
  // their stationary half can fire.
  const ready = unit.file && !supporting ? live : live.filter(s => (s.index & 1) === element);
  const team = ready.length ? ready : live;
  const gun = team.find(s=>s.role==='mg');
  const strength = team.reduce((n,s)=>n+(s.injured ? .72 : 1), 0);
  // The commander's first burst goes to the gun. Cycle through the rifles
  // too, keeping each muzzle and tracer rooted at a surviving soldier.
  const volley = Math.floor(unit.sectionBursts / (unit.file ? 1 : 2)) || 0;
  const rotation = gun ? volley-Math.floor(volley/3) : volley;
  const shooter = gun && volley%3===0 ? gun : team[rotation%team.length];
  return {
    shooter, next:(shooter.index & 1)^1,
    damage:(strength+(gun ? 1 : 0))/7,
    pressure:(.60*strength/6+(gun ? .40 : 0)),
    interval: unit.file || supporting || ready.length===live.length || !ready.length ? 1 : .5
  };
}
