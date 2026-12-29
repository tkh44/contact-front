// Siversk's two busy town streets share the road texture. Work in metres so
// the old stop lines, repaired gutters and swept wheel paths stay in register
// when the camera moves. All colour comes from existing terrain samples.
export const townPaving = `
  if (wp.y < -55. && wp.y > -224. && wp.x > -254. && wp.x < 149.) {
    vec2 junctionDist = abs(vec2(wp.x, min(abs(wp.y+78.),abs(wp.y+148.))));
    // A fragment of the civic square survives under the south shell hole.
    vec2 centre = wp - vec2(-128.,-112.);
    float medallion = length(centre)+.14*wear;
    if (medallion<13.) {
      float border = 1.-smoothstep(.22,.45,min(abs(medallion-10.3),abs(medallion-7.6)));
      float band = smoothstep(7.4,8.,medallion)*(1.-smoothstep(9.9,10.54,medallion));
      // Set small diamond panels in the centre and let the crater spoil
      // wash over them. Preserve the stone grain through the pale inlay.
      vec2 tile = fract(vec2(centre.x+centre.y,centre.x-centre.y)*.196+.01*wear);
      vec2 edge = abs(tile-.5);
      float joint = smoothstep(.426,.49,max(edge.x,edge.y))*(1.-smoothstep(7.3,8.,medallion));
      vec3 mosaic = mix(base,base*vec3(.84,.54,.32),band);
      mosaic = mix(mosaic,base*vec3(1.76,1.53,1.32),max(border,joint*.75));
      base = mix(base,mosaic,smoothstep(.24,.74,midN+.24*microN));
    }
    float crossSt = min(abs(wp.x+85.),abs(wp.x+185.));
    float offset = roadDist.y * 6.7;
    // The centre is dressed with lighter, tight setts. The gutter fills with
    // silt and fallen leaves. Keep a chipped granite edging on its raised lip.
    float channel = smoothstep(4.35,6.36,offset + .32*wear);
    float lipLine = 1.-smoothstep(.08,.27,abs(offset-5.75+.07*wear));
    float scatter = smoothstep(.42,.74,midN+.32*microN);
    float wheel = abs(abs(offset-2.63+.25*wear)-1.02);
    float polish = (1.-smoothstep(.08,.74,wheel))*(.63+.24*macroN);
    vec3 limestone = vec3(.188,.158,.118)*grain;
    colCobble = mix(colCobble,limestone,.16+.26*polish);
    colCobble = mix(colCobble,mix(texMud*.68,texForest*.75,scatter),channel*.67);
    colCobble *= 1.05-.46*channel+.13*polish;
    colCobble = mix(colCobble,limestone,lipLine*(.19+.57*scatter));
    // Traffic arcs round the corner of the market into the high street.
    vec2 bend = vec2(min(junctionDist.x,crossSt),junctionDist.y);
    float curve = length(bend-vec2(12.5));
    float turnTracks = abs(abs(curve-10.)-1.03);
    float turn = (.26+.63*scatter)*(1.-smoothstep(.1,.71,turnTracks+.43*wear))*
      (1.-smoothstep(10.5,15.,max(bend.x,bend.y)));
    colCobble *= 1.-.35*turn;
    colAsphalt *= 1.-.34*turn;
    // The riverfront crossing is set back on the town side of the highway.
    float stripe = 1.-smoothstep(.27,.36,abs(fract(wp.x*.87)-.5));
    float zebra = stripe*(1.-smoothstep(1.19,1.39,abs(wp.y+88.7)))*(1.-smoothstep(6.3,6.54,junctionDist.x));
    float stopBar = (1.-smoothstep(.09,.26,abs(junctionDist.x-10.75)))*step(0.,wp.x*(wp.y+78.))*
      (1.-smoothstep(4.73,5.27,junctionDist.y))*(1.-smoothstep(6.,7.,abs(wp.y+78.)));
    float wornPaint = (.12+.58*scatter)*(1.-.74*tarPatch-.16*pothole);
    colCobble = mix(colCobble,vec3(.49,.44,.33),stopBar*wornPaint);
    colAsphalt = mix(colAsphalt,vec3(.52,.47,.36),zebra*wornPaint);
    paint *= 1.-(1.-smoothstep(.75,3.54,abs(wp.y+88.7)))*(1.-smoothstep(.0,1.,junctionDist.x));
  }
`;

// Crown radius is measured from the actual mesh. A tree may shade a wall,
// but keep the full crown clear of vehicles and out of the house silhouette.
export function matureCrown(map, footprints, radius, tree) {
  if (tree.h <= .21) return;
  const {x,z} = tree;
  let room = 6.4;
  for (const b of footprints) {
    room = Math.min(room, Math.hypot(Math.max(0,Math.abs(b.x-x)-b.rx),
      Math.max(0,Math.abs(b.z-z)-b.rz)) - .42);
  }
  for (const r of map.ROAD_SEGMENTS) {
    const dx=r.x2-r.x1, dz=r.z2-r.z1;
    const t=Math.max(0,Math.min(1,((x-r.x1)*dx+(z-r.z1)*dz)/(dx*dx+dz*dz||1)));
    room=Math.min(room,Math.hypot(x-r.x1-t*dx,z-r.z1-t*dz)-r.halfWidth-.28);
  }
  const gain = Math.min(room/(tree.w*radius),tree.z > 0 ? 1 : 1.5+.29*Math.sin(tree.yaw));
  if (gain <= 0) return;
  tree.w *= gain;
  tree.h *= 1+.68*(gain-1);
}

// Plant in loose runs with openings at street corners. The caller tests the
// same gates, paths and concrete footprints used to place the street furniture.
export function plantTownMargins(plant,random) {
  for (const [x,z,length,vertical] of [
    [-221,-87.8,27],[-171,-87.8,73],[-72,-87.8,57],[16,-87.8,100],
    [-172,-138.3,76],[-74,-138.3,58],[17,-138.3,78],
    [-176,-157.8,78],[-72,-157.8,56],[16,-157.8,80],
    [-94.5,-198,35,true],[-75.7,-201,39,true],[-94.5,-135,41,true],[-75.7,-136,42,true],
    [-12.6,-134,39,true],[12.6,-135,40,true],[-13.7,-192,33,true],[13.7,-194,35,true]
  ]) {
    for(let i=0; i<length; i+=1.13+random()*.4) {
      const d=random()*.73-.35;
      const a=x+(vertical?d:i),b=z+(vertical?i:d);
      if(random()<.12) plant(a,b,.63+random()*.32,.83+random()*.22);
      else if(random()<.89) plant(a,b,.12+random()*.08,.41+random()*.23);
    }
  }

  // A broken belt of riverside gardens, deliberately stopping short of
  // the open bridge approach and the trench lips on either side.
  for(const [cx,cz] of [[-149,-64],[-123,-58],[-89,-60],[-59,-52],[-40,-63],
      [-26,-65],[23,-57],[49,-63],[74,-55],[98,-58],[134,-55],
      [-63,54],[-45,61],[-26,57],[28,60],[53,63]]) {
    for(let i=0;i<29;i++) {
      const theta=i*2.4, dist=2.35*Math.sqrt(i);
      const x=cx+Math.sin(theta)*dist, z=cz+Math.cos(theta)*dist*.65;
      if(Math.abs(x)<21 || Math.abs(z)<45 || nearTowpath(x,z,1.2)) continue;
      if(i<10) plant(x,z,.61+random()*.42,.74+random()*.38);
      else plant(x,z,.13+random()*.075,.48+random()*.26);
    }
  }
}

// Four battered wing walls spread the narrow end piers into the banks.
// Negative yaw turns local +X towards +Z. The highest coping sits beside
// the parapet and descends to the low waterline.
export function bridgeWings(part,random) {
  const stones = [0x807968,0x928972,0x756e62,0x706c61,0x807764,0x817d71];
  const pick = () => stones[Math.floor(random()*stones.length)];
  for (const bank of [-1,1]) for (const side of [-1,1]) {
    const yaw=bank*side*.36;
    const put=(u,y,w,h,d,c,v=0,roll=0) => part(
      side*(10.39+.936*u+.352*v),y,bank*(44.4-.352*u+.936*v),w,h,d,c,yaw,0,roll);
    // Connect below the deck so all raised masonry clears its 20 m envelope.
    part(side*9.89,1.57,bank*44.4,1.53,5.4,1.35,0x655f53);
    for(let bay=0;bay<7;bay++) {
      const u=bay*1.52+.76;
      const cap=4.49-bay*.59;
      // Recessed core in the joints between rough split-stone courses.
      put(u,(cap-.91)*.5,1.52,cap+.91,1.18,0x494740);
      for(let row=0;row<9-bay;row++) {
        put(u,cap-row*.59-.30,1.49,.563,1.34+random()*.12,pick());
      }
      // Continuous stone coping above a darker, recessed drip course.
      const slope = -side*Math.atan2(.59,1.52);
      put(u,cap+.045,1.63,.58,1.53,0x5e5a50,0,slope);
      put(u,cap+.46,1.614,.23,1.72,pick(),0,slope);
    }
    // The old black-and-yellow marker still stands on the first cap.
    put(.61,5.18,.48,.42,.62,0x5e5a52);
    put(.61,5.43,.125,.25,.14,0x494945,.112);
    put(.61,6.07,.67,1.21,.086,0x2e302e,.112);
    for (const face of [.161,.063]) for(let i=0;i<3;i++){
      put(.61,5.72+i*.35,.64,.142,.019,0xdeaf4f,face,side*.38);
    }
  }
}

// Place facing stone at the foot of each wall in the same spatial batches
// and wet/dry palette as the rest of the bank. No riverbed or path edits.
export function abutmentStone(map,stones,side,bank) {
  let seed=3425+bank*9+side*3;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<132;i++) {
    const t=rand(), x=side*(11.4+16*t);
    const strand=map.getRiverZCenter(x)+bank*map.getRiverHalfWidth(x);
    const z=strand+bank*(rand()*6.8-1.2);
    const scale=(1.25-.82*t)*(.35+rand()*.87);
    const y=map.getGroundElevationAt(x,z);
    if(y+scale*.20<.01) continue;
    stones.push({x,y,z,scale,wet:y<.22});
  }
}

// Keep the shoulders of the riverside path free of new planting.
export const towpath = [
  [-105,-78,-98,-63,1.48],[-98,-63,-69,-64,1.45],
  [-69,-64,-37,-52,1.52],[-37,-52,-20,-51,1.44],
  [-20,-51,-8,-58,2.15],[8,-57,21,-49,1.91],
  [21,-49,48,-48,1.38],[48,-48,62,-62,1.31],[62,-62,65,-78,1.46]
];

export function nearTowpath(x,z,pad) {
  return towpath.some(([ax,az,bx,bz,w])=>{
    const dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    return (x-ax-t*dx)**2+(z-az-t*dz)**2 < (w+pad)**2;
  });
}
