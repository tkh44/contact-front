// Authored, permanently cut into the terrain. The same profile locates the
// squad, sculpts the ground mesh and positions every plank and bag on its lip.
import { isOrchard, isAxle, isLaurelGate } from './scenario.js';
import { earthworkList as laurelGateEarthworks } from './laurelGateData.js';

const trench=(x,z,rx,yaw)=>({kind:'trench',x,z,rx,rz:1.65,yaw,cover:.78});
const crater=(x,z,rx,yaw)=>({kind:'crater',x,z,rx,rz:rx*.86,yaw,cover:.60});

// A half-turn preserves First Light's equal approaches to all three flags.
const vale = [
  trench(-32,44,10.4,-.16), trench(-90,83,11,.15),
  trench(30,66,11.4,-.18), trench(-138,133,10,.13),
  trench(173,18,12.5,.23),
  crater(-22,32,3.35,.56), crater(-50,61,4.2,-.37),
  crater(-34,73,3.2,.28), crater(18,46,4.5,-.71),
  crater(35,54,3,.42), crater(49,75,3.6,-.62),
  crater(-98,52,4.7,.25), crater(-77,69,3.6,.72),
  crater(-133,91,3.7,-.4), crater(-84,124,4.6,.23),
  crater(-23,122,4.1,.45), crater(-71,144,3.2,-.9),
  crater(-181,19,5.1,-.23), crater(74,138,4.4,.54)
];
// Shallow cuts alongside the farm tracks. Unlike fighting trenches these
// have a gradual grass bank, no timber lining and only partial protection.
const ditch=(x,z,rx,yaw)=>({kind:'ditch',x,z,rx,rz:1.56,yaw,cover:.38});
const span = [
  trench(-25,-106,10,.09), trench(36,-55,11.2,.18),
  trench(31,88,12,-.16), trench(-61,61,12,.21),
  trench(-106,-124,11,-.26), trench(138,94,10.5,-.06),
  trench(-292,69,10.5,-.25), trench(-292,-66,10.5,.18),
  // A staggered stop line covers the railway approaches. The gaps give
  // armored patrols a route to the ramps and infantry a covered advance.
  trench(-274, 59, 8, -.12), trench(-272, -59, 9, .23),
  trench(-180, 82, 9, .35), trench(-158, 89, 12, .16),
  trench(252, -69, 12, -.14), trench(231, -66, 9, -.09),
  trench(304, 59, 11, .12), trench(329, 57, 12, -.2),
  crater(-272, 94, 4.4, .27), crater(-286, 84, 4.2, -.32),
  crater(-262, -106, 3.7, .61), crater(-277, -131, 4.8, -.41),
  crater(288, 81, 3.3, .33), crater(255, -86, 3.7, .52),
  crater(213, 81, 4.4, -.32), crater(207, 99, 3.65, .12),
  trench(224,-88,12,.32), trench(-200,77,12,.09),
  crater(-28,-58,3.6,.62), crater(16,-106,3.5,.51),
  crater(55,-95,4.4,-.31), crater(-71,-129,4,-.7),
  crater(-127,-108,4.9,.72), crater(-145,-124,3.8,.15),
  crater(-27,56,4.2,-.23), crater(28,63,3.4,-.25),
  crater(-29,108,4.7,.56), crater(48,122,5.2,.43),
  crater(34,130,3.2,.6), crater(110,109,4,.91),
  crater(165,99,4.4,-.44), crater(179,96,3.6,.34),
  crater(-325,60,3.65,.34), crater(-296,98,4.8,-.25),
  crater(-328,-61,3.7,.41), crater(-253,-77,4.3,.3),
  crater(181,-114,4.6,-.52), crater(292,-88,4,.17),
  crater(-168,118,5,.42), crater(-139,94,3.8,-.71),
  ditch(-299,144,16,1.54), ditch(-299,-196,11.5,1.60),
  ditch(290,-113,11.5,1.56), ditch(293,202,13,1.48)
];

// Broken Axle. Broken defensive lines cover the road shoulders and the
// outer approaches. The central lane stays open for three freight vehicles.
const axle = [
  trench(-22,90,10.8,-.1), trench(42,98,10.3,0.17),
  trench(-97,45,11,-0.25), trench(86,45,11,0.16),
  trench(-129,-86,12,-0.08), trench(-243,-195,10.4,-0.55),
  trench(149,-108,11,0.24), trench(276,-150,11,0.48),
  trench(-278,-226,10,0.75), trench(319,-194,10,-0.65),
  crater(-35,111,4.5,0.7), crater(-16,136,5.3,-0.1),
  crater(29,141,3.4,0.4), crater(50,134,4.4,0.8),
  crater(-42,155,3,-0.8), crater(-25,31,3.6,0.21),
  crater(40,50,3.6,-0.72), crater(-55,79,4.5,0.31),
  crater(59,74,3.7,0.63), crater(-31,1,3.3,-0.81),
  crater(-122,77,5.5,-0.64), crater(-87,83,3.1,0.56),
  crater(110,59,4.9,-0.89), crater(-74,-10,3.9,0.33),
  crater(-107,7,4.3,0.9), crater(-151,-19,5.4,-0.2),
  crater(-146,-103,4.3,0.12), crater(-196,-119,3.2,-0.7),
  crater(-241,-104,4.5,-0.89), crater(-199,-167,4.2,0.55),
  crater(-261,-200,3.6,0.43), crater(-280,-174,5.3,0.76),
  crater(-326,-191,4.5,-0.37), crater(-346,-225,3.7,0.63),
  crater(-368,-259,4.3,0.67), crater(-266,-240,3.8,-0.7),
  crater(76,26,4,0.36), crater(121,5,5.3,-0.32),
  crater(117,-62,3.3,0.53), crater(163,-31,4.2,-0.75),
  crater(203,-58,3.8,0.51), crater(124,-115,5.3,0.56),
  crater(174,-129,4.6,0.32), crater(244,-94,4.1,-0.45),
  crater(258,-185,3.7,-0.63), crater(326,-175,5.1,0.7),
  crater(277,-208,4.2,-0.64), crater(299,-256,4.1,0.7),
  crater(336,-189,3.1,0.7), crater(206,14,3.7,0.2),
  crater(-24,-117,4.4,0.3), crater(29,-63,5.1,-0.4),
  crater(-115,-183,4.2,-0.64),
];

const bins=new Map();
const key=(x,z)=>Math.floor(x/24)+64*Math.floor(z/24);
const workList=isLaurelGate ? laurelGateEarthworks : isAxle ? axle : isOrchard ? vale.flatMap(w=>[w,{...w,x:-w.x,z:-w.z,yaw:w.yaw+Math.PI}]) : span;
export const EARTHWORKS=Object.freeze(workList.map((w,i)=>{
  const c=Math.cos(w.yaw),s=Math.sin(w.yaw);
  // Index the whole slope plus one terrain cell so local subdivision can
  // run before fine vertices exist. Most map queries never enter a bin.
  const extent=w.kind!=='crater'?w.rx+13:w.rx*2+8;
  const work=Object.freeze({...w,c,s,id:'earthwork_'+i});
  for(let ix=Math.floor((w.x-extent)/24);ix<=Math.floor((w.x+extent)/24);ix++)
    for(let iz=Math.floor((w.z-extent)/24);iz<=Math.floor((w.z+extent)/24);iz++){
      const id=ix+iz*64;
      if (!bins.has(id)) bins.set(id,[]);
      bins.get(id).push(work);
    }
  return work;
}));

function ease(a,b,n) {
  const f=Math.min(1,Math.max(0,(n-a)/(b-a)));
  return f*f*(3-2*f);
}

// A broken traverse with two short return walls, measured in local metres.
export function traverse(w,x) {
  if (w.kind==='ditch') return .24*Math.sin(x*.26)+.11*Math.sin(x*.63);
  if (w.bays) {
    // Alternate bays at 9 m intervals with a 4 m return wall.
    const t=(x+w.rx)%18;
    return 1.48*(ease(2,6,t)-ease(11,15,t))-.74;
  }
  const t=x/w.rx;
  return 1.55*(ease(-.68,-.46,t)-1)+1.35*ease(.18,.38,t)-1.05*ease(.72,.96,t);
}
export function earthworkPoint(w,x,z) {
  return {x:w.x+w.c*x-w.s*z,z:w.z+w.s*x+w.c*z};
}

// A value of 1 is the boundary of playable cover, inside the raised rim.
function profile(w,x,z) {
  const dx=x-w.x,dz=z-w.z;
  const along=dx*w.c+dz*w.s, across=dz*w.c-dx*w.s;
  if (w.kind!=='crater') {
    const end=Math.max(0,Math.abs(along)-w.rx+w.rz);
    const side=across-traverse(w,along);
    return Math.sqrt(end*end+side*side)/w.rz;
  }
  const u=along/w.rx, v=across/w.rz, d=u*u+v*v;
  if (d>4) return 3;
  const angle=Math.atan2(v,u);
  return Math.sqrt(d)*(1+.052*Math.sin(3*angle+.6)+.035*Math.cos(7*angle)+.021*Math.sin(11*angle));
}

// Replays before the drainage pass must sample the old ground, even when
// played alongside a new match. No process-wide terrain version switch.
export function workAvailable(w,state) {
  return w.kind!=='ditch' || state?.combatVersion!==1;
}

export function earthworkAt(x,z,state) {
  const nearby=bins.get(key(x,z));
  if (nearby) for(const w of nearby) if (workAvailable(w,state) && profile(w,x,z)<=1) return w;
  return null;
}

// Leave the lip clear of procedural trees, hedges, poles and fence rails.
export function nearEarthwork(x,z,margin=0) {
  const nearby=bins.get(key(x,z));
  if (nearby) for(const w of nearby) {
    const along=Math.abs((x-w.x)*w.c+(z-w.z)*w.s);
    const across=Math.abs((z-w.z)*w.c-(x-w.x)*w.s);
    if (w.kind!=='crater' ? along<=w.rx+3+margin && across<=6+margin :
        along<=w.rx*1.95+margin && across<=w.rz*1.95+margin) return true;
  }
  return false;
}

export function earthworkSpots(w, size=8) {
  if (w.bays) {
    const count=Math.floor((w.rx-1.7)/1.62);
    return Array.from({length:count*2+1},(_,i)=>{
      const x=(i-count)*1.62;
      return earthworkPoint(w,x,traverse(w,x));
    });
  }
  if (size>8) {
    if (w.kind!=='crater') return Array.from({length:size},(_,i)=>{
      const x=(i/(size-1)-.5)*1.72*w.rx;
      return earthworkPoint(w,x,traverse(w,x)+(i%2?.13:-.13));
    });
    // A second inner ring keeps larger sections below the crater lip.
    return Array.from({length:size},(_,i)=>{
      const r=i<9?.78:.27, a=i<9 ? i*Math.PI*8/9 : (i-9)*Math.PI*2/3+.31;
      return earthworkPoint(w,w.rx*r*Math.cos(a),w.rz*r*Math.sin(a));
    });
  }
  if (w.kind!=='crater') return [0,-.26,.26,-.52,.52,-.78,.78,.91].map(t=>{
    const x=t*w.rx;
    return earthworkPoint(w,x,traverse(w,x));
  });
  return Array.from({length:8},(_,i)=>{
    const angle=i*Math.PI*6/7;
    return i===7 ? {x:w.x,z:w.z} : earthworkPoint(w,w.rx*.66*Math.cos(angle),w.rz*.66*Math.sin(angle));
  });
}

// Optional channels are written only while constructing the terrain. Live
// movement, projectile and camera queries need just the signed displacement.
export function excavation(x,z,channels,offset=0,state) {
  const nearby=bins.get(key(x,z));
  if (!nearby) return 0;
  let height=0,weight=0;
  for(const w of nearby) {
    if (!workAvailable(w,state)) continue;
    const d=profile(w,x,z),cut=w.kind!=='crater';
    if (d>=(cut?2.54:1.77)) continue;
    const soil=1-ease(cut?1.54:1.12,cut?2.54:1.77,d);
    if (soil<=weight) continue;
    const rough=.54*Math.sin(x*2.3+z*1.7)+.46*Math.cos(z*4.7-x*1.31);
    const deck=cut?ease(.62,1.38,d):ease(.15,1.17,d);
    const crest=cut?ease(.99,1.48,d):ease(.84,1.24,d);
    const slope=cut?1-ease(1.48,2.47,d):1-ease(1.24,1.73,d);
    const rim=crest*slope;
    height=-(1-deck)*(cut?.88:Math.min(1.08,w.rx*.222)) +
      rim*((cut?.43:.36)+.13*rough) + .034*rough*soil;
    if (w.kind==='ditch') {
      height=-.61*(1-ease(.29,1.48,d))+.098*rim+.024*rough*soil;
    }
    weight=soil;
    if (channels) {
      channels[offset]=w.kind==='ditch'?soil*(1-.71*deck):soil;
      channels[offset+1]=deck*.67+rim*.33;
    }
  }
  return height;
}
