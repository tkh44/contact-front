import * as park from '../game/laurelGateData.js';
import * as parish from '../game/axleData.js';
import {morningMap} from './light.js';
import {valley} from './last.js';
import {station} from './night.js';
import {estateMap} from './estate.js';
import * as original from '../game/orchardData.js';
import {mapId} from './scenario.js';

const post=(id,name,x,z,radius=43)=>({id,name,x,z,radius,points:0,value:0});
const path=(x1,z1,x2,z2,halfWidth=8,kind='cobblestone')=>({x1,z1,x2,z2,halfWidth,kind});
const grove=(x,z,radius)=>({x,z,radius,id:'grove_'+x+'_'+z,name:'Trees'});
const house=(name,x,z,width=14,depth=12,height=7)=>({
  name,id:'post_'+x+'_'+z,kind:'house',x,z,width,depth,height,rotY:0,stories:2,
  maxHp:210,cover:.73,garrisonable:true,passable:false
});
// The common path grid and steering code both treat 'water' as impassable to
// EVERY mobility class. Use its speed mask for rubble without a river channel.
// Solid ground height, collision and the illustrated ramparts are separate.
const block=(x1,z1,x2,z2,width)=>path(x1,z1,x2,z2,width,'water');
function perimeter(x,z){
  return [block(-480,-320,-480,320,480-x),block(480,-320,480,320,480-x),
    block(-480,-320,480,-320,320-z),block(-480,320,480,320,320-z)];
}
const forts=[...perimeter(264,264),block(-30,0,30,0,77)];
for(const i of [-1,1])for(const j of [-1,1]){
  forts.push(block(i*202,j*299,i*299,j*202,40),block(i*76,j*69,i*76,j*69,24));
}
export function inside(segment,x,z,pad=0){
  const {x1,z1,x2,z2,halfWidth}=segment,dx=x2-x1,dz=z2-z1;
  const t=Math.max(0,Math.min(1,((x-x1)*dx+(z-z1)*dz)/(dx*dx+dz*dz||1)));
  return (x-x1-t*dx)**2+(z-z1-t*dz)**2<=(halfWidth+pad)**2;
}
// A solid footprint also constrains the engine's line-of-sight path smoothing.
// Keep every tile under the 45 m broad-phase radius and below 32 buildings.
const ruin=(x,z,w,h,height=20)=>({...house('Collapsed masonry',x,z,w,h,height),
    fixed:true,garrisonable:false,maxHp:1e6});
const keep=[-72,0,72].flatMap(x=>[-64,0,64].map(z=>ruin(x,z,72,64)));
for(const i of [-1,1])for(const j of [-1,1])keep.push(ruin(i*245,j*245,58,58));
const fort={
  frame:[320,320], barriers:forts,
  objectives:[post('A','North Court',-156,-155,52),post('B','Stables',-167,156,54),
    post('C','Gardens',161,159,48),post('D','Arsenal',162,-154,50)],
  roads:[path(-158,-155,-165,155,14),path(-162,156,162,156,13),
    path(162,158,162,-154,12),path(162,-154,-156,-154,13),
    path(-213,-150,-212,156,5,'trail'),path(211,-139,211,162,5,'trail')],
  buildings:[...keep,house('Colonnade',-202,-91,19,39),house('Hall of Coins',-98,-207,40,16),
    house('Gatehouse',-35,-114,22,15),house('Guardroom',77,-198),
    house('Harness shed',-213,109,24,42),house('West stable',-208,201,57,19),
    house('Hayloft',-119,211,25,17),house('Carriage house',-77,116,30,16),
    house('Arsenal stores',123,-218,44,19),house('Magazine',214,-105,22,41),
    house('Switchboard',198,-187,21,15),house('Gardener’s lodge',220,109),
    house('Bell tower',112,-63,13,13,17),house('Orangery',82,206,44,19)],
  forests:[grove(115,110,27),grove(200,194,24),grove(198,54,22),grove(134,28,19),
    grove(-72,191,20),grove(-215,-22,21),grove(41,-189,16)],
  isCourtyard:(x,z)=>z<-90||x<-110,
  elevation:(x,z)=>forts.some(b=>inside(b,x,z))?24:2+Math.max(0,-z-70)*.016
};
const plain={
  frame:[480,320],barriers:[],
  objectives:[post('W','Terraces',-259,-67,60),post('N','Elevator',-15,-185,60),post('E','Racecourse',259,-58,63)],
  roads:[path(-334,242,-258,-68,8,'mud_road'),path(-258,-68,0,-192),
    path(0,-192,260,-58),path(260,-58,383,85),path(383,85,293,225),path(293,225,-334,242),
    path(-5,251,-15,-185,10,'asphalt'),path(-307,43,289,40,6,'trail')],
  buildings:[house('Press house',-290,-95,28,14),house('Store',-219,-54),
    house('Grain elevator',14,-201,22,31,21),house('Weigh station',-56,-173),
    house('Granary',-76,-235,34,19),house('Grandstand',298,-88,40,15),
    house('Horse barn',230,-33,23,14),house('Pump station',-167,91,16,12)],
  forests:[grove(-197,27,25),grove(-247,71,21),grove(-235,122,27),grove(-305,126,30),
    grove(105,-124,28),grove(334,37,22),grove(177,116,28)],
  isCourtyard:(x,z)=>z<-140&&Math.abs(x)<80,
  elevation:(x,z)=>3+9*Math.exp(-(((z+.23*x+5)/46)**2))+6*Math.exp(-(((z-.25*x-120)/41)**2))
    -2*Math.exp(-(((x+215-.17*z)/13)**2))
};
const yard={
  frame:[240,160],barriers:[...perimeter(222,145),block(-9,-40,-9,144,10)],
  objectives:[post('L','Line box',-123,-29,24),post('H','Brake house',43,-103,25),
    post('P','Parcel steps',-111,62,23),post('S','Lower stop',-51,119,25)],
  roads:[path(57,-96,-123,-96,6,'trail'),path(-123,-96,-119,64,6,'trail'),
    path(-119,64,-51,118,5,'trail'),path(-175,-49,-192,87,6,'trail'),path(-192,87,-51,119,6,'trail')],
  buildings:[...[-17,49,115].map(z=>ruin(-9,z,22,66,3)),house('Brake room',71,-107),house('Laundry',-91,9,28,47),
    house('Apple shed',114,-41,20,34),house('Clerk’s hut',-58,-75),house('Cottages',-149,48,23,16)],
  forests:[grove(-177,10,24),grove(-63,65,18),grove(109,43,24)],
  isCourtyard:(x,z)=>z<-68,elevation:(x,z)=>19-z*.105
};
const orchard={...original,barriers:[],frame:[237,158],objectives:[
  post('W','Low wall',-24,57,16),post('M','Window',-47,-12,19),
  post('B','Blind bend',-118,82,24),post('J','Junction',0,0,33)
]};
const estate=estateMap({block,ruin,post,grove,house,path,inside});
const shift=station(yard,{ruin,post,path});
const last=valley(original,post);
const light=morningMap(original,post);
const anne={...parish,frame:[480,320],barriers:[]};
const gate={...park,barriers:[],frame:[480,320],roads:[...park.roads,...park.trails]};
export {park};
const region=({siversk:{barriers:[],frame:[480,320],roads:[]},right:gate,gate,anne,light,last,shift,dusk:shift,estate,veyra:fort,yard,plain,orchard})[mapId];
export const {buildings,forests,objectives,isCourtyard,elevation,barriers,frame}=region;
export const roads=[...barriers,...region.roads];
export const props=region.props||[];
export const setupZones=['yard','shift','dusk'].includes(mapId)?{orelia:{minX:-216,maxX:216,minZ:60,maxZ:135},severia:{minX:-216,maxX:216,minZ:-135,maxZ:-60}}:original.setupZones;
