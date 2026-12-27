// Articulated support weapons. Distances are in metres, local +Z points
// downrange. One baked vertex-colour batch per independently moving part.
import { crewRole } from './crewWeapons.js';
import * as THREE from 'three';
import { equipmentMesh } from './worldModels.js';
import { finishEquipment } from './equipmentFinish.js';

const rightAngle = Math.PI / 2;
const steel = 0x313731, edge = 0x938f7c, rubber = 0x202321, dark = 0x141915;
const brass = 0xc5a05b, glass = 0x548583;
const colours = {
  orelia: { paint: 0x777447, light: 0x989063, shade: 0x4c5037, band: 0xeac152 },
  severia: { paint: 0x52624e, light: 0x788268, shade: 0x37473a, band: 0xd05a4a }
};

function batch(parent,name,parts) {
  const mesh = finishEquipment(equipmentMesh(parts));
  mesh.name = name;
  mesh.userData.privateModel = true;
  parent.add(mesh);
  return mesh;
}

// A support strut with its ends attached to two exact points. Rotations
// follow the X,Y,Z bake order used by equipmentMesh.
function rod(color,thickness,x,y,z,X,Y,Z) {
  const dx=X-x, dy=Y-y, dz=Z-z;
  return ['tube', color, (x+X)/2, (y+Y)/2, (z+Z)/2, thickness, Math.hypot(dx,dy,dz),
    thickness, Math.atan2(dz,Math.hypot(dx,dy)), 0, -Math.atan2(dx,dy)];
}

function ammoBox(parts,c,x,z,length) {
  parts.push(['box',c.shade,x,.145,z,.41,.27,length],
    ['box',c.paint,x,.28,z,.433,.053,length+.03],
    ['box',c.band,x,.308,z,.29,.008,.055]);
  for (const side of [-1,1]) {
    // Raised corners, sling handles, stencilled inventory marks.
    parts.push(['box',c.light,x+side*.196,.134,z,.034,.24,length+.014],
      ['box',rubber,x,.16,z+side*(length*.5+.014),.178,.035,.034],
      ['box',edge,x+side*.094,.312,z,.048,.009,.118]);
    for(let i=0;i<3;i++)parts.push(['box',edge,x+side*.216,.19-.03*i,z,.007,.015,.127-i*.022]);
    parts.push(['box',steel,x,.31,z+side*length*.34,.436,.021,.035],
      ['box',edge,x+.21,.194,z+side*length*.34,.027,.094,.046]);
  }
}

function buildMortar(rig,c,heavy) {
  const {root}=rig;
  const length = heavy ? 1.68 : 1.29;
  const width = heavy ? .18 : .131;
  const disk = heavy ? .94 : .65;
  const angle = heavy ? .56 : .365;
  const foot = -.28;
  const height=.125;
  const legSpread = heavy ? .68 : .375;
  const legReach = heavy ? .92 : .64;
  const parts=[
    ['tube',steel,0,.046,foot,disk,.078,disk],
    ['tube',c.paint,0,.093,foot,disk*.87,.053,disk*.87],
    ['tube',rubber,0,.13,foot,.28,.105,.28]
  ];
  for(let i=0;i<6;i++) {
    const a = i*Math.PI/3;
    parts.push(['box',c.shade, Math.sin(a)*disk*.26,.123,foot+Math.cos(a)*disk*.26,.042,.047,disk*.35,0,a]);
  }
  const anchor=length*.69;
  const ay=height+Math.cos(angle)*anchor, az=foot+Math.sin(angle)*anchor;
  for(const side of [-1,1]){
    const x = side*legSpread, z = legReach;
    parts.push(rod(c.paint,.064,x,.055,z,side*.087,ay-.16,az+.14),
      rod(edge,.032,x*.51,ay*.425,z*.73,side*.087,ay-.16,az+.14),
      ['box',steel,x,.035,z,.17,.07,.214],
      ['tube',steel,x,.081,z,.091,.087,.091]);
  }
  parts.push(['box',c.shade,0,ay-.16,az+.14,.42,.113,.133],
    ['tube',edge,0,ay-.094,az+.121,.07,.23,.07,-.43],
    ['tube',steel,0,ay,az,.088,.517,.088,0,0,rightAngle],
    ['box',c.paint,-.215,ay+.018,az,.126,.142,.184],
    ['tube',steel,-.23,ay+.115,az,.068,.17,.068],
    ['tube',dark,-.23,ay+.195,az,.104,.174,.104,rightAngle],
    ['tube',glass,-.23,ay+.195,az+.091,.075,.013,.075,rightAngle],
    ['rim',edge,.26,ay,az,.165,.165,.165,0,rightAngle]);
  if (c===colours.severia) {
    parts.push(['box',c.shade,.11,.089,foot-.243,.571,.109,.194],
      ['tube',c.light,.13,ay,az+.144,.057,.363,.057,0,0,rightAngle]);
  }
  // Coarse and fine adjusters, bipod collars, base lugs and traverse drive.
  for(const side of [-1,1]) {
    const x=side*legSpread, z=legReach;
    const collar=(t,d,length,tint)=>{
      const a=t-length/2,b=t+length/2;
      parts.push(rod(tint,d, x+(.087*side-x)*a,.055+(ay-.215)*a,z+(az+.14-z)*a,
        x+(.087*side-x)*b,.055+(ay-.215)*b,z+(az+.14-z)*b));
    };
    collar(.28,.078,.32,c.shade);
    collar(.46,.09,.053,edge);
    collar(.81,.086,.16,c.shade);
    parts.push(['tube',edge,side*.155,ay-.157,az+.142,.065,.137,.065,rightAngle],
      ['tube',steel,side*disk*.32,.124,foot,.077,.042,.077]);
  }
  parts.push(['box',steel,.26,ay,az,.043,.026,.161],
    ['tube',rubber,.31,ay,az+.067,.034,.111,.034,0,0,rightAngle],
    ['tube',edge,-.23,ay+.195,az-.068,.112,.033,.112,rightAngle],
    ['tube',rubber,-.23,ay+.195,az-.108,.074,.067,.074,rightAngle]);
  // The section weapon has braced legs, a ribbed soil plate, and a
  // traverse wheel. Leave the light tube open between its two feet.
  if (heavy) {
    for (const side of [-1,1]) {
      parts.push(rod(c.shade,.052,side*legSpread,.1,legReach,0,.26,.44),
        ['box',c.paint,side*.29,.103,foot,.34,.09,.56],
        ['box',edge,side*.365,.15,foot,.044,.03,.55],
        ['tube',steel,side*legSpread,.13,legReach,.117,.082,.117]);
    }
    // Paired recoil sleeves straddle the tube and give the section
    // weapon a wide head even after the ammunition has run out.
    for (const side of [-1,1]) {
      const xx=side*.157;
      parts.push(rod(c.shade,.103,xx,ay-.21,az-.128,xx,ay+.12,az+.077),
        rod(edge,.105,xx,ay+.07,az+.046,xx,ay+.113,az+.073),
        ['tube',c.light,xx,ay-.18,az-.11,.113,.055,.113,angle],
        ['box',steel,side*.204,ay-.16,az+.14,.092,.125,.20]);
    }
    parts.push(rod(steel,.048,0,.26,.44,0,ay-.16,az+.14),
      ['rim',c.light,0,.47,az+.14,.30,.30,.30,rightAngle],
      ['tube',steel,0,.47,az+.14,.064,.30,.064,0,0,rightAngle],
      ['tube',steel,0,.47,az+.14,.035,.30,.035,rightAngle],
      ['tube',rubber,0,.52,az+.275,.046,.124,.046]);
  }
  const stores=[];
  if (heavy) {
    // Open three-cell fibre canister rack, alongside the closed ready box.
    const cx=.64, cz=-.97;
    stores.push(['box',c.shade,cx,.044,cz,.37,.082,.72]);
    for (const dz of [-.225,0,.225]) {
      stores.push(['tube',rubber,cx,.27,cz+dz,.192,.43,.192],
        ['tube',c.light,cx,.43,cz+dz,.207,.051,.207],
        ['tube',dark,cx,.489,cz+dz,.159,.015,.159],
        ['taper',c.paint,cx,.521,cz+dz,.142,.081,.142],
        ['tube',brass,cx,.572,cz+dz,.047,.033,.047]);
    }
    for (const side of [-1,1]) stores.push(
      ['box',c.paint,cx+side*.132,.21,cz,.051,.29,.704],
      ['box',edge,cx+side*.132,.368,cz,.054,.031,.714]);
  }
  ammoBox(stores,c,1.09,-.97,heavy ? .733 : .562);
  for(const x of [1.006,1.174]) {
    stores.push(['tube',c.paint,x,.389,-.98,.107,.199,.107,rightAngle],
      ['taper',c.shade,x,.389,-.843,.106,.081,.106,rightAngle],
      ['tube',brass,x,.389,-.903,.111,.022,.111,rightAngle],
      ['tube',steel,x,.389,-1.14,.041,.132,.041,rightAngle],
      ['box',steel,x,.389,-1.179,.093,.017,.079],
      ['box',steel,x,.389,-1.179,.017,.093,.079]);
  }
  rig.stores=batch(root,'Mortar ready rounds',stores);
  rig.mount=batch(root,'Baseplate · bipod · optical sight',parts);
  const barrel=[
    ['tube',steel,0,length*.5,0,width,length,width],
    ['tube',c.paint,0,anchor*.56,0,width*1.16,anchor*.82,width*1.16],
    ['tube',c.shade,0,anchor,0,width*1.44,.146,width*1.44],
    ['tube',c.band,0,anchor+.115,0,width*1.1,.045,width*1.1],
    ['tube',edge,0,length-.037,0,width*1.22,.076,width*1.22],
    ['tube',dark,0,length+.004,0,width*.84,.009,width*.84]
  ];
  for(const y of [length-.091,anchor-.084,.209])barrel.push(['tube',c.shade,0,y,0,width*1.27,.024,width*1.27]);
  for(let i=0;i<4;i++)barrel.push(['box',edge,0,length-.148-i*.038,width*.5,.059,.012,.009]);
  if (heavy) {
    barrel.push(['tube',c.band,0,anchor+.205,0,width*1.1,.045,width*1.1],
      ['taper',c.paint,0,length-.182,0,width*1.62,.162,width*1.62]);
  }
  for(let i=0;i<(heavy?9:4);i++) barrel.push(['tube',c.shade,0,.31+.042*i,0,width*1.37,.021,width*1.37]);
  rig.tube=batch(root,'Mortar tube',barrel);
  rig.tube.position.set(0,height,foot);
  rig.tube.rotation.x=angle;
  rig.muzzle.set(0,length,0);
  // Tube over the operator’s shoulder. Bipod folds against the tube for travel.
  rig.packed=batch(root,'Packed mortar',[
    ['tube',steel,0,0,0,width,length,width],
    ['tube',dark,0,length*.5,0,width*1.21,.061,width*1.21],
    ['tube',c.band,0,length*.35,0,width*1.12,.048,width*1.12],
    ...(heavy ? [['tube',c.band,0,length*.35-.084,0,width*1.12,.042,width*1.12],
      ['box',c.paint,-.19,-.21,-.19,disk*.91,.085,.064]] : []),
    ['tube',c.paint,.127,0,0,.077,length*.79,.077],
    ['tube',c.paint,.127,0,-.084,.077,length*.79,.077],
    ['box',c.shade,.062,.305,0,.288,.089,.18],
    ['box',c.shade,.062,-.305,0,.288,.089,.18],
    ['tube',c.shade,-.19,-.21,-.117,disk*.9,.085,disk*.9,rightAngle],
    ['tube',c.paint,-.19,-.21,-.161,disk*.65,.047,disk*.65,rightAngle]
  ]);
  rig.packed.visible=false;
}

function buildGun(rig,c,field) {
  const {root}=rig;
  const wheelR=field ? .59 : .485, axle=field?1.01:.85;
  const pivotY=field?1.15:.96, length=field?2.63:3.38;
  const parts=[
    ['tube',steel,0,wheelR,0,.202,2*axle,.202,0,0,rightAngle],
    ['box',c.shade,0,wheelR+.02,0,1.31,.305,.51],
    ['tube',steel,0,wheelR+.21,0,1.05,.166,1.05],
    ['tube',c.paint,0,wheelR+.308,0,.94,.11,.94],
    ['box',c.shade,0,pivotY-.115,-.02,.65,.336,.57],
    ['tube',edge,0,pivotY,0,.26,.92,.26,0,0,rightAngle]
  ];
  for(const side of [-1,1]){
    const wheelParts=[
      ['tube',rubber,0,0,0,wheelR*2,.289,wheelR*2,0,0,rightAngle],
      ['tube',steel,0,0,0,wheelR*1.45,.318,wheelR*1.45,0,0,rightAngle],
      ['tube',c.light,0,0,0,wheelR*1.25,.337,wheelR*1.25,0,0,rightAngle],
      ['tube',c.shade,0,0,0,.395,.356,.395,0,0,rightAngle],
      ['tube',c.paint,0,0,0,.243,.415,.243,0,0,rightAngle]
    ];
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      // Opposed chevron tread blocks with a narrow central groove.
      for (const half of [-1,1]) {
        const b=a+half*.033;
        wheelParts.push(['box',i%5 ? 0x363732 : 0x484639,half*.084,
          wheelR*Math.cos(b),wheelR*Math.sin(b),.161,.047,.074,b,0,0]);
      }
      if(!(i%3)) {
        wheelParts.push(['tube',edge,side*.187,.143*Math.cos(a),.143*Math.sin(a),.044,.034,.044,0,0,rightAngle],
          ['tube',c.shade,side*.17,.25*Math.cos(a),.25*Math.sin(a),.092,.026,.092,0,0,rightAngle]);
      }
    }
    for (const x of [-1,1]) {
      wheelParts.push(['rim',0x3a3c36,x*.144,0,0,wheelR*1.91,wheelR*1.91,wheelR*1.91,0,rightAngle],
        ['rim',edge,x*.166,0,0,wheelR*1.32,wheelR*1.32,wheelR*1.32,0,rightAngle],
        ['tube',steel,x*.214,0,0,.167,.023,.167,0,0,rightAngle]);
    }
    const wheel=batch(root,side<0?'Port wheel':'Starboard wheel',wheelParts);
    wheel.position.set(side*axle,wheelR,0);
    rig.wheels.push(wheel);
    const reach=field?2.84:2.45;
    const trail=batch(root,side<0?'Left trail':'Right trail',[
      ['box',c.paint,0,0,-reach/2,.161,.168,reach],
      ['box',c.shade,0,.081,-reach/2,.077,.061,reach*.955],
      ['box',steel,0,-.027,-reach+.083,.29,.22,.34],
      ['box',c.light,0,.013,-reach,.39,.315,.11,-.235],
      ['tube',steel,0,.035,-.142,.22,.226,.22],
      ['box',edge,0,.112,-reach+.575,.184,.055,.039],
      ['box',edge,0,.112,-reach+.323,.184,.055,.039],
      ['box',c.shade,side*.114,.055,-reach*.563,.122,.153,.627]
    ]);
    trail.position.set(side*.34,wheelR,0);
    rig.trails.push(trail);
    // Folded armour panels leave the sight and breech opening clear.
    const x=side*(field ? .601 : .528);
    const w=field ? .741 : .628;
    parts.push(['box',c.paint,x,pivotY-.085,.27,w,field?1.12:.84,.07,-.135,-side*.15],
      ['box',c.shade,x,pivotY-.512,.295,w,.097,.095,0,-side*.15],
      ['box',c.light,x,pivotY+(field ? .447 : .301),.191,w,.044,.087,0,-side*.15],
      ['box',c.shade,x,pivotY-.069,.216,.065,.762,.051,-.135,-side*.15],
      ['box',c.band,x+side*.079,pivotY+.185,.281,.251,.091,.027,-.135,-side*.15],
      ['box',steel,side*.29,pivotY,-.108,.08,.45,.59],
      ['tube',edge,side*.39,pivotY,0,.145,.082,.145,0,0,rightAngle]);
    // Reinforced guard edges, outriggers and a folded forward splash plate.
    parts.push(['box',c.shade,x-side*w*.445,pivotY-.054,.192,.048,field?1.02:.78,.053,-.135,-side*.15],
      ['box',steel,x,pivotY-.27,.328,w*.94,.042,.066,-.135,-side*.15],
      ['box',c.shade,x,pivotY-.464,.419,w*.91,.261,.064,-.44,-side*.15],
      rod(steel,.039,side*.58,wheelR,-.32,side*.71,pivotY+.167,.142),
      ['tube',steel,side*.56,pivotY-.245,-.091,.103,.15,.103,rightAngle]);
    for(let i=0;i<4;i++)parts.push(['box',edge,x-side*.07,pivotY+.109-i*.033,.296+i*.004,
      .162-.024*i,.012,.014,-.135,-side*.15]);
    for(let i=0;i<5;i++)parts.push(['tube',edge,x+side*w*.38,pivotY-.307+i*.14,.398-i*.019,.046,.035,.046,rightAngle]);
  }
  parts.push(['box',c.paint,-.446,pivotY+.175,-.21,.121,.369,.18],
    ['tube',steel,-.445,pivotY+.306,-.24,.143,.43,.143,rightAngle],
    ['tube',glass,-.445,pivotY+.306,-.46,.114,.024,.114,rightAngle],
    ['rim',steel,-.45,pivotY-.15,-.517,.314,.314,.314],
    ['tube',edge,-.45,pivotY-.15,-.323,.055,.46,.055,rightAngle],
    ['box',c.shade,-.45,pivotY-.15,-.517,.315,.032,.046]);
  if (c===colours.severia) {
    for (const side of [-1,1]) parts.push(['box',c.shade,side*.976,pivotY-.112,.069,.085,.592,.523,0,side*.49],
      ['box',c.paint,side*.579,pivotY-.324,.374,.583,.266,.213,0,-side*.15]);
  } else {
    parts.push(['box',c.light,.523,pivotY-.277,-.122,.392,.215,.329],
      ['tube',c.shade,.537,pivotY-.114,-.211,.183,.322,.183,0,0,rightAngle]);
  }
  rig.mount=batch(root,'Shield · carriage · sights',parts);
  const bore=field ? .225 : .149;
  const barrel=[
    ['box',c.paint,0,0,-.376,.403,.347,.954],
    ['box',steel,0,0,-.838,.422,.296,.19],
    ['tube',dark,0,0,-.941,bore,.021,bore,rightAngle],
    ['tube',c.shade,0,0,.422,.356,1.138,.356,rightAngle],
    ['tube',c.paint,0,0,length/2,bore,length,bore,rightAngle],
    ['tube',steel,0,0,length-.044,bore*1.47,.22,bore*1.47,rightAngle],
    ['tube',dark,0,0,length+.074,bore*.88,.02,bore*.88,rightAngle],
    ['tube',c.band,0,0,length-.254,bore*1.05,.073,bore*1.05,rightAngle],
    ['tube',c.shade,0,.213,.306,.154,1.674,.154,rightAngle],
    ['tube',edge,0,.213,1.236,.083,.381,.083,rightAngle],
    ['box',c.shade,0,.137,1.41,bore+.056,.299,.084]
  ];
  if(field) for(const z of [length-.137,length-.039]) barrel.push(['box',steel,0,0,z,.543,.209,.059]);
  for(const z of [.158,.79,.961])barrel.push(['tube',edge,0,0,z,.367,.039,.367,rightAngle]);
  for(const sign of [-1,1]){
    // Guide ways, latch cheeks and hydraulic return lines follow recoil.
    barrel.push(['box',c.shade,.199*sign,-.121,-.406,.052,.092,.768],
      ['box',edge,.199*sign,-.068,-.406,.054,.022,.742],
      ['box',c.light,.156*sign,.164,-.439,.083,.092,.644],
      ['tube',steel,.159*sign,.177,-.136,.063,.457,.063,rightAngle],
      ['tube',edge,.159*sign,.177,.176,.042,.184,.042,rightAngle],
      ['tube',steel,.227*sign,0,-.784,.149,.078,.149,0,0,rightAngle]);
    for (const z of [-.72,-.54,-.36,-.18]) barrel.push(['tube',edge,sign*.152,.219,z,.042,.027,.042]);
  }
  barrel.push(['box',dark,0,.18,-.64,.191,.021,.202],
    ['box',c.light,0,.205,-.69,.168,.026,.064],
    ['tube',edge,0,0,-.952,bore*1.29,.019,bore*1.29,rightAngle],
    ['tube',dark,0,0,-.968,bore*.96,.022,bore*.96,rightAngle],
    rod(edge,.044,.25,0,-.785,.345,.162,-.713),
    rod(rubber,.06,.345,.162,-.713,.351,.2,-.552));
  for(const z of [length-.411,length-.372])barrel.push(['tube',steel,0,0,z,bore*1.13,.023,bore*1.13,rightAngle]);
  rig.tube=batch(root,'Breech and sliding barrel',barrel);
  rig.tube.position.y=pivotY;
  rig.tube.rotation.x=field?-.174:-.04;
  rig.muzzle.set(0,0,length+.083);
  const stores=[];
  ammoBox(stores,c,1.77,-1.14,1.023);
  for(const x of [1.678,1.862])stores.push(['tube',brass,x,.394,-1.187,.125,.643,.125,rightAngle],
    ['taper',c.paint,x,.394,-.77,.121,.197,.121,rightAngle]);
  rig.stores=batch(root,'Ready ammunition',stores);
  rig.wheelR=wheelR;
  rig.openAngle=-Math.asin((wheelR-.145)/(field?2.84:2.45));
}

export function makeCrewWeapon(u,setupTime=1) {
  if(u.crewWeapon!=='mortar' && u.crewWeapon!=='gun')return null;
  const rig={root:new THREE.Group(),wheels:[],trails:[],muzzle:new THREE.Vector3(),lastX:null,travel:0,setupTime};
  rig.root.name='Crew · '+u.variant;
  const c=colours[u.faction];
  if(u.crewWeapon==='mortar')buildMortar(rig,c,u.variant==='mortar_medium');
  else buildGun(rig,c,u.variant==='field_gun');
  return rig;
}

// Simulation offsets describe the squad at 1:1. Keep the two weapon
// specialists within reach of the controls as tactical scaling changes.
// The crew moves between these marks using the normal formation gait.
export function crewStation(u,index,scale) {
  if (u.abandoned || u.crewWeapon==='mg') return;
  const operator=index===u.operatorIndex;
  const serving=operator || crewRole(u,index)==='loader';
  const gun=u.crewWeapon==='gun', side=operator?-1:1;
  const moving=u.speed>.05 || u.crewActivity==='Moving';
  if(!serving){
    let position=0;
    for(let i=0;i<index;i++)if(u.soldiers[i].alive && ['spotter','rifle'].includes(crewRole(u,i)))position++;
    // Clear the ready ammunition, wheels and split trails. Stagger the last file.
    const dx=(position===2 ? 0 : position ? 1 : -1)*(gun ? 2.14 : 1.22);
    const dz=gun ? (position===2 ? -3 : -2.12) : (position ? -1.98 : -1.47);
    const yaw=u.weaponYaw ?? u.hullYaw;
    return {x:(dx*Math.cos(yaw)+dz*Math.sin(yaw))*scale,
      z:(dz*Math.cos(yaw)-dx*Math.sin(yaw))*scale, yaw:!moving && !position ? u.guardYaw ?? yaw : yaw, serving};
  }
  // Once the trails open the loader can kneel between them, directly
  // behind the breech. A mortar is served from beside its elevated lip.
  const atBreech = gun && !operator && !moving && !u.setupTicks;
  const lateral=side*(gun ? (moving ? 1.37 : atBreech ? .285 : .954) : moving ? .67 : .465);
  const forward=gun ? (moving ? .83 : atBreech ? -1.607 : -.88)
    : moving ? .72 : operator ? -.244 : (u.variant==='mortar_medium' ? .28 : .126);
  const yaw=u.weaponYaw ?? u.hullYaw;
  return {
    x:(lateral*Math.cos(yaw)+forward*Math.sin(yaw))*scale,
    z:(forward*Math.cos(yaw)-lateral*Math.sin(yaw))*scale,
    yaw:yaw-side*(moving ? 0 : atBreech ? .498 : gun ? 1.07 : 1.23),serving
  };
}

export function placeCrewWeapon(rig,rec,scale,surface,dt) {
  const u=rec.unitData;
  const pos=rec.root.position, moving=!u.abandoned && (u.speed>.05 || u.crewActivity==='Moving');
  const x=u.abandoned ? (u.abandonedX ?? pos.x) : pos.x;
  const z=u.abandoned ? (u.abandonedZ ?? pos.z) : pos.z;
  const yaw=u.weaponYaw ?? u.hullYaw;
  const {root,tube}=rig;
  root.visible=!rec.inBuilding;
  root.position.set(x-pos.x,surface(x,z)-pos.y,z-pos.z);
  root.scale.setScalar(scale);
  const range = rig.wheels.length ? scale : scale*.48;
  const slopeX = THREE.MathUtils.clamp((surface(x+range,z)-surface(x-range,z))/(range*2),-.19,.19);
  const slopeZ = THREE.MathUtils.clamp((surface(x,z+range)-surface(x,z-range))/(range*2),-.19,.19);
  root.rotation.set(-Math.atan(slopeZ),yaw,Math.atan(slopeX),'ZXY');
  const kick = u.abandoned ? 0 : (u.weaponRecoil || 0);
  rig.stores.visible=!moving && (u.ammo>0 || u.crewSmoke>0) && !u.abandoned;
  if (rig.packed) {
    const bearer=rec.soldierSlots[u.operatorIndex];
    const carry = moving && bearer?.visible;
    rig.packed.visible=!!carry;
    tube.visible=rig.mount.visible=!carry;
    if(carry) {
      // Anchor to the displayed soldier even during the transition into a file.
      const p=bearer.position;
      const px=p.x/scale,pz=p.z/scale;
      rig.packed.position.set(px*Math.cos(yaw)-pz*Math.sin(yaw)+.185,
        (p.y-root.position.y)/scale+1.18,px*Math.sin(yaw)+pz*Math.cos(yaw)-.483);
      rig.packed.rotation.z=-.13;
    }
    tube.position.y=.125-kick*.061;
  } else {
    const dist = rig.lastX===null ? 0 : (x-rig.lastX)*Math.sin(yaw)+(z-rig.lastZ)*Math.cos(yaw);
    rig.lastX=x;
    rig.lastZ=z;
    if(dt && Math.abs(dist)<4 && !u.abandoned)rig.travel+=dist/(scale*rig.wheelR);
    for(const wheel of rig.wheels)wheel.rotation.x=rig.travel;
    const open=moving ? 0 : 1-Math.min(1, (u.setupTicks || 0)/rig.setupTime);
    for(let n=0;n<rig.trails.length;n++){
      const trail=rig.trails[n];
      trail.rotation.set(.073+(rig.openAngle-.073)*open,(n===0?1:-1)*(-.075+open*.462),0,'YXZ');
    }
    const slide=(u.variant==='field_gun' ? .369 : .264)*kick;
    tube.position.z=-slide*Math.cos(tube.rotation.x);
    tube.position.y=(u.variant==='field_gun'?1.15:.96)+slide*Math.sin(tube.rotation.x);
  }
  if (u.abandoned && !rig.lost) {
    rig.lost=true;
    root.traverse(child=>{if(child.isMesh)child.material.color.setScalar(.321);});
  }
}

export function muzzleWorld(rig) {
  return rig.tube.localToWorld(rig.muzzle.clone());
}
