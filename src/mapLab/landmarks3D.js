// Non-combat props follow the mission clock. Troops, tow tractors and the
// Saint Anne tankers already live in state.units and belong to BattleRenderer.
import * as THREE from 'three';
import { architecturalBatch } from '../game/architecture.js';
import { equipmentMesh } from '../game/worldModels.js';
import { fuelTruck } from '../game/axleModels.js';
import { getElevationAt as ground } from './world.js';
import { fuelLanes } from './through.js';
import { rail } from './harvest.js';

const pi=Math.PI, iron=0x353935, zinc=0x95948a, cream=0xe4d6ae, red=0xad4028, oak=0x795139;
const lightStone=[0xb5a483,0x8c806e,0xb0a694,0x928367,0xab997c];

// Coach-built District Six and two panel ambulances. Bake all fittings into
// the vehicle mesh, including the glazing bars, tires, vents and running gear.
function coach(bus){
  const parts=[];
  const box=(...a)=>parts.push(['box',...a]);
  const paint=bus?red:0xcfc9b5,glass=0x25383f,black=0x212320;
  const end=bus?5.24:3.31,roof=bus?3.19:2.83;
  box(black,0,.67,0,1.92,.42,end*2-.36);
  box(paint,0,1.18,0,2.44,1.02,end*2);
  box(cream,0,2.02,0,2.42,roof-1.06,end*2-.08);
  box(cream,0,roof-.15,0,2.36,.16,end*2-.17);
  box(0xadab95,0,roof-.04,0,2.08,.075,end*2-.44);
  for(const s of [-1,1]){
    for(const z of [-end*.61,end*.63]){
      parts.push(['tube',black,s*1.08,.5,z,1,.39,1,0,0,pi/2],
        ['tube',iron,s*1.28,.5,z,.61,.055,.61,0,0,pi/2],
        ['tube',zinc,s*1.315,.5,z,.32,.06,.32,0,0,pi/2]);
      box(iron,s*1.23,1.03,z,.1,.1,1.1);
    }
    box(iron,s*1.224,1.51,0,.05,.09,end*2-.18);
    box(bus?red:0x447576,s*1.22,1.66,0,.05,.13,end*2-.18);
    box(iron,s*1.28,2.22,end-.4,.41,.047,.047);
    box(black,s*1.49,2.14,end-.4,.09,.32,.22);
    const n=bus?9:2;
    for(let i=0;i<n;i++){
      const z=end-.73-i*(bus?1.12:1.46);
      box(iron,s*1.22,2.18,z,.058,.98,1.04);
      box(glass,s*1.25,2.15,z,.026,.79,.94);
      box(0x587780,s*1.26,2.48,z,.023,.16,.93);
      box(zinc,s*1.27,2.37,z,.03,.038,.96);
    }
    if(!bus){
      box(0x135958,s*1.225,2.08,-1.46,.05,.72,.19);
      box(0x135958,s*1.225,2.08,-1.46,.05,.19,.72);
    }
    box(glass,s*.54,2.1,end,.99,.85,.07);
    box(0x4d6a71,s*.54,2.37,end+.041,.97,.19,.02);
    box(black,s*.54,1.85,end+.06,.72,.045,.04,0,0,.24);
    box(glass,s*.55,2.12,-end,1,.71,.09);
    box(iron,0,.66,s*end,2.5,.19,.28);
    box(0xffe6b5,s*.96,1.04,end+.05,.27,.19,.09);
    box(0xb22819,s*.97,1.07,-end-.04,.18,.34,.12);
    box(zinc,s*.82,roof,0,.04,.08,end*2-1);
  }
  for(let i=0;i<6;i++)box(iron,0,.96+i*.073,end+.04,1.39,.041,.06);
  if(bus){
    for(const z of [-3.55,2.97]){
      box(cream,0,roof+.11,z,1.33,.29,1.04);
      for(let i=0;i<7;i++)box(iron,0,roof+.26,z-.33+i*.11,.91,.018,.052);
    }
    // Raised rain gutters, weathered transverse seams, escape hatch, step ladder.
    for(const side of [-1,1]){
      box(oak,side*1.11,roof-.035,0,.087,.068,9.84);
      box(0x83402a,side*1.17,roof-.18,0,.084,.17,10.1);
    }
    for(let i=-5;i<=5;i++){
      if(Math.abs(i)<2)continue;
      box(0x857c68,0,roof+.001,i*.9,2.1,.019,.07);
    }
    box(iron,0,roof+.024,-1.92,1.53,.074,.94);
    box(0xc3b592,0,roof+.067,-1.92,1.38,.06,.77);
    box(red,0,roof+.112,-1.77,.39,.047,.1);
    for(const x of [.35,.87])box(zinc,x,1.89,-end-.123,.05,2.9,.064);
    for(let i=0;i<9;i++)box(iron,.61,.84+i*.28,-end-.134,.57,.053,.064);
    // White roof plate with the route number readable at command zoom.
    box(0x282d2a,0,roof+.025,0,1.42,.08,2.17);
    for(const z of [-.78,0,.78])box(cream,0,roof+.08,z,1.02,.04,.21);
    box(cream,.44,roof+.08,0,.21,.04,1.57);
    box(cream,-.44,roof+.08,-.39,.21,.04,.78);
  }else{
    box(0xf8f2d5,0,roof+.04,-.4,1.85,.09,2.07);
    box(0x135958,0,roof+.1,-.4,1.45,.04,.43);
    box(0x135958,0,roof+.1,-.4,.43,.04,1.45);
    box(iron,0,roof+.11,1.72,1.48,.16,.36);
    for(const s of [-1,1])box(0x67c2de,s*.54,roof+.2,1.72,.45,.18,.33);
  }
  const mesh=equipmentMesh(parts);
  mesh.name=bus?'District Six':'Mountain ambulance';
  return mesh;
}

function place(model,x,z,yaw=0){
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  const pitch=Math.atan((ground(x-dx*3,z-dz*3)-ground(x+dx*3,z+dz*3))/6);
  const roll=Math.atan((ground(x+dz,z-dx)-ground(x-dz,z+dx))/2);
  model.rotation.set(pitch,yaw,roll,'YXZ');
  model.position.set(x,ground(x,z)+.025,z);
}

function stoneRun(batch,x,z,length,alongZ,height=1.38){
  // Follow the grade per course. Deep footings cover the stepped joints.
  const add=(color,u,y,w,h,d,offset=0)=>{
    const px=x+(alongZ?offset:u),pz=z+(alongZ?u:offset);
    batch.box(color,px,ground(px,pz)+y,pz,alongZ?d:w,h,alongZ?w:d);
  };
  const n=Math.ceil(length/1.23),size=length/n;
  const layers=Math.ceil(height/.39),rise=height/layers;
  for(let i=0;i<n;i++){
    const u=(i+.5)*size;
    add(0x756e61,u,height*.4,size+.01,height*1.2,.69);
    const cap=lightStone[(3*i+1)%lightStone.length];
    add(cap,u,height+.092+.026*Math.sin(i*29),size-.047,.19,1.06+.09*Math.sin(i*5),.047*Math.sin(i));
    if(i%4<2)add(0x686940,u-.11,height+.21,size*.61,.038,.23,.3);
    if(i%3===0)add(0x636136,u,.22,size*.51,.62,.49,-.52);
  }
  for(let j=0;j<layers;j++){
    const shift=j%2?.5:0;
    for(let i=0;i<n+shift;i++){
      const left=Math.max(0,i-shift),right=Math.min(n,i+1-shift);
      const color=lightStone[(i*11+j*3)%lightStone.length];
      add(color,(left+right)*size/2,(j+.5)*rise,(right-left)*size-.025,rise-.02,.84+Math.sin(i*37+j)*.068);
    }
  }
}

function orchard(group){
  const b=architecturalBatch('Vale · Ada’s wall and red gate');
  stoneRun(b,-28,49,8,true);stoneRun(b,-28,61,6,true);
  stoneRun(b,-27.5,49,15,false);
  for(const z of [53,68]){
    const y=ground(9,z);
    for(const x of [9,18.6]){
      b.box(0x9b896a,x,y+1.12,z,1.05,2.42,1.12);
      b.box(0xc8b78a,x,y+2.39,z,1.19,.22,1.29);
      b.box(iron,x,y+2.61,z,.56,.26,.56);
    }
    for(const side of [-1,1]){
      const x=13.8+side*2.23;
      for(const h of [.49,1.52])b.box(red,x,y+h,z,4.49,.24,.46);
      b.box(0xb34125,x,y+1.89,z,4.51,.19,.71);
      b.box(iron,x+side*1.5,y+1.99,z,.21,.05,.67);
      b.box(0x903027,x,y+1,z,4.52,.14,.16,0,0,-side*.23);
      for(let i=-3;i<=3;i++)b.box(red,x+i*.63,y+1,z,.27,1.55,.2);
    }
  }
  const y=ground(9.3,74);
  b.box(iron,9.3,y+1.71,74,.14,3.63,.14);
  b.box(cream,9.3,y+3.17,74,1.18,1.15,.14);
  b.box(red,9.3,y+3.54,74,1.19,.27,.19);
  b.box(red,9.3,y+1.31,74,.58,.48,.51);
  for(let i=0;i<4;i++)for(let j=0;j<6;j++){
    const x=-213+i*8,z=81+j*9,h=ground(x,z);
    b.box(oak,x,h+.21,z,1.45,.45,1.12);
    for(let k=0;k<3;k++)b.box(k===1?cream:0xbb8653,x,h+.58+k*.29,z,1.42,.27,1.1);
    b.box(zinc,x,h+1.37,z,1.61,.11,1.28);
    b.box(iron,x,h+.55,z+.56,.92,.07,.08);
  }
  for(const x of [-204,-155])b.box(oak,x,ground(x,-26)+1.6,-26,.24,3.6,.24);
  b.box(iron,-179.5,ground(-180,-26)+3,-26,49,.06,.06);
  for(let i=0;i<4;i++)b.box(i===3?red:cream,-198+i*12,ground(-180,-26)+2,-26,3.58,1.97,.05);
  group.add(b.finish());
}

function firstLight(group){
  const bus=coach(true),wagon=fuelTruck(0,'parked').truck;
  const oil=[1,2,3].map(i=>fuelTruck(i).truck);
  group.add(bus,wagon,...oil);
  for(const car of [bus,wagon,...oil])car.scale.setScalar(1.36);
  function drive(car,exit,distance){
    if(!exit||distance<0){place(car,0,-distance,pi);return}
    const path=fuelLanes[exit];
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z,len=Math.hypot(dx,dz);
      if(distance<=len){
        place(car,x+dx*distance/len,z+dz*distance/len,Math.atan2(dx,dz));
        return;
      }
      distance-=len;
    }
    car.visible=false;
  }
  return ({s,bus:sent,wagon:moved,exit,horns,through},{convoyEnd}={})=>{
    const z=sent?64-(s.tick-sent)*.45:64;
    bus.visible=z>-323;
    if(bus.visible)place(bus,0,z,pi);
    place(wagon,-118,165-83*(moved?Math.min(1,(s.tick-moved)/360):0),pi);
    const elapsed=convoyEnd?Math.min(1,(performance.now()-convoyEnd)/(through?3200:2100)):horns?1:0;
    const length=through&&exit?fuelLanes[exit].slice(1).reduce((d,[x,z],i)=>{
      const [ax,az]=fuelLanes[exit][i];
      return d+Math.hypot(x-ax,z-az);
    },198):280;
    oil.forEach((car,i)=>{
      car.visible=true;drive(car,through&&exit,length*elapsed-106-i*29);
    });
  };
}

// Tangent-aligned deck and rails for Bell Yard and the white rail at Harvest.
function beam(batch,color,x,z,a,b,width,height,lift){
  const y=ground(x,z),v=ground(a,b),span=Math.hypot(a-x,b-z);
  batch.box(color,(x+a)/2,(y+v)/2+lift,(z+b)/2,width,height,Math.hypot(span,v-y),
    Math.atan2(a-x,b-z),Math.atan2(y-v,span));
}

function bellYard(group,key){
  const b=architecturalBatch('Bell Yard · mountain railway');
  for(const x of [-9,46,70]){
    const start=x===-9?-43:-46;
    // At full-yard zoom the two railheads are just a pixel apart. A worn
    // bed of cinders under the sleepers keeps both sidings legible.
    beam(b,0x575147,x,start,x,146,4.15,.28,.01);
    for(let z=start;z<146;z+=1.2){
      const y=ground(x,z);
      b.box(0x453e31,x,y+.09,z,3.15,.23,.34,0,.105);
      for(const side of [-1,1])b.box(iron,x+side*.75,y+.23,z,.32,.08,.28);
    }
    for(const d of [-.75,.75]){
      beam(b,iron,x+d,start,x+d,146,.16,.19,.35);
      beam(b,zinc,x+d,start,x+d,146,.23,.085,.49);
    }
  }
  beam(b,iron,-9,-72,-9,146,.115,.1,.32);
  for(const x of [-13,-5]){
    for(let i=0;i<118;i++){
      const z=-43+1.6*i;
      b.box(i%5?0x8b6e4e:0x785839,x,ground(x,z)+.38,z,4.6,.92,1.54,0,.105);
      b.box(cream,x+(x===-13?1.95:-1.95),ground(x,z)+.853,z,.36,.056,1.52,0,.105);
    }
  }
  for(const [x,z] of [[46,2],[46,29],[70,-23],[70,4],[70,31]]){
    const y=ground(x,z);
    b.box(iron,x,y+1.34,z,3.42,.5,16,0,.105);
    for(let i=-10;i<=10;i++)b.box(i%5?0x9a7049:oak,x,ground(x,z+i*.74)+1.68,z+i*.74,3.32,.19,.7,0,.105);
    for(const n of [-1,1]){
      for(let i=-2;i<=2;i++)b.box(iron,x+1.64*n,ground(x,z+i*3.31)+2.15,z+i*3.31,.12,1.51,.15);
      for(const d of [-5.36,5.36])b.box(0x252723,x+n,ground(x,z+d)+.9,z+d,.64,.93,2.4,0,.105);
    }
  }
  const gear=[];
  for(const [x,z,r] of [[-11,-73,3.8],[-33,-133,1.35]]){
    const y=ground(x,z);
    const lamp=r<2,h=lamp?12:2.6;
    gear.push(['tube',iron,x,y+h*.5,z,r*1.5,h,r*1.5]);
    for(const top of [h,h+2])gear.push(['tube',zinc,x,y+top,z,r*2.1,.25,r*2.1]);
    gear.push(['tube',lamp?0xfbe5a8:oak,x,y+h+1,z,2*r,2,2*r]);
    if(lamp)gear.push(['taper',iron,x,y+h+2.59,z,r*2.36,1.13,r*2.36]);
    else for(let i=0;i<9;i++)gear.push(['tube',iron,x,y+h+.18+i*.2,z,r*2+.05,.078,r*2+.05]);
  }
  for(const [x,z] of [[-132,-24],[43,-103]]){
    const y=ground(x,z);
    b.box(iron,x,y+1.3,z,.42,2.71,.42);
    b.box(red,x,y+2,z,1.55,1.94,.94);
    for(let i=0;i<5;i++)b.box(iron,x,y+2.5-i*.17,z+.49,.94,.068,.046);
    b.box(zinc,x,y+3,z,1.82,.15,1.26);
  }
  const gate=architecturalBatch('Bell Yard · parcel barrier');
  for(let i=0;i<34;i++){
    const x=-127.4+i*.75;
    gate.box(i%2?oak:0x856344,x,ground(x,79)+1.92,79,.718,4,.33);
  }
  for(const h of [.7,3.2])gate.box(iron,-115,ground(-115,79)+h,79,25.8,.28,.38);
  for(const [x,len] of [[-164,36],[-102,82]])stoneRun(b,x,79,len,false,3.4);
  if(key==='dusk'){
    const waiting=coach(true);
    waiting.scale.setScalar(1.43);
    place(waiting,-39,128,-pi/2);
    group.add(waiting);
    const lamps=architecturalBatch('Bell Yard · station lights');
    for(const [x,z] of [[-52,120],[-125,-28],[67,-98]]){
      const y=ground(x,z);
      b.box(iron,x,y+2.3,z,.16,4.72,.16);
      lamps.box(cream,x,y+4.82,z,.8,.64,.8);
    }
    lamps.box(cream,-33,ground(-33,-133)+13,-132,1.5,1.5,1.5);
    const bulbs=lamps.finish();
    bulbs.material.emissive.setHex(0xffbe55);
    bulbs.material.emissiveIntensity=2.4;
    group.add(bulbs);
  }
  const door=gate.finish(),car=architecturalBatch('Bell Yard · incline car');
  car.box(iron,0,.58,0,2.44,.72,15.8);
  car.box(0xb94625,0,1.61,0,3.04,1.55,15.5);
  car.box(0xbf9962,0,2.87,0,3.02,1.35,15.4);
  for(let i=-4;i<=4;i++)for(const side of [-1,1]){
    car.box(0x1d393d,side*1.53,2.81,i*1.68,.08,1.17,1.37);
    car.box(cream,side*1.59,3.39,i*1.68,.08,.12,1.44);
    car.box(zinc,side*.85,4.04,i*1.68,1.72,.11,1.59,0,0,-side*.15);
  }
  for(const side of [-1,1]){
    car.box(0x1d393d,0,2.81,side*7.73,2.77,1.17,.06);
    car.box(iron,0,1.06,side*7.93,3.06,.18,.48);
  }
  car.box(0x605646,0,3.77,0,3.33,.26,15.99);
  car.box(iron,0,4.2,0,.15,.19,15.2);
  const tram=car.finish();
  group.add(b.finish(),door,equipmentMesh(gear),tram);
  return ({s,sent},{departure}={})=>{
    door.visible=!s.buildings.some(v=>v.name==='Parcel gate'&&v.hp<=0);
    const run=key==='dusk'||sent?161:departure?Math.min(161,(performance.now()-departure)*.12):0;
    place(tram,-9,-25+run,0);
    tram.position.y+=.52;
  };
}

function racecourse(group){
  // Keep a single draw for all 96 sections. Remove only the panels broken
  // by a vehicle. Rebuilding on a replay restores the exact starting rail.
  const b=architecturalBatch('Harvest Plain · racecourse');
  const sections=[];
  for(const [i,[x,z]] of rail.entries()){
    const [a,v]=rail[(i+1)%rail.length];
    sections.push(b.indexCount);
    for(const h of [.73,1.39])beam(b,0xeadcc1,x,z,a,v,.16,.21,h);
    for(const f of [0,.5]){
      const px=x+(a-x)*f,pz=z+(v-z)*f;
      b.box(cream,px,ground(px,pz)+.75,pz,.22,1.62,.22);
    }
  }
  const mesh=b.finish(),index=mesh.geometry.index;
  const original=index.array.slice();
  sections.push(index.count);
  group.add(mesh);
  let previous,broken=-1;
  return ({breaks})=>{
    if(!breaks||(breaks===previous&&breaks.size===broken))return;
    previous=breaks;broken=breaks.size;
    index.array.set(original);
    for(const i of breaks.keys())index.array.fill(0,sections[i],sections[i+1]);
    index.needsUpdate=true;
  };
}

function castle(group,large){
  // Fixed collision tiles enclose one continuous citadel. Build its outer
  // faces once, without spawning dozens of identical residential buildings.
  const keep=architecturalBatch('Veyra · curtain wall and watch towers');
  const a=large?200:108,b=large?200:96,h=large?40:30;
  const tops=[];
  for(let k=0;k<4;k++){
    const angle=k*pi/2,dx=Math.cos(angle),dz=-Math.sin(angle);
    const span=k%2?b:a,edge=k%2?a:b;
    function wall(color,u,y,inset,w,height,d,tilt=0){
      const out=edge-inset;
      keep.box(color,dx*u-dz*out,y,dz*u+dx*out,w,height,d,angle,tilt);
    }
    wall(0x776b56,0,h/2,11,span*2,h,22);
    wall(0x554d42,0,h-.3,10,span*2,.77,20);
    for(const y of [8,h-3,h])wall(0xb8a283,0,y,-.22,span*2,.62,1.66);
    const n=Math.round(2*span/7),step=2*span/n;
    for(let i=0;i<n;i++){
      const u=-span+(i+.5)*step;
      wall(0x998566,u,h+1.14,.8,step*.6,2.25,2.65);
      wall(0xc4b393,u,h+2.38,.8,step*.67,.31,2.82);
      wall(iron,u,h-7,-.11,.98,3.14,.31);
      if(i%3===1)wall(0x897960,u,h*.45,.05,2.91,h*.9,3.21);
      for(let j=0;j<5;j++)wall(lightStone[(i+j)%5],u,3+j*3,-.05,step-.24,2.88,.25);
    }
    for(const u of [-span+21,0,span-21]){
      const x=dx*u-dz*(edge-15),z=dz*u+dx*(edge-15);
      tops.push(['tube',0xa18d72,x,(h+8)/2,z,26,h+8,26],
        ['tube',0xb4a08a,x,h+7,z,28,1,28],
        ['taper',0x4c5a5a,x,h+15,z,29,15,29],
        ['tube',0xb99c67,x,h+23,z,1.2,4,1.2]);
    }
    const corner=large?596:245;
    const x=corner*(dx-dz),z=corner*(dz+dx);
    tops.push(['tube',0x8d8066,x,17,z,56,42,56],
      ['tube',0xb29872,x,39,z,61,3,61],
      ['taper',0x514d48,x,47,z,59,14,59]);
  }
  // Elevation already raises the impassable keep to 34 m (24 on the small
  // drill). Keep paving safely above that surface, even at distant zoom.
  const floor=large?35:25;
  keep.box(0x403931,0,floor/2,0,2*a-32,floor,2*b-32);
  if(large){
    // Roofless basilica, apse, collapsed ribs and the surviving columns.
    for(let i=0;i<24;i++)for(let j=0;j<23;j++){
      keep.box((i*53+j*57)%7<4?0x5e5347:0x524942,-161+i*14,floor+.35,-165+j*15,13.3,.8,14.3);
    }
    for(let i=0;i<24;i++){
      const theta=pi+i*pi/23;
      const x=84*Math.cos(theta),z=84*Math.sin(theta)-62;
      const height=8+9*Math.cos(theta*7)**2;
      keep.box(0x92795c,x,floor+height/2,z,18,height,11,pi/2-theta);
      keep.box(0xb69973,x,floor+height,z,20,1.24,11.6,pi/2-theta);
    }
    for(const k of [-1,1]){
      for(let i=0;i<5;i++){
        const h=12+((i+1)*(k+2)*13)%22,z=-68+i*46;
        tops.push(['tube',0x73624c,k*38,floor+2,z,21,4,21],
          ['tube',0x9b8668,k*38,floor+h/2,z,14,h,14],
          ['tube',0xb19a78,k*38,floor+h,z,17,2,17]);
        keep.box(0x87725a,83*k,floor+7,z,17,14,45);
        keep.box(0xad896b,83*k,floor+14,z,19,1.1,45);
      }
    }
    for(let i=0;i<6;i++)keep.box(0x947d61,0,floor+1.1+i*.55,118+i*7,167,1,6.5);
    for(let i=0;i<175;i++){
      const u=i*2.39,r=Math.sqrt(i)*11.8;
      keep.box(lightStone[i%5],Math.cos(u)*r,floor+1.41,Math.sin(u)*r,
        2+i%7,1.3+i%3,2+(i*7)%5,u,.38*Math.sin(u),.26*Math.cos(u));
    }
    const water=ground(473,252);
    tops.push(['tube',0xa29a86,473,water+.45,252,62,1.53,62],
      ['tube',0x446d72,473,water+1.32,252,55,.23,55],
      ['tube',0x82715b,473,water+3,252,12,6,12]);

    for(const x of [-590,-288])for(const z of [224,340,479]){
      for(const dx of [0,54]){
        for(const lift of [.8,1.56])beam(keep,oak,x+dx,z,x+dx,z+94,.2,.21,lift);
        for(let j=0;j<=94;j+=6)keep.box(cream,x+dx,ground(x+dx,z+j)+.93,z+j,.29,1.97,.29);
      }
    }
  }
  group.add(keep.finish(),equipmentMesh(tops));
}

function civilianColumn(group,returning){
  const cars=[coach(false),coach(false),coach(true)];
  for(const car of cars)car.scale.setScalar(1.33);
  group.add(...cars);
  const lorry=returning?fuelTruck(0,'parked').truck:null;
  if(lorry)group.add(lorry);
  return game=>{
    for(const [i,v] of game.cars.entries()){
      const car=cars[i];
      car.visible=v.stage!=='in'&&(returning?!game.clearAt:!game.ada&&(i!==2||!!game.busAt));
      if(car.visible)place(car,v.x,v.z,pi/2-v.heading);
    }
    if(lorry){
      const v=game.lorry;
      lorry.visible=!!game.clearAt&&v.stage!=='in';
      if(lorry.visible)place(lorry,v.x,v.z,pi/2-v.heading);
    }
  };
}

function streetFront(group,game,key){
  const batch=architecturalBatch(key+' · mission frontage');
  const {box}=batch;
  if(key==='anne'){
    // Set each pump back from the actual paved destination and the tanker.
    for(const k of ['W','E']){
      const {x,z}=game.sites[k];
      const pad=z+(k==='W'?-12:12),y=ground(x,pad);
      for(const d of [-3,3]){
        box(iron,x+d,y+2.51,pad,.26,5.34,.26);
        box(red,x+d,y+1,pad,1.21,2.1,1.21);
        box(cream,x+d,y+1.68,pad,1.28,.55,1.27);
        box(iron,x+d+.86,y+1,pad,.1,1.41,.1);
        box(iron,x+d+.52,y+1.72,pad,.73,.12,.11);
      }
      box(red,x,y+5.14,pad,11.18,.57,4.33);
      for(let i=-5;i<=5;i++)box(i%2?zinc:cream,x+i,y+5.46,pad,.97,.13,4.18);
    }
  }else if(key==='siversk'){
    for(const x of [-205,-190,-175,-160])for(const z of [-222,-187]){
      if(game.s.buildings.some(b=>Math.abs(b.x-x-5)<b.width/2+6&&Math.abs(b.z-z-3)<b.depth/2+4))continue;
      const y=ground(x+5,z+3);
      for(const a of [.3,9.7])for(const d of [.3,6.7])box(oak,x+a,y+1.52,z+d,.18,3.46,.18);
      for(let i=0;i<9;i++)for(const side of [-1,1]){
        box(i%2?red:cream,x+i*1.13+.57,y+3.54,z+3.5+1.78*side,1.135,.1,3.79,0,side*.29);
      }
      for(let i=0;i<5;i++){
        box(oak,x+1+2*i,y+.5,z+7.4,1.92,.99,1.22);
        box(i%2?0xa04129:0xd7a73d,x+1+2*i,y+1.03,z+7.4,1.75,.16,1.08);
      }
    }
  }else{
    // The lodge flag and the covered roadside waiting bay on the return.
    for(const x of [352,386]){
      const y=ground(x,-14);
      box(zinc,x,y+4,-14,.23,8.4,.23);
      for(let i=0;i<3;i++)box([cream,red,0xb08c45][i],x+1.54,y+7.69-i*.55,-14,3,.56,.09);
    }
    if(key==='right'){
      const y=ground(77,19);
      for(const x of [65,77,89])for(const z of [16,22])box(oak,x,y+2.24,z,.37,5.3,.37);
      for(const side of [-1,1])box(0x864d30,77,y+5,19+side*2,27,.32,4.24,0,.28*side);
      box(oak,77,y+5.63,19,27,.26,.29);
      for(let z=-1;z<=23;z+=2)box(cream,-357,ground(-357,z)+.043,z,1.67,.065,1.95);
    }
  }
  if(batch.indexCount)group.add(batch.finish());
}

export function addLandmarks(renderer,game,key){
  const group=new THREE.Group();
  group.name='Mission landmarks · '+key;
  renderer.scene.add(group);
  let update=()=>{};
  if(key==='light'||key==='last'||key==='orchard')orchard(group);
  if(key==='light')update=firstLight(group);
  if(key==='shift'||key==='dusk'||key==='yard')update=bellYard(group,key);
  if(key==='estate'||key==='veyra')castle(group,key==='estate');
  if(key==='plain')update=racecourse(group);
  if(key==='right'||key==='last')update=civilianColumn(group,key==='right');
  if(['anne','siversk','gate','right'].includes(key))streetFront(group,game,key);
  update(game);
  return update;
}
