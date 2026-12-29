import { EARTHWORKS, earthworkAt, earthworkPoint, traverse } from './earthworks.js';
import { canEnter } from './garrison.js';

const trenches = EARTHWORKS.filter(w=>w.kind==='trench');
const along = (w,p)=>(p.x-w.x)*w.c+(p.z-w.z)*w.s;
const floor = (w,t)=>earthworkPoint(w,t,traverse(w,t));
const clamp = (n,limit)=>Math.max(-limit,Math.min(limit,n));
const spacing = w=>Math.min(1.43, (w.rx-1)*2/11);
const half = (w,n)=>spacing(w)*(n-1)*.5;
const center = (w,p,n)=>clamp(along(w,p),Math.max(0,w.rx-1-half(w,n)));

// Keep roster indices in order through a turn. Distinct soldiers retain
// their places when a casualty leaves an empty length of duckboard.
export function trenchSpots(w,p,n) {
  const first=center(w,p,n)-half(w,n);
  return Array.from({length:n},(_,i)=>floor(w,first+i*spacing(w)));
}

// Let the pointer catch the raised sandbag lip as well as the floor.
// This tolerance is only for issuing an order. It never grants cover.
export function trenchAtPointer(state,p) {
  if (!(state?.battlefieldVersion>=2) || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  const existing=earthworkAt(p.x,p.z,state);
  if (existing) return existing.kind==='trench' ? existing : null;
  for (const w of trenches) {
    const t=along(w,p);
    if (Math.abs(t)>w.rx) continue;
    const offset=(p.z-w.z)*w.c-(p.x-w.x)*w.s-traverse(w,t);
    if (Math.abs(offset)<=w.rz+1.05) return w;
  }
  return null;
}

export function trenchTeam(u) {
  return u.alive && !u.carrierId && !u.isConvoy && canEnter(u);
}

// Reserve the full width of a roster. Use friendly endpoints only, so a
// hidden enemy cannot be detected by hovering or receiving a denial.
export function trenchPositions(state,w,p,group,projected=null) {
  const taken=[], result=new Map();
  const reserve=(u,point)=>{
    const n=u.soldiers.length;
    taken.push({t:center(w,point,n),r:half(w,n)});
  };
  for (const u of state.units) {
    if (!u.alive || u.isVehicle || u.carrierId || u.faction!==group[0].faction || group.includes(u)) continue;
    const point=(projected?.get(u.id) ?? u.waypoints)?.at(-1) || u;
    if (earthworkAt(point.x,point.z,state)===w) reserve(u,point);
  }
  // Same roster order for a box selection and a sequence of Shift clicks.
  for (const u of state.units) {
    if (!group.includes(u)) continue;
    const n=u.soldiers.length, r=half(w,n), limit=Math.max(0,w.rx-1-r);
    const choices=[center(w,p,n)];
    for (const a of taken) {
      const gap=a.r+r+spacing(w);
      choices.push(a.t-gap,a.t+gap);
    }
    choices.sort((a,b)=>Math.abs(a-along(w,p))-Math.abs(b-along(w,p)));
    const t=choices.find(t=>Math.abs(t)<=limit+1e-6 &&
      taken.every(a=>Math.abs(a.t-t)>=a.r+r+spacing(w)-1e-6));
    if (t===undefined) continue;
    const point=floor(w,t);
    result.set(u.id,point);
    reserve(u,point);
  }
  return result;
}

// Re-use the pathfinder's collision predicate at every bend. A gap in a
// defensive line is open terrain and must still use the ordinary route.
export function trenchTraverse(state,u,start,goal,clear) {
  if (!(state.battlefieldVersion>=2) || !trenchTeam(u)) return null;
  const w=earthworkAt(start.x,start.z,state);
  if (w?.kind!=='trench' || earthworkAt(goal.x,goal.z,state)!==w) return null;
  const from=along(w,start), d=along(w,goal)-from;
  const count=Math.max(1,Math.ceil(Math.abs(d)/2));
  const path=[];
  for (let i=1;i<=count;i++) {
    const p=i===count ? goal : floor(w,from+d*i/count);
    if (!clear(path.at(-1)||start,p)) return null;
    path.push(p);
  }
  return path;
}
