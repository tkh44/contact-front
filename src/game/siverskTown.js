import { yardLanes } from './siverskLanes.js';
// Siversk's two busy town streets share the road texture. Work in metres so
// the old stop lines, repaired gutters and swept wheel paths stay in register
// when the camera moves. All colour comes from existing terrain samples.
export const townPaving = yardLanes + `
  if (wp.y < -55. && wp.y > -224. && wp.x > -254. && wp.x < 149.) {
    vec3 originalPaving = colCobble;
    vec3 originalAsphalt = colAsphalt;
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
    // Dried clay washed from the garden gates collects in broken bands,
    // with deep, damp seams behind the paving. Leave the middle readable.
    float gravelFan = smoothstep(.31,.68,macroN+.4*wear+.19*(grain-1.));
    float shoulderWear = smoothstep(2.4,5.85,offset+1.33*wear);
    vec3 clay = mix(texMud*1.28,vec3(.198,.134,.069)*grain,.56);
    vec3 moss = mix(vec3(.027,.042,.016)*grain,texForest*.57,.42);
    colCobble = mix(colCobble, mix(moss,clay,gravelFan),
      shoulderWear*(.35+.54*smoothstep(.35,.74,midN+.26*wear)));
    colCobble *= (.70+.49*macroN+.25*wear) * vec3(1.12,1.,.85);
    // Dust and spilled aggregate from the quarry road wash over both lanes.
    float apron = smoothstep(.32,.83,roadDist.x+.24*wear)*(.16+.74*gravelFan);
    float wheelDry = 1.-smoothstep(.08,.84,abs(abs(junctionDist.x-3.72)-1.03+.33*wear));
    colAsphalt = mix(colAsphalt,clay,apron*.74);
    colAsphalt *= .65+.32*midN+.22*wheelDry;
    // The surviving narrow carriageway has been patched with asphalt.
    // Pockets of water join the tar in worn spots along its outside edge.
    float undulation = smoothstep(.12,.78,macroN+.48*wear);
    float patchEdge = offset+.62*wear;
    float patched = smoothstep(.44,.66,macroN+.34*wear+.07*microN)
      *(1.-smoothstep(2.43,4.6,patchEdge));
    float drain = 1.-smoothstep(.15,.65,abs(patchEdge-5.52+.53*undulation));
    float bright = 1.-smoothstep(.04,.19,abs(patchEdge-4.99));
    colCobble = mix(colCobble,colAsphalt*vec3(.68,.71,.76),patched*.83);
    colCobble *= 1.13-(.19+.57*scatter)*drain+.31*bright-.19*channel;
    colCobble = mix(colCobble,vec3(.173,.109,.039)*grain,
      smoothstep(.57,.81,microN+.33*wear)*channel*.74);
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
    // Fade gradually where the old grid gives way to the open highway.
    float district = smoothstep(-224.,-209.,wp.y)*(1.-smoothstep(-77.,-55.,wp.y));
    colAsphalt = mix(originalAsphalt,colAsphalt,district);
    colCobble = mix(originalPaving,colCobble,district);
    paint *= 1.-(1.-smoothstep(.75,3.54,abs(wp.y+88.7)))*(1.-smoothstep(.0,1.,junctionDist.x));
  }
`;

// Crown radius is measured from the actual mesh. A tree may shade a wall,
// but keep the full crown clear of vehicles and out of the house silhouette.
export function matureCrown(map, footprints, radius, tree) {
  if (tree.h <= .21) return;
  const {x,z} = tree;
  let room = 7.7;
  for (const b of footprints) {
    room = Math.min(room, Math.hypot(Math.max(0,Math.abs(b.x-x)-b.rx),
      Math.max(0,Math.abs(b.z-z)-b.rz)) - .42);
  }
  for (const r of map.ROAD_SEGMENTS) {
    const dx=r.x2-r.x1, dz=r.z2-r.z1;
    const t=Math.max(0,Math.min(1,((x-r.x1)*dx+(z-r.z1)*dz)/(dx*dx+dz*dz||1)));
    room=Math.min(room,Math.hypot(x-r.x1-t*dx,z-r.z1-t*dz)-r.halfWidth-.28);
  }
  const gain = Math.min(room/(tree.w*radius),tree.z > 85 ? 1 : 1.95+.35*Math.sin(tree.yaw));
  if (gain <= 0) return;
  tree.w *= gain;
  tree.h = Math.min(1.54,tree.h*(1+.7*(gain-1)));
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

// Intermittent runs on the high-water line and the wider street corners.
// Narrow, swept-up trunks leave room below for gates and outbuildings.
export function riversideGroves(map,plant,random) {
  const clump = (x,z,n) => {
    for(let i=0;i<n;i++) {
      const a=i*2.4+x*.47, d=Math.sqrt(i)*2.56;
      const u=x+d*Math.cos(a), v=z+d*Math.sin(a)*.72;
      if(Math.abs(u)<21 && Math.abs(v)<78) continue;
      if(Math.abs(v-map.getRiverZCenter(u)) < map.getRiverHalfWidth(u)+3.4) continue;
      const tall = i<6;
      plant(u,v,tall ? .74+.31*random() : .12+.08*random(), tall ? .91+.21*random() : .61+.24*random());
    }
  };
  for(const side of [-1,1]) for(const x of [-167,-141,-113,-79,-54,-29,30,57,93,117,145,171]) {
    const cx=x+9*random()-4.5;
    const z=map.getRiverZCenter(cx)+side*(map.getRiverHalfWidth(cx)+4+random()*9);
    const grow=random()>.21;
    if(grow && !(side>0 && (x===93 || x===-79))) clump(cx,z,17);
  }
  for(const [x,z] of [[-161,-91],[-147,-134],[-97,-110],[-95,-135],[-73,-134],
    [-96,-166],[-73,-167],[-18,-138],[-17,-94],[16,-93],[17,-132],[74,-92],
    [100,-92],[63,-136],[53,-165],[110,-155],[-38,96],[27,95]]) clump(x,z,10);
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

// Short iron pedestrian rails on the surviving corner paving. Keep their
// ends behind the kerb and leave a gap across every walk and gate.
export function cornerRails(map,part,open) {
  for(const [cx,cz,sx,sz] of [
      [0,-78,1,-1],[0,-78,-1,-1],[0,-148,-1,1],[0,-148,1,1],
      [-85,-78,-1,-1],[-85,-148,-1,1],[-85,-148,1,-1],[-185,-148,1,1]]) {
    const x=cx+sx*(cx===0?10.35:7.4), z=cz+sz*7.52;
    let commonPost=false;
    for(const dir of [0,1]) {
      const yaw=dir?Math.PI*.5:0;
      const point=i=>[x+(dir?0:i*sx),z+(dir?i*sz:0)];
      const free=(i)=>open(...point(i),.27);
      if(![0,.8,1.6,2.4,3.2].every(free)) continue;
      for(const i of [0,1.6,3.2]) {
        const [a,b]=point(i),h=map.getGroundElevationAt(a,b);
        if(i===0 && commonPost) continue;
        if(i===0) commonPost=true;
        part(a,h+.45,b,.145,1.25,.145,0x303734);
        part(a,h+1.08,b,.215,.14,.215,0xd6ae65);
        part(a,h+.18,b,.32,.28,.32,0x787469);
      }
      for(const i of [.8,2.4]) {
        const [a,b]=point(i),h=map.getGroundElevationAt(a,b);
        for(const y of [.32,.97])part(a,h+y,b,1.53,.091,.09,0x3d4844,yaw);
        for(const roll of [-.41,.41])part(a,h+.64,b,1.48,.053,.052,0x495750,yaw,0,roll);
      }
    }
  }
}

// The old towpath stops at a timber bank. Only isolated
// lengths of the rotting plank revetment remain above the shallows.
export function revetment(map,part,random) {
  for (const [x,bank,n] of [[-36,-1,5],[56,-1,4],[-63,1,7],[28,1,3]]) {
    const strand = x=>map.getRiverZCenter(x)+bank*(map.getRiverHalfWidth(x)+1.18);
    for (let i=0;i<=n;i++) {
      const u=x+2.2*i,v=strand(u);
      const h=i===n || i===0 ? .61 : 1.22+.37*random();
      const lean=(random()-.5)*.29;
      part(u,h*.5-.41,v,.41,h+.98,.41,0x544333,0,lean,0,true);
      if(i===n || (i===4 && n>5)) continue;
      const yaw=Math.atan2(v-strand(u+2.2),2.2);
      const max=i===0||i===n-1?2:3;
      for (let k=0;k<max;k++) {
        part(u+1.1,.06+.29*k,strand(u+1.1)+bank*.17,2.26,.273,.14,
          k===0?0x463832:k===1?0x645341:0x816a4a,yaw,0,random()*.052-.026);
      }
    }
  }
}

// Drift deposits and sedge follow the waterline, independent of the tree belt.
export function strandMargins(map,bank,side,stones,reeds,open) {
  let seed=341+side*19+bank*101;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let a=25;a<143;a+=14+rand()*20) {
    const length=7+rand()*18;
    for(let i=0;i<63;i++) {
      const t=rand();
      const x=side*(a+t*length);
      if(Math.abs(x)>159) continue;
      const offset=-.6+rand()*3.1+Math.sin(t*4.7)*1.9;
      const z=map.getRiverZCenter(x)+bank*(map.getRiverHalfWidth(x)+offset);
      if(!open(x,z)) continue;
      const y=map.getGroundElevationAt(x,z);
      const reed=offset>.36 && rand()<.63;
      const scale=reed ? .73+rand()*.97 : .18+rand()**3*1.04;
      if(y+scale*.27<.06) continue;
      (reed?reeds:stones).push({x,y,z,scale,green:rand()>.24,wet:offset<1});
    }
  }
}

// Ballast at the rail stores, cracked concrete at the bridge workshop.
// Scuff the edges back into the meadow with the existing terrain noise.
export const serviceYards = `
  if (abs(wp.x)>223. && abs(wp.y)<153.) {
    vec2 depot = wp-vec2(-299.,wp.y<0.?-117.:111.);
    vec2 mill = wp-vec2(249.,71.);
    float ballast = max(abs(depot.x)-24.,abs(depot.y)-22.);
    float gravel = min(ballast, max(abs(wp.x+332.)-6.,abs(wp.y)-98.));
    float apron = max(abs(mill.x)-17.,abs(mill.y)-13.);
    vec2 seam = abs(fract((mill+.045*wear)/4.)-.5);
    float joint = smoothstep(.461,.499,max(seam.x,seam.y));
    vec3 hard = mix(texCobble,vec3(.174,.161,.123)*grain,.57)
      *(.77+.38*midN-.44*joint-.26*crack);
    vec3 cinder = mix(texMud*.83,vec3(.122,.111,.092)*grain,.64)
      *(.64+.57*midN+.39*wear);
    float fringe = 5.*wear+6.*macroN-3.;
    float inland = smoothstep(45.,58.,abs(wp.y));
    base = mix(base,cinder,inland*(1.-smoothstep(-7.,5.,gravel+fringe))*.84);
    base = mix(base,hard,inland*(1.-smoothstep(-4.,3.,apron+fringe))*.91);
  }
`;

// All hardware uses the town's existing weathered instances. Reserve the
// whole group before placing its components, even on sloping ground.
export function crossingYards(map,part,reserve,plant,random) {
  const ground=map.getGroundElevationAt;
  const iron=0x413c36, oxide=0x875439, yellow=0xdab364, green=0x63684b;
  const box=(x,z,rx,rz,build)=>{
    if(!reserve(x,z,rx,rz)) return;
    const y=ground(x,z);
    build((u,v,h,w,d,t,c,round=false,tilt=0,roll=0)=>
      part(x+u,y+h,z+v,w,t,d,c,0,tilt,roll,round));
  };
  // Twin stop arms protect the two disconnected ends of line. The reverse
  // faces, signal ladder and counterweight all read from a rotating camera.
  for(const side of [-1,1]) {
    box(-332,side*51,1.9,1.15,p=>{
      p(0,0,.15,1.1,1.12,1.14,0x716755);
      p(0,0,3.7,.31,.31,6.45,0xaea58a,true);
      for(let i=0;i<3;i++)p(0,0,1.08+i*1.45,.324,.324,.65,iron,true);
      for(const a of [-1,1])p(a*.23,-.49,3.32,.062,.062,5.6,iron);
      for(let j=0;j<15;j++)p(0,-.49,.78+j*.365,.51,.062,.07,iron);
      for(const h of [1.48,5.81]) p(0,-.24,h,.49,.65,.11,iron);
      p(.49,.22,6.27,2.68,.11,.48,0xab351c);
      p(1.32,.22,6.27,.36,.128,.49,0xf4e4ba);
      p(-.54,.22,6.27,.51,.27,.62,iron);
      p(-.54,.22,6.27,.29,.29,.31,0x961f12,true,Math.PI/2);
    });
    for (const [x,s] of [[-321,76],[-321,80],[-301,103],[-301,107],[-301,120],[-298,125]]) {
      box(x,side*s,1.68,1.38,p=>{
        for(const a of [-1,1])p(a*1.09,0,-.04,.3,2.7,.46,iron);
        for(let i=0;i<4;i++) for(let j=0;j<7-i;j++){
          const v=(j-3)*.36;
          p(random()*.19-.095,v,.3+i*.235,3.02,.321,.228,
            [0x644738,0x926543,0x705340,0x4a3726][Math.floor(random()*4)]);
        }
      });
    }
    for (const x of [-321,-301]) box(x,side*(x===-321?88:114),1.52,4.3,p=>{
      for(const a of [-3,0,3])p(0,a,-.08,2.92,.38,.56,0x694736);
      for(let i=-4;i<=4;i++){
        p(i*.29,0,.24,.23,8.4,.08,iron);
        p(i*.29,0,.35,.09,8.4,.18,oxide);
        p(i*.29,0,.45,.147,8.4,.08,0x8e7967);
      }
    });
  }
  // Folded pontoon leaves ready for replacement, still lashed to skids.
  for(const [x,z] of [[260,70],[264,70],[260,76],[262,63]]) box(x,z,1.8,2.36,p=>{
    for(const a of [-1,1])p(0,a*1.6,-.1,3.5,.32,.76,0x785133);
    p(0,0,.71,3.05,4.28,.86,green);
    for(const a of [-1,1]){
      p(a*1.36,0,1.17,.17,4.31,.23,iron);
      p(0,a*1.24,.74,3.11,.19,.96,0x373a2c);
      p(a*1.36,1.87,1.17,.18,.41,.24,yellow);
    }
    for(let i=-5;i<=5;i++)p(0,i*.36,1.16,2.5,.11,.041,0x818064);
  });
  // Paired suction pipes with flange rings, intake screens and red gate wheels.
  for(const x of [234,236]) {
    for(let z=47;z<74;z+=3)box(x,z,.82,1.5,p=>{
      const a=ground(x,z-1.5),b=ground(x,z+1.5),dy=b-a;
      const tilt=Math.atan2(3,dy),h=.61+(a+b)/2-ground(x,z);
      p(0,0,h,.81,.81,Math.hypot(3,dy)+.02,0x526366,true,tilt);
      p(0,0,h,.98,.98,.15,oxide,true,tilt);
      p(0,0,(h-.74)/2,1.18,.54,h+.06,0x8d8777);
      if(z===47){
        p(0,-1.21,.31,1.36,.56,1.79,0x736d5e);
        for(let i=-2;i<=2;i++)p(i*.21,-1.5,.43,.135,.05,.87,iron);
      }
      if(z===71)p(0,1.14,.31,1.36,.72,1.71,0x736d5e);
      if(z===68){
        p(0,0,h+.83,.23,.23,1.1,iron,true);
        p(0,0,h+1.39,.87,.87,.095,0xb34225,true);
        p(0,0,h+1.44,.53,.53,.11,iron,true);
      }
    });
  }
  // Isolated willow copses frame the outer landings. Do not plant across
  // existing battle positions or into the full width of the railway.
  for(const [cx,cz] of [[-346,53],[-345,-47],[-276,47],[-254,-52],[-274,111],[-269,-122],
    [-294,-132],[-279,80],[229,63],[254,54],[297,48],[259,-48],[294,-52],[243,-81],
    [230,81],[264,-102],[-295,-49],[-265,-77],[294,72]]){
    for(let j=0;j<28;j++){
      const a=2.4*j,d=2.23*Math.sqrt(j),x=cx+d*Math.cos(a),z=cz+.69*d*Math.sin(a);
      if(Math.abs(x+326)<14 || Math.abs(z-map.getRiverZCenter(x))<map.getRiverHalfWidth(x)+3)continue;
      const tall=j<6;
      plant(x,z,tall ? .65+random()*.42:.13+random()*.07,tall ? .77+random()*.35:.43+random()*.19);
    }
  }
}
