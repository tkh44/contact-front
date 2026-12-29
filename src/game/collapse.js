// The remains share the building's frame. Bake the ash bed, walls, ironwork
// and graded fall together so inspection costs a single shadow-casting draw.
import * as THREE from 'three';
import { salvageRoof } from './structuralExposure.js';
import { plotSeed } from './architecture.js';
import { getGroundElevationAt } from './mapData.js';
import { createRubbleMaterial, isConcreteRuin } from './rubbleSurface.js';

const grey=[0x88847b,0x655e56,0x938c7d,0x625d58,0xaca398,0x45413c];
const brick=[0x754331,0x884d38,0x945d44,0x774b3d,0x593c30,0x9d684e];
const iron=0x503b30, ash=0x37332f;
const clamp=t=>Math.max(0,Math.min(1,t));
const tau=Math.PI*2;
const V=(x,y,z)=>new THREE.Vector3(x,y,z);

export function collapsedMasonry(b, shell) {
  let seed=plotSeed(b);
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const W=b.width/2,D=b.depth/2,area=4*W*D;
  const bunker=b.kind==='bunker', silo=b.kind==='silo', flat=b.kind==='apartment' && b.style!=='motel';
  const concrete=isConcreteRuin(b);
  const flip=seed&1?1:-1;
  const p=[],c=[],idx=[],colors=new Map();
  function face(color,a,d,e,f=null,light=1) {
    if(!colors.has(color))colors.set(color,new THREE.Color(color));
    const tint=colors.get(color),i=p.length/3;
    for(const v of f?[a,d,e,f]:[a,d,e]) {
      const k=light*(v.ao??1);
      p.push(v.x,v.y,v.z); c.push(tint.r*k,tint.g*k,tint.b*k);
    }
    idx.push(i,i+1,i+2);
    if(f)idx.push(i,i+2,i+3);
  }
  function rod(a,d,w,color,h=w) {
    const t=d.clone().sub(a).normalize();
    const u=V(0,1,0);
    if(Math.abs(t.y)>.96)u.set(1,0,0);
    u.cross(t).normalize().multiplyScalar(w/2);
    const v=t.clone().cross(u).normalize().multiplyScalar(h/2);
    const end=o=>[o.clone().sub(u).sub(v),o.clone().add(u).sub(v),o.clone().add(u).add(v),o.clone().sub(u).add(v)];
    const l=end(a),r=end(d);
    for(let j=0;j<4;j++)face(color,l[j],l[(j+1)%4],r[(j+1)%4],r[j],j===0?.54:1);
    face(color,...l,.6);face(color,...r,.72);
  }

  // Sample the actual ground once per patch. Every loose piece seats into
  // that exact triangulated surface, even on the shoulders of a ridge.
  const cs=Math.cos(b.rotY||0),sn=Math.sin(b.rotY||0),y0=getGroundElevationAt(b.x,b.z);
  const X=W+1.4,Z=D+1.4,nx=Math.ceil(2*X/.82),nz=Math.ceil(2*Z/.82);
  const grid=[],rise=flat?2.17:silo?1.53:bunker?.68:1.02;
  const phase=rand()*tau;
  const piles=[[-flip*(W-1.45),-D+1.52,1.65],[flip*(W-1.6),-D+2.35,1.2],
    [-flip*(W-2.34),D-1.73,1.13],[W*.45*Math.cos(phase),D*.48*Math.sin(phase),.86]];
  if(flat) piles.push([flip*W*.35,D*.49,1.27],[-flip*W*.22,-D*.23,1.12]);
  function spoil(x,z) {
    let h=0;
    for(const [u,v,k] of piles)h+=k*clamp(1-Math.hypot(x-u,z-v)/3.24);
    return h;
  }
  for(let j=0;j<=nz;j++){
    const row=[];
    for(let i=0;i<=nx;i++) {
      const x=(i*2/nx-1)*X,z=(j*2/nz-1)*Z;
      const base=getGroundElevationAt(b.x+x*cs-z*sn,b.z+z*cs+x*sn)-y0;
      const edge=Math.min(X-Math.abs(x),Z-Math.abs(z));
      const corner=clamp((Math.abs(x)/X+Math.abs(z)/Z-1.43)*2.4);
      const wash=.55*Math.sin(1.45*x+.76*z+phase)+.48*Math.sin(z*2.34-x*.54)+.62*rand();
      const fade=clamp((edge-.61-corner*.94+wash)*.77)*clamp(edge);
      const ridge=.52+.18*Math.sin(x*.66+phase+z*.48)+.14*Math.cos(z*.73-x*.28)+.42*rand();
      const drop=clamp(1-.69*Math.hypot(x/W,z/D));
      const v=V(x,base-.13+fade*(.25+rise*(.14+drop)*ridge+spoil(x,z)*(.85+.4*rand())),z);
      v.exposed=v.y>=base;
      v.ao=(.50+rand()*.5)*(.63+drop*.46);
      row.push(v);
    }
    grid.push(row);
  }
  // Bake the occlusion footprint into the same vertices as the scree.
  // Limit the lookup to each fragment's immediate neighbours.
  function contact(x,z,r,darkness) {
    const i0=Math.max(0,Math.floor((x-r+X)*nx/(2*X))),i1=Math.min(nx,Math.ceil((x+r+X)*nx/(2*X)));
    const j0=Math.max(0,Math.floor((z-r+Z)*nz/(2*Z))),j1=Math.min(nz,Math.ceil((z+r+Z)*nz/(2*Z)));
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const q=grid[j][i],dx=q.x-x,dz=q.z-z;
      q.ao*=1-darkness*clamp(1-(dx*dx+dz*dz)/(r*r));
    }
  }
  function bed(x,z) {
    const u=clamp((x/X+1)/2)*nx,v=clamp((z/Z+1)/2)*nz;
    const i=Math.min(nx-1,Math.floor(u)),j=Math.min(nz-1,Math.floor(v)),s=u-i,t=v-j;
    return s+t<1?grid[j][i].y*(1-s-t)+grid[j][i+1].y*s+grid[j+1][i].y*t:
      grid[j+1][i+1].y*(s+t-1)+grid[j][i+1].y*(1-t)+grid[j+1][i].y*(1-s);
  }

  // Strip a facade back to masonry in running bond. Each side has a
  // surviving return, a breached sill and a torn crown. Concrete shears
  // across panel joints while the cottages break along their brick courses.
  function wall(side,span,offset,tall) {
    const perp=side%2,dir=side<2?1:-1,sgn=perp?1:flip;
    const local=(u,y,v)=>perp?V(dir*(offset+v),y,sgn*u):V(sgn*u,y,dir*(offset+v));
    const count=Math.floor(span/.45),pitch=span/count;
    const peak=(tall?1:.5)*(bunker?1.62:flat?4.55:3.28);
    const sideLen=Math.min(span,(tall?8.2:5.8)+1.14*Math.sin(phase+side));
    const sill=bunker?.54:1.04,lintel=bunker?.92:2.34;
    const windowStart=Math.floor((1.46+.36*Math.sin(phase+side))/pitch),windowEnd=windowStart+Math.ceil(1.52/pitch);
    const thick=bunker?.74:flat?.43:.32;
    function shearedHeight(i) {
      const t=i*pitch;
      const drop=clamp((sideLen-t)/(sideLen*.56));
      const bite=Math.sin(t*2.58+phase+side)*.19+Math.sin(t*5.8+phase)*.09;
      const lip=tall&&i<=windowEnd ? lintel+.18 : .06;
      return Math.max(lip,peak*(drop+bite*Math.min(.64,drop)));
    }
    for(let i=0;i<count;i++) {
      const a=i*pitch-span/2,d=a+pitch;
      const gap=tall&&i>=windowStart&&i<windowEnd;
      const h=concrete?shearedHeight(i):Math.max(.08,peak*clamp((sideLen-i*pitch)/(sideLen*.59))+.26*(rand()-.5)+.18*Math.sin(i*.69));
      if(h<.23 && rand()<.7)continue;
      const panels=gap?[[0,sill],[lintel,h]]:[[0,h]];
      for(const [low,top] of panels) {
        if(top<low+.02)continue;
        const bottom=low||-.37;
        const sillEdge=gap&&!low;
        const L=top+(sillEdge?0:concrete?.055*Math.sin(i*5.2):.24*(rand()-.5));
        const R=sillEdge?top:concrete?shearedHeight(i+1)+.055*Math.sin((i+1)*5.2):top+.24*(rand()-.5);
        const A=[],B=[];
        for(const j of [-1,1]){
          const v=thick*j*.5;
          const arr=j<0?A:B;
          const crown=k=>concrete&&!sillEdge ? v*(.76+.22*Math.sin(k*2.7+side)) : v;
          arr.push(local(a,bottom,v),local(d,bottom,v),local(d,R,crown(i+1)),local(a,L,crown(i)));
          arr[0].ao=arr[1].ao=low?.81:.28;
          face(concrete?0x87857e:0x91816f,...arr);
          if(!concrete) {
            // Staggered brickwork breaks through the torn stucco.
            for(let k=Math.max(1,Math.ceil(low/.163));k*.163+ .16<Math.min(L,R);k++) {
              if(k*.163<top-.46 && Math.sin(k*.58+i*.91+phase)<.52)continue;
              const x=a+(k%2?.11:.01),right=Math.min(d,x+pitch-.024);
              const o=v+j*(.008+rand()*.026),y=k*.163;
              face(pick(brick),local(x,y,o),local(right,y,o),local(right,y+.144,o),local(x,y+.144,o));
            }
          }
        }
        if(concrete&&!sillEdge) {
          const peak=local((a+d)/2,(L+R)*.5+.06+.14*Math.cos(i*1.93),.03);
          for(const [u,w] of [[A[2],A[3]],[A[3],B[3]],[B[3],B[2]],[B[2],A[2]]])face(pick(grey),u,w,peak);
        } else face(pick(grey),A[2],A[3],B[3],B[2]);
        for(const k of [0,1]) {
          const edge=i+k;
          if(concrete && edge!==0 && edge!==count && edge!==windowStart && edge!==windowEnd && shearedHeight(edge)>.23)continue;
          face(concrete?0x635c53:pick(brick),A[k],A[3-k],B[3-k],B[k]);
        }
        if(low)face(ash,A[0],A[1],B[1],B[0]);
        if(concrete && h>.87 && rand()<.53 && (!gap||low)) {
          const foot=local(a+.05,Math.max(low+.025,L-.34),0),knee=local(a+.08,L+.17+rand()*.37,.07);
          rod(foot,knee,.046,iron);
          rod(knee,local(a+rand()*.59,L+.34+rand()*.49,.29),.044,iron);
        }
      }
    }
    if(tall) {
      const a=windowStart*pitch-span/2,d=windowEnd*pitch-span/2;
      rod(local(a-.13,sill,0),local(d+.12,sill,0),thick+.12,0x9e978c,.1);
      if(!bunker) {
        rod(local(a+.05,sill,0),local(a+.05,lintel,0),.09,ash);
        rod(local(a,lintel-.12,0),local(d-.04,lintel-.29,.15),.08,0x574537);
        rod(local(a+.04,sill+.13,0),local(d-.52,sill+.29,.24),.066,0x533d30);
      }
    }
  }
  if(silo) {
    // The ring silos shear along shuttering seams. Leave the buttresses,
    // broken hoop rods and a remnant of the bent service platform.
    const r=Math.min(W/3.3,D/2.6),spacing=r*2.16;
    for(let bin=0;bin<6;bin++){
      const x=(bin%3-1)*spacing,z=bin<3?-r:r;
      const at=(a,high,radius)=>V(x+radius*Math.cos(a),high,z+radius*Math.sin(a));
      const center=phase+bin*1.95;
      for(let i=0;i<30;i++){
        const a=i*tau/30,d=(i+1)*tau/30;
        const peak=bin<3?4.36:2.23;
        const top=peak*clamp((Math.cos(a-center)-.11)*1.37)+rand()*.74;
        if(top<.61)continue;
        const left=top+.21*rand(),right=top+.34*rand();
        for(const q of [r,r-.32]) {
          const l=at(a,-.24,q),u=at(d,-.24,q);
          l.ao=u.ao=.25;
          face(0x9e9586,l,u,at(d,right,q),at(a,left,q));
        }
        face(0xa0998c,at(a,left,r),at(d,right,r),at(d,right,r-.32),at(a,left,r-.32));
        for(const j of [a,d])face(0x65605b,at(j,-.24,r),at(j,-.24,r-.32),at(j,j===a?left:right,r-.32),at(j,j===a?left:right,r));
        for(let y=1.1;y<top;y+=1.26) rod(at(a,y,r+.01),at(d,y,r+.01),.07,iron);
        if(i%2&&top>1.2)rod(at(a,left-.24,r-.15),at(a+.056,left+.45,r+.04),.05,iron);
      }
    }
  } else {
    wall(2,2*W-.52,D-.28,true);
    wall(flip>0?3:1,2*D-.52,W-.28,true);
    wall(0,2*W-.52,D-.28,false);
    wall(flip>0?1:3,2*D-.52,W-.28,false);
  }

  // Jagged polygonal floorplates, with a dark broken section below the
  // bleached face and a fringe of bent steel anchored into the core.
  for(let k=0;k<(concrete?8:5);k++) {
    const theta=phase+k*2.4,x=W*.56*Math.cos(theta),z=D*.54*Math.sin(theta);
    const y=bed(x,z),r=(.95+rand()*.86)*(bunker?1.13:concrete?1.66:1),ang=rand()*tau;
    contact(x,z,1.25*r,.85);
    const local=(u,v,h)=>V(x+u*Math.cos(ang)-v*Math.sin(ang),y+(concrete?.16:.06)+u*(bunker?.19:.29)+v*.13+h,z+u*Math.sin(ang)+v*Math.cos(ang));
    const center=local(0,0,0),rim=[];
    for(let i=0;i<13;i++) {
      const angle=i*tau/13,dx=Math.cos(angle),dz=Math.sin(angle);
      const len=r*(.73+.23*rand())/Math.max(Math.abs(dx),Math.abs(dz));
      const v=local(dx*len,dz*len*.64,rand()*.08);
      // Settle the high ends into their actual slope. Leave a short
      // broken lip and pack the exposed underside with angular material.
      v.y=Math.min(v.y,bed(v.x,v.z)+(bunker?.48:.72));
      rim.push(v);
    }
    const tint=pick([0x8c887f,0x979283,0x79766f,0x877d6e]);
    const depth=bunker?.36:.29;
    const sole=rim.map((v,j)=>{
      const q=v.clone().lerp(center,.09+.12*Math.sin(j*3.32)**2);
      q.y=bed(q.x,q.z)-.22;
      q.ao=.18;
      return q;
    });
    for(let i=0;i<rim.length;i++) {
      const a=rim[i],d=rim[(i+1)%rim.length];
      const low=a.clone(),end=d.clone();low.y-=depth;end.y-=depth;
      low.ao=end.ao=.27;
      face(tint,a,center,d);face(0x6f6558,a,d,end,low);
      const left=sole[i],right=sole[(i+1)%rim.length];
      if(left.y<low.y || right.y<end.y) {
        face(0x5f574d,low,end,left);
        face(0x686053,end,right,left);
      }
      face(0x393630,low,end,V(x,y-depth,z));
      if(i<3&&concrete && a.y>bed(a.x,a.z)+.12) {
        const mid=a.clone().lerp(low,.5);
        const reach=.34+.085*i;
        const tip=mid.clone().add(V(reach*Math.cos(ang),.07,reach*Math.sin(ang)));
        const torn=tip.clone().add(V(-.21*Math.sin(ang),.1*Math.sin(i+k),.21*Math.cos(ang)));
        rod(mid,tip,.044,iron);
        rod(tip,torn,.04,iron);
      }
    }
  }
  // Split rafters, or the steel channels of a fallen roof. The ends
  // bury into the scree, rather than resting on a single global plane.
  for(let k=0;k<(concrete?8:14);k++){
    const x=(rand()-.5)*W*1.22,z=(rand()-.5)*D*1.13;
    const ang=phase+(k%3?0:1.42)+(rand()-.5)*.62;
    const len=.83+rand()*1.94,dx=Math.cos(ang)*len,dz=Math.sin(ang)*len;
    const a=V(x-dx,bed(x-dx,z-dz)-.05,z-dz),d=V(x+dx,bed(x+dx,z+dz)+rand()*.66,z+dz);
    const w=rand()*.14+.095;
    for(let j=0;j<6;j++)contact(x+dx*(j/3-1),z+dz*(j/3-1),.71,.54);
    rod(a,d,w,concrete?0x463d35:pick([0x4b3525,0x534334,0x312924]),w*1.18);
    const line=V(0,w*.60,0);
    rod(a.clone().add(line),d.clone().add(line),concrete?w*1.65:w*.33,concrete?0x785746:0x926b45,.028);
  }
  // A ripped patch of standing-seam roof, folded over a fallen purlin.
  // Fluted steel on industrial roofs and dull zinc on the cottages.
  if(!bunker && !flat) {
    const x=-flip*W*.48,z=D*.16,y=bed(x,z)-.13,angle=phase+.61;
    const span=concrete?2.6:1.72;
    const roof=(u,v,lift)=>V(x+u*Math.cos(angle)-v*Math.sin(angle),y+lift+u*.11+v*.24,z+u*Math.sin(angle)+v*Math.cos(angle));
    for(let j=0;j<15;j++){
      const a=span*(j/7.5-1),d=a+span/7.5,torn=span*(.5+.29*rand());
      const tone=pick([0x555b58,0x62635b,0x535754,0x745449]);
      const fold=.59+.15*Math.sin(j*.47);
      const center=roof(a,0,fold),next=roof(d,0,fold-.045);
      face(tone,roof(a,-span*.62,-.18),roof(d,-span*.62,-.18),next,center);
      face(tone,center,next,roof(d,torn,.12),roof(a,torn,.21));
      rod(center,roof(a,torn,.21),.039,0x929187);
    }
  }
  if(flat) {
    // Reuse the intact block's folded green zinc roof and contrasting
    // balcony fronts. Each sheet folds over a different buried truss.
    for(const [px,pz,angle,w,d] of [[-.41,-.08,.42,2.88,1.9],[.31,-.56,-.52,2.43,1.64],[-.24,.51,-.28,1.52,1.23]]){
      const x=flip*W*px,z=D*pz,cs=Math.cos(angle),sn=Math.sin(angle);
      const y=bed(x,z);
      contact(x,z,w*1.31,.78);
      const count=Math.ceil(w*5.6),ribs=[];
      for(let j=0;j<=count;j++){
        const u=w*(2*j/count-1);
        const ridge=.81+.24*Math.sin(.73*j+phase)-.1*u;
        const run=d*(.65+.47*rand());
        const at=(v,h)=>{
          const wx=x+u*cs-v*sn,wz=z+u*sn+v*cs;
          const ground=bed(wx,wz);
          return V(wx,.56*ground+.44*y+h,wz);
        };
        const rib=[at(-d,-.36),at(-d*.38,ridge*.72),at(.09,ridge),at(run*.63,.37),at(run,-.16+.36*rand())];
        rib[0].y=bed(rib[0].x,rib[0].z)-.16;
        rib[0].ao=.27;rib[4].ao=.56;
        ribs.push(rib);
        if(j) {
          const prev=ribs[j-1];
          const tint=j%7===0?0x6b7164:j%2?0x536b5b:0x42574b;
          for(let k=0;k<4;k++) {
            face(tint,prev[k],rib[k],rib[k+1],prev[k+1]);
            if(j%2===0)rod(prev[k],prev[k+1],.047,0x7b907f);
          }
        }
      }
      for(let j=1;j<ribs.length;j++)rod(ribs[j-1][2],ribs[j][2],.105,0x50534c);
      // A buckled TV aerial lodged in the largest folded sheet.
      if(w>2.8) {
        const base=ribs[2][2],elbow=base.clone().add(V(.28,.64,.17));
        const end=elbow.clone().add(V(2.61,-.26,1.02));
        rod(base,elbow,.064,0x656761);
        rod(elbow,end,.055,0x979d9a);
        for(let i=1;i<=6;i++) {
          const t=elbow.clone().lerp(end,i/7);
          const v=V(-.18,.08,.46).multiplyScalar(1.24-.063*i);
          rod(t.clone().sub(v),t.clone().add(v),.04,0x939a96);
        }
      }
    }
    // Crushed balcony rails and their enamel panels fold out toward
    // the street. The bottom edge is sunk into the scree at each post.
    for(const s of [-1,1]) {
      const x=s*W*.64,z=D*.72;
      const post=(t,h)=>{
        const a=x+t,z0=z+t*s*.27;
        const y=bed(a,z0)-.18;
        return V(a+s*h*.19,y+h*(.89-.11*t),z0-h*(.38+.17*t));
      };
      const color=s<0?0x814436:0x516377;
      contact(x,z,2.65,.76);
      for(let j=0;j<9;j++) {
        const a=(j-4.5)*.44,d=a+.44,h=j===7?.34:.91;
        const l=post(a,1.03),r=post(d,1.03);
        rod(post(a,0),l,.064,0x3b4140);
        rod(l,r,.088,0x74452e);
        if(j>0 && j<8)face(color,post(a,.08),post(d,.08),post(d,h),post(a,h));
        if(s<0 && j<5) {
          rod(l,post(a,1.82),.067,0xc2b592);
          rod(post(a,1.82),post(d,1.82),.065,0xc2b592);
        }
      }
    }
  }
  // A surviving flight identifies a stair core even from overhead. Its
  // stringers enter the ash and the handrail is pulled off its last upright.
  if(flat) {
    const x=flip*W*.32,z=D*.39,y=bed(x,z)-.32;
    const stair=(t,w,h)=>V(x+flip*t*.32,y+t*.195+h,z+w+t*.035);
    for(let i=0;i<10;i++) {
      const end=i===9?.42:.82;
      rod(stair(i,-.86,0),stair(i,end,0),.35,0x938979,.21);
      rod(stair(i,-.86,-.22),stair(i,end,-.22),.29,0x645f58,.25);
      if(i%2===0)rod(stair(i,-.83,0),stair(i,-.83,.85),.061,iron);
    }
    for(const w of [-.68,.34]) rod(stair(-1,w,-.31),stair(9,w,-.31),.15,ash,.24);
    rod(stair(0,-.83,.85),stair(8,-.83,.85),.076,iron);
    rod(stair(8,-.83,.85),stair(10,-1.4,.32),.076,iron);
    rod(stair(9,-.2,-.5),stair(9,-.2,-3),.61,0x645d54,.77);
  }

  const salvaged=salvageRoof(b,shell,bed,contact,face);

  // Mortar chips, aggregate, fired clay and slate. All pieces have an
  // embedded skirt with dark per-vertex contact and a fractured crown.
  const count=Math.min(flat?1100:1200,Math.round(area*3.86));
  for(let k=0;k<count;k++){
    const clustered=k%3===0, pile=piles[k%4];
    const x=clustered?pile[0]+(rand()-.5)*3.62:(rand()-.5)*2*(W+1.19);
    const z=clustered?pile[1]+(rand()-.5)*3.62:(rand()-.5)*2*(D+1.19);
    const y=bed(x,z);
    const size=(.071+.43*rand()**3)*(clustered?1.29:Math.abs(x)>W||Math.abs(z)>D?.71:.96);
    const n=size>.28?5:4,angle=rand()*tau;
    const top=V(x,y+size*(.39+.54*rand()),z);
    const tint=pick(rand()<(concrete?0:clustered?.48:.19)?brick:grey);
    const ring=[];
    for(let j=0;j<n;j++){
      const a=angle+j*tau/n,r=size*(.67+.53*rand());
      ring.push(V(x+Math.cos(a)*r,y+size*(.04+.51*rand()),z+Math.sin(a)*r*.79));
    }
    for(let j=0;j<n;j++){
      const a=ring[j],d=ring[(j+1)%n];
      const l=a.clone(),e=d.clone();l.y=e.y=y-size*.72-.036;l.ao=e.ao=.16;
      face(tint,a,top,d,null,.72+rand()*.33);
      face(tint,a,d,e,l,.66);
    }
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++) {
    const a=grid[j][i],d=grid[j+1][i],e=grid[j][i+1],f=grid[j+1][i+1];
    // Cut the buried skirt back to the last exposed triangle. It is
    // otherwise a perfect rectangle when inspected outside the terrain.
    if (a.exposed || d.exposed || e.exposed) face(0x746c61,a,d,e);
    if (e.exposed || d.exposed || f.exposed) face(0x746c61,e,d,f);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const mesh=new THREE.Mesh(geo,createRubbleMaterial());
  mesh.castShadow=mesh.receiveShadow=mesh.userData.privateModel=true;
  mesh.userData.roofTriangles=salvaged;
  mesh.name=b.name+' • fractured shell';
  return mesh;
}
