import { fieldPosts, postCover } from './laurelFieldworks.js';

// Bay, damaged slope, depth of tear, replacement canvas.
const flies = {
  relay:   [0,  1, .65, 0x89805a],
  aid:     [3, -1, .34, 0x92886d],
  battery: [1,  1, .96, 0x524f39],
  depot:   [0, -1, .49, 0xa08c60],
  picket:  [3,  1, .82, 0x797354]
};

// Share the town's static geometry buffers. A cell is filled independently so
// the stepped retaining courses sit on the slope, even along the ridge road.
export function dressFieldPosts({frame, ground, beam, box, post, random}) {
  const wire = 0x554f44, rail = 0x867966, edge = 0x454539;
  const canvas = [0xbda67b, 0xc3ac85, 0xa99876, 0xb4a383];
  const fill = [0x715239, 0x876849, 0x654c38, 0x795b40];
  const baskets = postCover.filter(([kind]) => kind === 'gabion');
  for (const [,x,z,rot] of baskets) {
    const at = frame(x,z,-rot);
    for (let i=0;i<4;i++) {
      const u = (i-1.5)*1.25;
      const y = ground(at(u,0,0));
      // A five-metre section can join another in the middle of a run.
      const next = at(Math.sign(u)*5,0,0);
      const exposed = (i===0 || i===3) && !baskets.some(([,bx,bz,r]) =>
        r===rot && Math.hypot(next.x-bx,next.z-bz)<.01);
      const wear = random();
      const dent = exposed && wear<.72 ? .13+.29*wear : 0;
      const h = y+1.25+wear*.19-dent;
      box(at(u,(y+h-.28)/2,0),1.238,h-y+.28,1.22,canvas[Math.floor(random()*4)],-rot);
      // Exposed fill and the folded fabric cuff are visible from above.
      box(at(u,h+.015,0),1.14,.07,1.13,fill[Math.floor(wear*4)],-rot);
      for (let j=0;j<6;j++)
        box(at(u+(random()-.5)*.76,h+.046,(random()-.5)*.76),
          .12+random()*.29,.06+random()*.18,.12+wear*.16,j%2?0x82674b:0x987e5d,random());
      for (const sign of [-1,1]) {
        const v = sign*.615;
        const cuff = h-.05+random()*.04;
        if (dent) {
          const end = Math.sign(u);
          const kink = at(u+end*.22,h-.04,v);
          beam(at(u-end*.62,h+dent*.61,v),kink,.053,rail);
          beam(kink,at(u+end*.62,h-dent*.54,v),.053,rail);
          box(at(u-end*.17,cuff,sign*.57),.88,.15,.092,0xcfb891,-rot);
        } else {
          box(at(u,h-.016,v),1.25,.073,.049,rail,-rot);
          box(at(u,cuff,sign*.57),1.22,.15,.092,0xcfb891,-rot);
        }
        // Shadowed welds and two heavier binding wires over the fine lattice.
        for (let j=0;j<=6;j++) {
          const a = u-.616+j*.204;
          box(at(a,h-.76,v),j%6 ? .013 : .037,1.55,.017,wire,-rot);
        }
        for (let j=1;j<=7;j++)
          box(at(u,h-.19*j,sign*.622),1.23,j%3 ? .014 : .028,.016,wire,-rot);
      }
      if (i===0 || i===3) {
        const a = u+Math.sign(u)*.623;
        for (let j=1;j<=7;j++) box(at(a,h-.19*j,0),.026,.02,1.22,wire,-rot);
        for (let j=-2;j<=2;j++) box(at(a,h-.75,j*.21),.025,1.5,.018,wire,-rot);
      }
    }
  }

  for (const site of fieldPosts) {
    const {x,z,yaw,role} = site;
    const at = frame(x,z,yaw);
    const y = ground(at(3,0,-3));
    const roof = role==='aid' ? 0xb4ac93 : role==='depot' ? 0x847452 : 0x686c4b;
    const [tornBay, tornSide, depth, patch] = flies[role];
    // A supply fly with an exposed ridge pole. Only the ammo stack underneath
    // grants cover. Open on all four sides to preserve movement and sight.
    for (const side of [-1,1]) {
      const a = at(.1,y+2.42,-3+side*2.27), b = at(5.9,y+2.42,-3+side*2.27);
      post(a,.102,edge,yaw);
      post(b,.102,edge,yaw);
      beam(a,b,.089,edge);
      // Distances along the cloth start at the ridge. Leave the eave
      // rail exposed through a stepped rip, with a loose tab at its lip.
      function cloth(u,w,start,end,tint,lift=0) {
        const s = (start+end)/2;
        box(at(u,y+3.162-s*Math.sin(.31)+lift,-3+side*s*Math.cos(.31)),
          w,lift ? .024 : .086,end-start,tint,yaw,side*.31);
      }
      if (side===tornSide) {
        const seams = [-.12,1.52,3,4.48,6.12];
        const left = seams[tornBay], right = seams[tornBay+1];
        if (left>-.12) cloth((left-.12)/2,left+.12,0,2.49,roof);
        if (right<6.12) cloth((right+6.12)/2,6.12-right,0,2.49,roof);
        const cuts = [0,.33,1,.64,.14,0];
        const strip = (right-left)/cuts.length;
        for (let k=0;k<cuts.length;k++) {
          const x = left+(k+.5)*strip;
          const end = 2.49-depth*cuts[k];
          cloth(x,strip,0,end,roof);
          if (k===3) {
            box(at(x,y+3.162-end*Math.sin(.31)-.15,-3+side*(end*Math.cos(.31)+.08)),
              strip,.046,.37,patch,yaw,side*1.08);
          }
        }
      } else {
        // A lapped repair on the opposite slope, clear of the recognition stripe.
        cloth(3,6.24,0,2.49,roof);
        const u = tornBay<2 ? 5.2 : .8;
        cloth(u,1.09,.42,.99+depth,patch,.054);
        cloth(u-.13,.83,.99+depth,1.23+depth,patch,.054);
      }
      box(at(3,y+2.4,-3+side*2.34),6.24,.19,.058,edge,yaw);
      for (const u of [.08,1.52,3,4.48,5.92]) {
        beam(at(u,y+3.207,-3),at(u,y+2.467,-3+side*2.34),.045,edge);
      }
      const peg = at(6.96,0,-3+side*3.12);
      peg.y = ground(peg)+.21;
      post(peg,.094,rail,yaw);
      beam(b,peg,.023,edge);
    }
    beam(at(-.3,y+3.16,-3),at(6.3,y+3.16,-3),.107,rail);
    if (role === 'aid') {
      // Canvas litters with bare carrying poles at the casualty collection fly.
      for (const u of [-4.6,-2.9]) {
        const base = ground(at(u,0,-.7));
        box(at(u,base+.37,-.7),.79,.09,2.17,0x948864,yaw);
        box(at(u,base+.46,-1.48),.68,.16,.4,0xcbbf9b,yaw);
        for (const k of [-1,1]) {
          box(at(u+k*.419,base+.39,-.7),.068,.067,2.79,rail,yaw);
          for (const v of [-1.55,.15]) post(at(u+k*.38,base+.36,v),.066,edge,yaw);
        }
      }
    }
    if (role === 'depot' || role === 'battery') {
      // Banded pallet of spare stores. A missing corner breaks the stack.
      for (let i=0;i<7;i++) {
        const u=5.15+(i%2)*1.48, v=3.98-Math.floor(i%4/2)*1.05;
        const level=ground(at(u,0,v))+.59*Math.floor(i/4);
        box(at(u,level+.24,v),1.43,.62,.97,0x725239,yaw);
        for (const k of [-.52,.52]) box(at(u+k,level+.25,v),.079,.64,.99,edge,yaw);
        box(at(u,level+.29,v+.49),.36,.14,.012,0xc5b491,yaw);
      }
    }

    // Keep each roof easy to recognise at the normal play zoom.
    if (role==='aid' || role==='picket') {
      for (const v of [-1,1])
        box(at(3,y+2.85,-3+v*1.17),1.05,.028,2.38,role==='aid'?0xcb7136:0x393a31,yaw,v*.31);
    }
    if (role==='relay' || role==='battery' || role==='picket') {
      const height=role==='relay'?9:5;
      const mast = at(-5.6,y+height,-5.4);
      post(mast,.135,edge,yaw);
      for (const h of [height-.44,height-1.1]) {
        beam(at(-6.8,y+h,-5.4),at(-4.4,y+h,-5.4),.064,rail);
      }
      for (const u of [-7.6,-3.6]) {
        const peg=at(u,0,-2.1);
        peg.y=ground(peg)+.13;
        beam(peg,at(-5.6,y+height-1.7,-5.4),.024,edge);
      }
      box(at(-5.6,y+height+.04,-5.4),.149,.23,.149,0xb05434,yaw);
    }
    // Field cases, dark webbing, paired skids and corner latches.
    for (let i=0;i<(role==='depot'?5:3);i++) {
      const u=-5.8+(i%3)*1.53, v=-4.4+Math.floor(i/3)*1.05;
      const h=ground(at(u,0,v));
      box(at(u,h+.31,v),1.37,.72,.84,0x53513a,yaw);
      box(at(u,h+.68,v),1.409,.086,.88,0x7d774f,yaw);
      for (const k of [-.46,.46]) {
        box(at(u+k,h+.36,v),.078,.76,.913,0x37392d,yaw);
        box(at(u+k,h+.56,v+.47),.107,.11,.043,0xc1ad83,yaw);
      }
    }
  }
}
