// Highway lodging. The exterior galleries and stairwells are carved out of
// the footprint so that the existing parking courts and routes remain clear.
import { Vector3 } from 'three';

const point=(x,y,z)=>new Vector3(x,y,z);
const ivory=[1.52,1.62,1.72], limestone=[1.03,.97,.86], iron=[.20,.23,.24];
const cedar=[.51,.32,.19], oak=[.29,.21,.14], petrol=[.12,.52,.51], russet=[1.08,.23,.12];
const tint=(c,m)=>c.map(v=>v*m);

export function motorCourt(b,{box,rail,face,rand,group}) {
  const court=b.id==='town_inn_center', suites=b.id==='town_creek_suites';
  const resort=b.id==='town_lodge_mid', alpine=b.id==='town_motel_nw';
  const trim=court?russet:alpine?petrol:resort?cedar:[.22,.48,.69];
  const roof=court?[1.55,1.45,1.29]:alpine?[.64,1.11,1.07]:resort?[1.27,.59,.33]:[.76,.81,1.13];
  const wall=court?[1.24,1.06,.76]:alpine?[1.17,1.28,1.37]:resort?[.82,.59,.39]:[.83,1.06,1.07];
  const W=b.width/2, D=b.depth/2, count=b.stories, slabY=.34;
  const pitch=2.82, eave=slabY+count*pitch, back=-D+.16, front=D-1.88;
  const left=-W+.12,right=W-1.74, width=right-left, mid=(left+right)/2;
  const bays=Math.round(width/3.64), bay=width/bays;
  const hotelRoof=alpine || resort;
  group.userData.storeys=count;
  if (court) group.rotation.y=Math.PI; // Parking and the Parkway are on the north side.
  box('cast',limestone,0,-.26,0,2*W,1.2,2*D);

  for(let floor=0;floor<count;floor++) {
    const y=slabY+floor*pitch;
    box(resort?'wood':'plaster',wall,mid,y+pitch/2,(back+front)/2,width+.012,pitch,front-back+.06);
    // Gallery edges, continuous fascia and stair landing.
    if(floor) box('cast',limestone,0,y-.08,D-.93,2*W,.16,1.86);
    box('wood',trim,0,y-.065,D-.018,2*W,.19,.08);
    const start=floor===0 && court ? 1:0;
    for(let i=0;i<bays;i++) {
      const x=left+(i+.5)*bay;
      const office=i<start;
      const z=front+(office?1.54:.06), door=x-bay*.28;
      if(office) box('brick',ivory,x,y+1.31,front+.76,bay,2.62,1.5);
      box('wood',ivory,door,y+1.09,z,1.14,2.24,.125);
      box('wood',trim,door,y+1.05,z+.07,.99,2.1,.06);
      box('cast',ivory,door+.37,y+1.01,z+.139,.074,.19,.075);
      box('cast',iron,door,y+1.63,z+.11,.29,.14,.03);
      for(const side of [-1,1]) {
        const wx=side===1?x+bay*.162:x;
        const span=side===1?bay*.51:bay*.59;
        const wz=side===1?z:back-.055;
        const h=office && side===1?1.88:1.28, wy=y+2.08-h/2;
        box('wood',ivory,wx,wy,wz,span+.17,h+.16,.13);
        box('glass',tint(ivory,.58+rand()*.51),wx,wy,wz+side*.072,span,h,.06);
        box('wood',ivory,wx,wy,wz+side*.12,.061,h,.036);
        box('wood',ivory,wx,wy+h*.27,wz+side*.12,span,.052,.036);
        box('cast',limestone,wx,wy-h/2-.05,wz+side*.08,span+.24,.09,.24);
        if(side===-1) {
          box('wood',trim,wx,y+2.26,wz-.21,span+.34,.11,.62,0,-.24);
          for(const s of [-1,1]) box('wood',trim,wx+s*(span/2+.24),wy,wz-.04,.29,h+.18,.09);
        }
      }
      if (office) continue;
      box('wood',resort?oak:ivory,x-bay/2,y+pitch/2,D-.19,.16,pitch,.16);
      if(!floor) {
        box('cast',limestone,x-bay/2,y+.32,D-.19,.37,.65,.37);
        continue;
      }
      // Rhythm of individual loggia bays, alternating screens and open rails.
      if(suites || resort) box('wood',trim,x-bay/2,y+.57,D-.99,.12,1.13,1.62);
      for(const h of [.15,1.04]) box('wood',trim,x,y+h,D-.19,bay,.087,.10);
      for(let j=1;j<12;j++) box('wood',j%4?ivory:trim,x+bay*(j/12-.5),y+.58,D-.19,.047,.89,.054);
    }
    for(const x of [left-.045,right+.045]) {
      for(const z of [-D*.54,D*.22]) {
        if (x>0 && floor===1 && count===3 && z<0) continue;
        box('wood',ivory,x,y+1.42,z,.1,1.43,1.39);
        box('glass',ivory,x+Math.sign(x)*.06,y+1.42,z,.07,1.24,1.18);
        box('wood',ivory,x+Math.sign(x)*.115,y+1.42,z,.045,1.27,.07);
      }
    }
    const postX=W-.14;
    for(const z of [D-.19,front,-D+.26])
      box('wood',resort?oak:ivory,postX,y+pitch/2,z,.18,pitch,.18);
    if(floor) {
      for(const h of [.22,.62,1.04]) {
        box('wood',trim,W-.14,y+h,D-.99,.085,.083,1.67);
        box('wood',trim,(W+right)/2,y+h,D-.19,W-right,.085,.081);
      }
    }
    if(floor===count-1) break;
    const sx=(right+W)/2, lo=front-4.8, hi=front;
    if(floor) {
      box('cast',limestone,sx,y-.08,lo-.61,1.67,.16,1.25);
      // Separate door from the rear fire landing into the middle floor.
      box('cast',limestone,sx,y-.08,(back+lo-1.235)/2,1.67,.16,lo-back-1.235);
      for(const h of [.46,.98]){
        box('roof',iron,W-.14,y+h,(back+lo)/2,.065,.072,lo-back);
        box('roof',iron,sx,y+h,back,1.62,.072,.075);
      }
      box('wood',trim,right+.05,y+1,lo-.95,.12,2,.89);
      box('wood',ivory,right+.14,y+1,lo-.69,.076,.15,.09);
    }
    for(let i=0;i<16;i++) {
      const t=(i+1)/16;
      box('cast',ivory,sx,y+pitch*t-.09,lo+(hi-lo)*(t-1/32),1.51,.18,.31);
    }
    for(const s of [-1,1]) {
      const x=sx+s*.72;
      for(const dh of [-.16,.55,1.02]) rail('roof',iron,point(x,y+dh,lo),point(x,y+pitch+dh,hi),dh<0?.16:.058);
      for(let i=0;i<=4;i++) box('roof',iron,x,y+pitch*i/4+.44,lo+(hi-lo)*i/4,.065,1.23,.065);
      box('roof',iron,x,y+(pitch-0.16)/2,lo-1.11,.1,pitch,.10);
      box('roof',iron,x,y+pitch/2,hi,.11,pitch,.11);
    }
  }
  // Shallow sheet-metal roof on the motor inn, split roof on the suites,
  // timber gables on the two taller lodges. Seams follow the actual slopes.
  function cap(x,w,rise,base) {
    const reach=D+.14, ang=Math.atan2(rise,reach), len=Math.hypot(reach,rise);
    for(const s of [-1,1]) {
      box('roof',roof,x,base+rise/2,s*reach/2,w,.15,len,0,s*ang);
      box('wood',trim,x,base-.037,s*reach,w,.26,.12);
      const panels=Math.ceil(w/.71);
      for(let j=0;j<panels;j++) {
        box('roof',tint(roof,1.31),x+w*((j+.5)/panels-.5),base+rise/2+.097,s*reach/2,.035,.065,len,0,s*ang);
      }
      const edge=x+s*w/2;
      const a=point(edge,base,-s*reach),z=point(edge,base,s*reach),p=point(edge,base+rise,0);
      face('wood',cedar,z,a,p,p);
      for(const q of [a,z]) rail('wood',ivory,q,p,.14);
    }
    box('roof',tint(roof,1.1),x,base+rise+.09,0,w,.14,.23);
  }
  box('wood',oak,0,eave-.11,0,b.width,.23,b.depth);
  if(suites) {
    cap(-W*.45,W*1.1+.16,1.12,eave);
    cap(W*.55,W*.9+.16,.68,eave);
  } else cap(0,b.width+.24,hotelRoof?1.86:.55,eave);
  if(hotelRoof) {
    const x=(alpine?1:-1)*W*.6;
    box('brick',limestone,x,eave+.34,-.74,1.18,4.25,1.17);
    box('cast',ivory,x,eave+2.48,-.74,1.46,.16,1.45);
    box('cast',iron,x,eave+2.58,-.74,.76,.08,.72);
    // Projecting lodge gable above the main entrance.
    const high=point(mid,eave+1.71,D+.24);
    const tip=point(mid,eave+1.71,D-4.47);
    for(const s of [-1,1]) {
      const edge=point(mid+s*2.94,eave,D+.24), end=edge.clone();end.z=tip.z;
      if(s>0) face('roof',roof,high,edge,end,tip);
      else face('roof',roof,edge,high,tip,end);
      rail('wood',ivory,edge,high,.19);
      rail('wood',cedar,edge,point(mid,eave,D+.24),.23);
      rail('wood',cedar,point(mid,eave,D+.24),point(mid+s*1.47,eave+.85,D+.24),.14);
    }
  } else if(court) {
    const x=left+bay;
    box('roof',trim,x,3.02,D-.44,bay*2,.24,2.18);
    box('wood',ivory,x,3.08,D+.65,bay*2,.09,.10);
    for(const u of [x-bay+.19,x+bay-.19]) box('cast',ivory,u,1.63,D+.34,.19,2.59,.19);
    for(const u of [2,4.3]) {
      box('cast',limestone,u,eave+.69,-2,1.71,.88,1.43);
      for(let i=-3;i<=3;i++) box('roof',iron,u+i*.19,eave+1.14,-2,.091,.072,1.12);
    }
  }
}
