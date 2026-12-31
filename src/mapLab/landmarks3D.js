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

export function addLandmarks(renderer,game,key){
  const group=new THREE.Group();
  group.name='Mission landmarks · '+key;
  renderer.scene.add(group);
  let update=()=>{};
  if(key==='light'||key==='last'||key==='orchard')orchard(group);
  if(key==='light')update=firstLight(group);
  update(game);
  return update;
}
