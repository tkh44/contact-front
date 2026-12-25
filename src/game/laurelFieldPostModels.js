import { fieldPosts, postCover } from './laurelFieldworks.js';

// Share the town's static geometry buffers. A cell is filled independently so
// the stepped retaining courses sit on the slope, even along the ridge road.
export function dressFieldPosts({frame, ground, beam, box, post, random}) {
  const wire = 0x554f44, rail = 0x867966, edge = 0x454539;
  const canvas = [0xbda67b, 0xc3ac85, 0xa99876, 0xb4a383];
  for (const [kind,x,z,rot] of postCover) {
    if (kind !== 'gabion') continue;
    const at = frame(x,z,-rot);
    for (let i=0;i<4;i++) {
      const u = (i-1.5)*1.25;
      const y = ground(at(u,0,0));
      const h = y+1.29+random()*.12;
      box(at(u,(y+h-.28)/2,0),1.238,h-y+.28,1.22,canvas[Math.floor(random()*4)],-rot);
      // Exposed fill and the folded fabric cuff are visible from above.
      box(at(u,h+.015,0),1.14,.07,1.13,0x795b40,-rot);
      for (let j=0;j<6;j++)
        box(at(u+(random()-.5)*.8,h+.045,(random()-.5)*.83),
          .14+random()*.21,.05+random()*.09,.18,j%2?0x82674b:0x987e5d,random());
      for (const sign of [-1,1]) {
        const v = sign*.615;
        box(at(u,h-.016,v),1.25,.073,.049,rail,-rot);
        box(at(u,h-.05+random()*.04,sign*.57),1.22,.15,.092,0xcfb891,-rot);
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
    // A supply fly with an exposed ridge pole. Only the ammo stack underneath
    // grants cover. Open on all four sides to preserve movement and sight.
    for (const side of [-1,1]) {
      const a = at(.1,y+2.42,-3+side*2.27), b = at(5.9,y+2.42,-3+side*2.27);
      post(a,.102,edge,yaw);
      post(b,.102,edge,yaw);
      beam(a,b,.089,edge);
      box(at(3,y+2.787,-3+side*1.17),6.24,.086,2.49,roof,yaw,side*.31);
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
