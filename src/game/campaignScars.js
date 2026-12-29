// Only positions and canonical radii cross the overnight boundary. Runtime IDs,
// mutable cover values and animation state belong to the new battle.
export const craterLimit = 96;
function validHole(c) {
  return c && Number.isFinite(c.x) && Math.abs(c.x)<=480 &&
    Number.isFinite(c.z) && Math.abs(c.z)<=320 &&
    [1.35,1.85,2.65,2.9,4.4].includes(c.radius);
}

export function survivingHoles(holes=[]) {
  return holes.filter(validHole).slice(-craterLimit).map(({x,z,radius})=>({x,z,radius}));
}

export function validHoles(c) {
  return c.craters===undefined || (c.chapter===4 && Array.isArray(c.craters) &&
    c.craters.length<=craterLimit && c.craters.every(validHole));
}
