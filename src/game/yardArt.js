// Coordinates are local metres, with the open side of a lean-to facing +Z.
// The caller batches every component into the district's existing instances.
export const yards = [
  // left, right, north, south, use
  [-238,-196,-183,-91,'garden'], [-175,-96,-204,-159,'works'],
  [-175,-96,-137,-89,'market'], [-74,-15,-201,-159,'flats'],
  [-74,-15,-137,-89,'flats'], [15,115,-201,-159,'garden'],
  [15,127,-137,-89,'flats'], [132,187,-129,-91,'garden'],
  [-165,-111,124,183,'farm'], [105,199,87,132,'mill'], [-69,-20,89,118,'farm']
];

// Test the complete footprint against the road strip and its end caps. The
// projected half extent keeps long walls parallel to a street close to it.
export function nearRoad(map, x, z, rx, rz, verge = 0) {
  return map.ROAD_SEGMENTS.some(({x1,z1,x2,z2,halfWidth}) => {
    const r = halfWidth + verge;
    if (x+rx+r < Math.min(x1,x2) || x-rx-r > Math.max(x1,x2) ||
        z+rz+r < Math.min(z1,z2) || z-rz-r > Math.max(z1,z2)) return false;
    const dx = x2-x1, dz = z2-z1;
    return Math.abs((x-x1)*dz - (z-z1)*dx) <= r*Math.hypot(dx,dz) + rx*Math.abs(dz) + rz*Math.abs(dx);
  });
}

// One small linear modulation map for painted wood, concrete and sheet metal.
// Its own stream keeps weathering independent of building and tree placement.
export function weatheredPaint(THREE) {
  const n = 64, pixels = new Uint8Array(n*n*4);
  let seed = 883;
  const noise = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296);
  for (let x=0; x<n; x++) {
    const run = noise()**3;
    for (let y=0; y<n; y++) {
      const edge = Math.min(x,y,n-1-x,n-1-y);
      const stain = run*(1-y/n) + Math.max(0,1-edge/5)*noise();
      const value = 239 - 66*stain - noise()*40 + Math.sin(.16*x+.25*y)*9;
      const k = (y*n+x)*4;
      pixels[k] = value;
      pixels[k+1] = value - stain*8;
      pixels[k+2] = value - stain*15;
      pixels[k+3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels,n,n);
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  const material = new THREE.MeshLambertMaterial({map});
  material.addEventListener('dispose', () => map.dispose());
  return material;
}

const sides = [-1,1];
const steel = 0x423f37, soot = 0x332f2a, mortar = 0x938876;
const sheets = [0x6d7674,0x80796b,0x87533d,0x586765,0x645d54];
const boards = [0x624832,0x826446,0x715844,0x584537];

// Low masonry party wall, boarded tool locker and an open work bay. Burnt
// bays retain only the lintel, fractured end wall and a few roof sheets.
export function workshop({beam,roof,pick,random}, burnt, width, depth) {
  const half = width/2-.38, back = depth/2-.4;
  const frame = burnt ? soot : pick(boards);
  const tin = burnt ? 0x49433b : pick(sheets);
  const door = pick([0x53665f,0x70453a,0x46535a,0x74654c]);
  const brick = burnt ? 0x57483d : pick([0x997359,0x98705a,0x887863,0xa69881]);
  const pitch = Math.atan(.18);
  const top = z => 2.64 - z*.18;
  for (const s of sides) {
    beam(0,.16,s*back,half*2,.34,.21,mortar);
    for (const a of [-half,-.8,half]) {
      const broken = burnt && a > 0 && s > 0;
      const h = broken ? 1.14 : top(s*back);
      beam(a,h/2-.09,s*back,.21,h+.22,.22,frame,0,broken ? -.13 : 0);
    }
    const brokenEnd = burnt && s > 0;
    roof(brokenEnd ? -half*.5 : 0,top(s*back)-.06,s*back,brokenEnd ? half+.31 : 2*half+.31,.21,.17,frame);
  }
  const bays = Math.round(width/1.05);
  for (let i=0; i<bays; i++) {
    const u = (i+.5)/bays, a = (u-.5)*width, w = width/bays;
    const h = burnt ? .38 + 2.45*Math.pow(1-u,2) + random()*.42 : 2.91;
    beam(a,h*.5-.06,-back,w-.013,h+.12,.23,brick);
    if (i%2 === 0 || i === bays-1) {
      const gone = burnt && u>.5;
      const b = gone ? -back*.57 : 0;
      roof(a,top(b)-.02,b,.11,.13,gone ? depth*.47 : depth,frame,pitch);
    }
    if (burnt && u>.32) continue;
    const length = Math.hypot(depth,depth*.18);
    const patched = random()<.19;
    roof(a,2.752,0,w-.004,.095,length,patched ? pick(sheets) : tin,pitch);
    roof(a-w*.47,2.817,0,.047,.067,length,steel,pitch);
    for (const rib of [-.235,0,.235]) roof(a+w*rib,2.801,0,.026,.029,length,tin,pitch);
    if (patched) {
      const b = (random()-.5)*depth*.68;
      roof(a,2.831-b*.18,b,w*.85,.03,.48+random()*.64,0x754e3e,pitch);
    }
  }
  for (let i=0; i<6; i++) {
    const b = (i-2.5)*back/3;
    const h = top(b)-.14;
    beam(-half,h/2-.08,b,.18,h+.16,back/3-.01,burnt ? soot : pick(boards));
  }
  if (burnt) {
    // A buckled panel, blackened sleepers and fallen bricks spilling forwards.
    beam(1.12,.36,.31,2.56,.095,2.4,0x554c41,.13,-.09);
    for (let i=0; i<22; i++) {
      const a = (random()-.5)*(width-1.5), b = (random()-.5)*(depth-1);
      beam(a,.17+random()*.23,b,.32+random()*.38,.22,.24,pick([brick,soot,0x805543,0x6c6256]),random(),random());
    }
    for (let i=0; i<4; i++) beam(.6,.4+i*.074,-1+i*.63,half*1.4,.16,.16,soot,0,random()*.25-.125);
    return;
  }
  const locker = half-.8;
  const mid = -half+locker*.5;
  // Paired faded doors, a transom and strap hinges beside the open bay.
  for (const s of sides) {
    const a = mid+s*locker*.235;
    beam(a,1.05,back,locker*.455,1.92,.13,door);
    for (const h of [.48,1.68]) beam(a+s*.21,h,back+.084,.71,.078,.048,steel);
    beam(mid+s*.14,1.04,back+.1,.064,.25,.07,0xb39b6a);
  }
  beam(mid,2.08,back,locker,.115,.19,mortar);
  beam(1.27,1.66,-back+.13,2.67,1.08,.08,mortar);
  beam(1.27,1.66,-back+.19,2.42,.88,.055,0x303838);
  for (const a of [.86,1.68]) beam(a,1.66,-back+.23,.064,.92,.05,frame);
  beam(1.3,.86,-back+.68,3.6,.16,.82,pick(boards));
  for (const a of [-.28,2.88]) beam(a,.44,-back+.68,.13,.87,.66,frame);
  for (let i=0; i<4; i++) beam(half-.63,.21+i*.2,0,.76,.18,2.72+random()*.55,pick(boards));
  roof(0,top(depth/2)+.07,depth/2,width,.15,.12,steel);
  beam(-half,1.04,depth/2,.132,2.28,.13,steel,0,0,true);
  beam(-half,.27,depth/2,.15,.39,.15,steel,-.65,0,true);
}

export function yardUtility({beam,pick}, type) {
  if (type === 'tank') {
    // Horizontal fuel bowser on two concrete saddles. Filler, access ladder,
    // delivery valve and a dark end cap break up the curved silhouette.
    const paint = pick([0x797568,0x6f7a71,0x845039]);
    for (const s of sides) {
      beam(s*1.46,.42,0,.51,1.08,1.95,mortar);
      beam(s*1.46,1.53,0,2.09,.14,2.09,steel,0,Math.PI/2,true);
      beam(s*2.43,1.53,0,1.81,.12,1.81,paint,0,Math.PI/2,true);
    }
    beam(0,1.53,0,2.01,4.8,2.01,paint,0,Math.PI/2,true);
    beam(.66,2.58,0,.65,.24,.65,steel,0,0,true);
    beam(-2.55,1.14,0,.31,.19,.19,steel);
    for (const a of [.3,1.02]) beam(a,1.34,1.06,.066,2.7,.074,steel);
    for (let i=0; i<7; i++) beam(.66,.36+i*.35,1.06,.71,.064,.066,steel);
  } else if (type === 'station') {
    // Ribbed distribution transformer with porcelain bushings and cable rail.
    beam(0,.14,0,3.6,.48,2.36,mortar);
    beam(0,1.21,0,2.5,1.7,1.45,0x55605b);
    beam(0,2.11,0,2.82,.14,1.68,0x404844);
    for (let i=0; i<9; i++) beam((i-4)*.256,1.24,0,.095,1.31,1.84,0x677269);
    for (const a of [-.8,0,.8]) {
      beam(a,2.33,0,.19,.45,.19,steel,0,0,true);
      for (const h of [2.27,2.43]) beam(a,h,0,.32,.09,.32,0xb0a588,0,0,true);
    }
    for (const s of sides) beam(s*1.54,1.66,-.8,.14,3.5,.14,steel);
    beam(0,3.27,-.8,3.54,.13,.15,steel);
  } else {
    // Twin washing lines at the back of the flats, some hooks left empty.
    for (const s of sides) {
      beam(s*3,1.02,0,.13,2.31,.13,steel);
      beam(s*3,2.09,0,.12,.12,1.68,steel);
      beam(0,2.09,s*.7,6,.035,.035,soot);
    }
    for (const [a,b,w,h] of [[-2,.7,1.28,1.39],[-.81,.7,.78,.97],[.44,.7,1.38,1.14],[1.8,-.7,1.4,1.42],[-.6,-.7,1.63,1.23]]) {
      const cloth = pick([0xa6a496,0x898e89,0xb7ad90,0x7a898b,0x856757]);
      beam(a,2.09-h*.5,b+.085,w,h,.047,cloth,-.14);
      beam(a,2.19-h,b+.15,w,.071,.056,0x625f56,-.14);
    }
  }
}
