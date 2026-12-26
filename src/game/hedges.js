// One immutable planting plan per map. Only the renderer needs Three. A gap in
// this plan is a gap in both the silhouette and the infantry's line of cover.
import { mapId } from './scenario.js';
import { parcels } from './farmland.js';
import { nearEarthwork } from './earthworks.js';
import { isInsideBuilding } from './buildingFootprint.js';
import { INITIAL_BUILDINGS, INITIAL_PROPS, ROAD_SEGMENTS, MAP_BOUNDS,
  getRiverZCenter, getRiverHalfWidth, getTerrainTypeAt } from './mapData.js';

const siversk = mapId === 'siversk';
// Include non-driveable work lanes from the road mask as planting gaps.
const roads = (siversk ? ROAD_SEGMENTS.concat([
  { x1:-143, z1:158, x2:-143, z2:199, halfWidth:2.6 },
  { x1:-143, z1:199, x2:-153, z2:235, halfWidth:2.6 },
  { x1:165, z1:137, x2:165, z2:113, halfWidth:2.6 }
]) : ROAD_SEGMENTS).map(r => {
  const dx = r.x2 - r.x1, dz = r.z2 - r.z1;
  return { ...r, dx, dz, inv: 1 / (dx*dx + dz*dz || 1) };
});

// Reserve the whole shoulder, including the rounded ends of tracks. Checking
// only terrain at the trunk would put half a crown over a lane or a doorstep.
export function clearPlantingSite(x, z, pad) {
  if (Math.abs(x) > MAP_BOUNDS.maxX-pad || Math.abs(z) > MAP_BOUNDS.maxZ-pad ||
      nearEarthwork(x,z,pad)) return false;
  if (siversk) {
    const az = Math.abs(z);
    if (Math.abs(z-getRiverZCenter(x)) < getRiverHalfWidth(x)+4+pad) return false;
    if (az < 87 && (Math.abs(x) < 17+pad || Math.abs(x+312) < 15+pad || Math.abs(x-276) < 16+pad)) return false;
    // Birch Lane's working yard and the derelict railway embankments.
    if (x > -164-pad && x < -113+pad && z > 136-pad && z < 181+pad) return false;
    if (Math.abs(x+326) < 3.5+pad && az < 198+pad) return false;
    // Assembly areas, gun crews and the two canvas supply dumps.
    if (az > 198 && az < 267 && Math.abs(x) < 55+pad) return false;
    if (az > 209 && az < 232 && (Math.abs(x+300) < 17+pad ||
        Math.abs(x-149) < 10+pad || Math.abs(x+84) < 8+pad)) return false;
  }
  for (const r of roads) {
    const dx = x-r.x1, dz = z-r.z1;
    const t = Math.max(0, Math.min(1, (dx*r.dx+dz*r.dz)*r.inv));
    if ((dx-t*r.dx)**2 + (dz-t*r.dz)**2 < (r.halfWidth+pad)**2) return false;
  }
  for (const b of INITIAL_BUILDINGS) {
    if (isInsideBuilding(b,x,z,pad+3.5)) return false;
  }
  for (const p of INITIAL_PROPS) {
    if ((x-p.x)**2 + (z-p.z)**2 < (p.radius+pad+1)**2) return false;
  }
  const terrain = getTerrainTypeAt(x,z);
  return terrain === 'field' || terrain === 'forest' || terrain === 'urban';
}

const bins = new Map();
const empty = [];
const bin = x => Math.floor(x/16);
const key = (i,j) => i + 64*j;
export const hedgePlants = [];

// Index each stool out to the search radius plus the distance to its lee.
// A query only reads one existing bucket, even for an empty patch of ground.
export function nearbyHedges(x,z) {
  return bins.get(key(bin(x),bin(z))) || empty;
}

export function hedgeAt(x,z,pad=0) {
  const list = nearbyHedges(x,z);
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    if ((x-h.x)**2 + (z-h.z)**2 < (h.radius+pad)**2) return true;
  }
  return false;
}

function plant(x,z,nx,nz,radius,height,tone) {
  if (!clearPlantingSite(x,z,2.75) || getTerrainTypeAt(x,z) !== 'field' || hedgeAt(x,z,.35)) return;
  const h = { x,z,nx,nz,radius,height,tone, lee: radius+.48 };
  hedgePlants.push(h);
  for (let i=bin(x-12); i<=bin(x+12); i++) {
    for (let j=bin(z-12); j<=bin(z+12); j++) {
      const id = key(i,j);
      if (!bins.has(id)) bins.set(id,[]);
      bins.get(id).push(h);
    }
  }
}

// A separate stream per boundary keeps gates in place when a neighbouring
// building moves. The bank meanders slowly, individual stems drift less.
function boundary(cx,cz,nx,nz,length,seed) {
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
  const phase = random()*6.28;
  let t = -length/2 + 2 + random()*5;
  while (t < length/2-4) {
    const end = Math.min(length/2-2, t+12+random()*26);
    const tone = Math.floor(random()*6);
    const vigor = .85 + .32*random();
    for (; t < end; t += 1.78 + random()*.26) {
      const drift = .61*Math.sin(t*.18+phase) + .28*Math.sin(t*.42) + .36*(random()-.5);
      const radius = .96 + .38*random();
      const height = vigor * (1.45 + .68*random() + .23*Math.sin(t*.64+phase));
      plant(cx+nx*drift-nz*t, cz+nz*drift+nx*t, nx,nz,radius,height,tone);
    }
    t += 5 + random()*8;
  }
}

for (let i=0; i<parcels.length; i++) {
  const [x,z,w,d,a] = parcels[i];
  const c = Math.cos(a), s = Math.sin(a);
  for (let edge=0; edge<4; edge++) {
    const seed = 23819 + 31337*i + 7919*edge;
    // Leave occasional open headlands for machinery and long sightlines.
    if ((i*7 + edge*3)%11 < 2) continue;
    const sign = edge%2 ? -1 : 1;
    const nx = sign*(edge<2 ? c : -s), nz = sign*(edge<2 ? s : c);
    const offset = (edge<2 ? w : d)*.5 + 1.65;
    boundary(x+nx*offset,z+nz*offset,nx,nz,edge<2 ? d : w,seed);
  }
}

if (siversk) {
  // Broken banks below the town gardens, along the ridge and around the
  // mill paddocks. Do not run a continuous screen parallel to the river.
  for (const [x,z,length,angle] of [
    [-157,-57,74,.06],[-64,-55,47,-.11],[85,-57,80,.05],
    [-244,-133,47,1.45],[125,-121,66,-.28],[188,-80,76,.17],
    [232,-67,37,-.16],[356,-65,84,.23],[418,-155,74,1.34],
    [-272,83,46,-.36],[-205,130,52,1.36],[121,81,41,-.08],
    [192,80,48,.17],[215,110,48,1.45],[255,166,62,.11],[335,113,54,1.31]
  ]) boundary(x,z,Math.sin(angle),-Math.cos(angle),length,8319+x*373+z);
}

// At corners and beside parallel banks, keep both possible firing lines
// outside the neighbouring bushes. These flags never change during a match.
for (const h of hedgePlants) {
  const dx = h.nx*h.lee, dz = h.nz*h.lee;
  h.positive = !hedgeAt(h.x+dx,h.z+dz,.32);
  h.negative = !hedgeAt(h.x-dx,h.z-dz,.32);
}

// Use the same living fraction as squad cover. A tank, a passing formation
// or a single rifleman in a gap cannot conceal the entire unit.
export function hedgeConcealment(unit) {
  if (unit.isVehicle || unit.carrierId || !unit.soldiers) return 0;
  let alive = 0, hidden = 0;
  for (let i=0; i<unit.soldiers.length; i++) {
    const s = unit.soldiers[i];
    if (!s.alive) continue;
    alive++;
    if (s.inMicroCover && s.coverKind === 'hedgerow') hidden++;
  }
  return hidden ? .30*hidden/alive : 0;
}
