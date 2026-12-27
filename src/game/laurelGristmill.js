// West Prong undershot mill. The house follows the garrison footprint. The
// headstock and bearings span the shallow bank to reach the running water.
import * as THREE from 'three';
import { houseKit } from './village.js';
import { millWheelSite } from './westProng.js';

const v = (x,y,z) => new THREE.Vector3(x,y,z);
const shade = (c,f) => c.map(a => a*f);
const sides = [-1,1];
const oak = [.54,.39,.27], heartwood = [.33,.22,.16], tar = [.13,.106,.093];
const red = [1.04,.23,.16], trim = [1.42,1.6,1.56], slate = [1.08,1.12,1.3];
const stone = [.89,.91,.91], iron = [.24,.25,.26], zinc = [1.1,1.35,1.22];

// Folded seams and battens break up both long slopes in the tactical view.
function roof(kit, x, z, half, length, peak, rise, yaw=0) {
  const { box, rand } = kit;
  const angle = Math.atan2(rise,half), run = Math.hypot(half,rise);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  function panel(color, u, h, d, w, t, depth, pitch) {
    box('roof',color,x+u*c+d*s,h,z+d*c-u*s,w,t,depth,yaw,pitch);
  }
  const count = Math.ceil(length/.62), pitch = length/count;
  for (const side of sides) {
    const y = peak-rise/2, d = side*half/2;
    for (let i=0; i<count; i++) {
      const u = (i+.5)*pitch-length/2;
      panel(shade(zinc,.76+rand()*.3),u,y,d,pitch+.004,.095,run,side*angle);
      panel(slate,u-pitch/2,y+.059,d,.041,.091,run,side*angle);
    }
    panel(iron,0,peak-rise-.05,side*half,length,.19,.12,0);
    for (const end of sides) panel(slate,end*length/2,y-.035,d,.135,.235,run+.11,side*angle);
  }
  panel(slate,0,peak+.04,0,length+.2,.15,.34,0);
}

function millHouse(b) {
  const kit = houseKit(b, 'gristmill');
  const {box,rail,rand} = kit;
  const W = b.width/2, D = b.depth/2, ridge = b.height, eaves = 5.12;
  box('wood',heartwood,0,2.69,0,b.width-.17,4.78,b.depth-.17);
  for (let side=0; side<4; side++) {
    const yaw = side*Math.PI/2, c = Math.cos(yaw), s = Math.sin(yaw);
    const half = side%2 ? D : W, depth = side%2 ? W : D;
    const put = (k,color,u,y,d,w,h,t,roll=0) =>
      box(k,color,u*c+s*(depth+d),y,c*(depth+d)-u*s,w,h,t,yaw,0,roll);
    // Faded vertical siding, dark board joints, projecting water table.
    const count = Math.round(half*6), step = 2*half/count;
    for (let i=0; i<count; i++) {
      const u = -half+(i+.5)*step;
      const top = side%2 ? ridge-(ridge-eaves)*(Math.abs(u)+step/2)/half : eaves-.04;
      put('wood',shade(red,.68+.4*rand()),u,(top+.51)/2,-.043,step-.012,top-.51,.117);
    }
    for (const sign of sides) put('wood',trim,sign*(half-.088),2.77,.043,.173,4.51,.14);
    for (const y of [.58,3.02,4.93]) put('wood',heartwood,0,y,.04,2*half,.17,.17);
    // Match the three opening stations of the cutaway and firing-port code.
    for (let i=-1; i<=1; i++) for (let level=0; level<2; level++) {
      const x = i*(2*half-.8)/3, y = 1.86+level*2.19;
      if (i===0 && (!side || side===2 && !level)) continue;
      put('wood',tar,x,y,.053,1.47,1.67,.09);
      put('glass',level ? [1.24,1.11,.91] : [.69,.83,.83],x,y,.105,1.22,1.33,.061);
      for (const sign of sides) {
        put('wood',trim,x+sign*.638,y,.154,.096,1.49,.105);
        put('wood',trim,x,y+sign*.706,.163,1.47,.103,.156);
        put('wood',trim,x,y+sign*.219,.153,1.2,.032,.041);
      }
      put('wood',trim,x,y,.152,.048,1.39,.047);
      put('wood',oak,x,y-.792,.21,1.58,.103,.29);
    }
    if (side%2) {
      const apex = v(s*W,ridge,0);
      kit.face('wood',red,v(s*W,eaves,s*D),v(s*W,eaves,-s*D),apex,apex);
      for (const sign of sides) {
        rail('wood',heartwood,v(s*(W+.06),ridge-.13,0),v(s*(W+.06),eaves-.13,sign*D),.16,.234);
      }
      put('wood',tar,0,6.02,.065,1.49,.96,.14);
      for (let i=0;i<5;i++) put('wood',oak,0,5.68+i*.16,.157,1.46,.095,.15);
    }
  }
  roof(kit,0,0,D+.55,2*W+.92,ridge,(ridge-eaves)*(D+.55)/D);

  // Hoist gable, loading doors and a small pent roof over the loading stage.
  for (let i=-5;i<=5;i++) {
    const h = 2.33-Math.abs(i)*.21;
    box('wood',shade(red,.8+.21*rand()),i*.287,4.8+h/2,D-1.25,.282,h,3.45);
  }
  const apex = v(0,7.28,D+.464);
  kit.face('wood',red,v(-1.59,6.03,D+.464),v(1.59,6.03,D+.464),apex,apex);
  for (const sign of sides) rail('wood',heartwood,v(0,7.17,D+.5),v(sign*1.59,5.93,D+.5),.154,.186);
  roof(kit,0,D-1.52,1.86,4.75,7.28,1.44,Math.PI/2);
  for (const level of [0,1]) {
    const d = D+(level ? .52 : .1), y = level ? 4.82 : 1.81;
    const w = level ? 1 : 1.34, h = level ? 1.98 : 2.33;
    box('wood',tar,0,y,d,2*w+.19,h+.22,.15);
    for (const side of sides) {
      for (let j=0;j<5;j++) box('wood',shade(oak,.9+.45*rand()),side*w*(j+.5)/5,y,d+.09,w/5-.01,h,.083);
      for (const sign of sides) box('wood',heartwood,side*w/2,y+sign*(h/2-.2),d+.18,w-.02,.112,.107);
      box('wood',heartwood,side*w/2,y,d+.18,.121,Math.hypot(w-.1,h-.48),.09,0,0,-side*Math.atan2(w-.1,h-.48));
      box('wood',trim,side*(w+.06),y,d+.12,.13,h+.15,.17);
    }
    box('wood',trim,0,y+h/2+.07,d+.11,2*w+.37,.15,.19);
    for (const sign of sides) {
      box('wood',iron,sign*.12,y,d+.179,.085,.265,.092);
      for (const edge of sides) box('wood',iron,sign*w*.82,y+edge*(h/2-.2),d+.248,w*.39,.064,.041);
    }
  }
  box('wood',heartwood,0,6.31,D+1.07,.22,.26,2.81);
  box('wood',iron,0,6.09,D+2.24,.19,.33,.33);
  box('wood',tar,0,5.27,D+2.24,.042,1.52,.042);
  box('wood',iron,.056,4.51,D+2.24,.193,.076,.081);
  box('wood',iron,.129,4.55,D+2.24,.068,.125,.081);
  box('roof',slate,0,3.36,D+.98,7.31,.14,2.45,0,.16);
  for (const side of sides) {
    const x=side*3.19;
    box('wood',oak,x,1.79,D+1.87,.235,2.8,.235);
    rail('wood',heartwood,v(x,2.31,D+1.87),v(side*2.36,3.1,D+1.87),.135);
  }
  box('wood',heartwood,0,3.02,D+1.87,7.12,.246,.223);
  for (let i=0;i<9;i++) box('wood',shade(oak,1+rand()*.27),0,.746,D+.14+.252*i,7.16,.19,.245);
  box('wood',heartwood,0,.39,D+2.22,7.12,.56,.17);
  box('wood',oak,0,.657,D+2.56,3.54,.153,.54);
  for (const sign of sides) {
    // Grain bins, banding, and slatted lids left clear of the front door.
    const x = 2.4*sign;
    box('wood',heartwood,x,1.25,D+.81,.99,.83,.93);
    for (let j=0;j<5;j++) box('wood',oak,x+.19*(j-2),1.69,D+.81,.176,.074,.93);
    for (const edge of sides) box('wood',oak,x+edge*.416,1.26,D+1.285,.088,.83,.065);
    for (const y of [.95,1.55]) box('wood',iron,x,y,D+.81,1.01,.047,.963);
  }

  // Quarry-stone chimney with a stepped cap and twin flue liners.
  box('cast',stone,-4.59,6.74,1.26,1.18,3.21,1.04);
  for (let i=0;i<8;i++) for (const side of sides) {
    box('cast',shade(stone,.67+rand()*.58),-4.59+side*.32,6.31+i*.253,1.26,.63,.244,1.11+rand()*.09);
  }
  box('cast',slate,-4.59,8.35,1.26,1.51,.21,1.43);
  for (const side of sides) box('wood',tar,-4.59+side*.288,8.54,1.26,.41,.28,.46);
  return kit.finish();
}

function paddleWheel(b, radius) {
  const kit = houseKit(b,'wheel');
  const {box} = kit;
  const step = Math.PI/16, rim = radius-.25;
  for (let i=0; i<32; i++) {
    const a = i*step;
    const radial = (color,r,z,w,h,d,angle=0) =>
      box('wood',color,r*Math.cos(a),r*Math.sin(a),z,w,h,d,0,0,a+angle);
    for (const sign of sides) {
      const z = sign*1.13;
      radial(oak,rim,z,.42,2*rim*Math.tan(step/2)+.04,.21);
      radial(iron,rim+.19,z,.078,.825,.25);
      radial(tar,rim,z+sign*.117,.075,.076,.049);
      if (i%4===0) {
        radial(oak,rim/2,z,.1+rim,.247,.233);
        radial(tar,rim,z+sign*.133,.15,.15,.068);
      }
      radial(heartwood,rim-.19,z,.107,.758,.23);
    }
    radial(i%3 ? oak : [.79,.59,.42],radius-.32,0,.62,.11,2.18,.13);
    radial(heartwood,radius-.051,0,.087,.17,2.22,.13);
    radial(heartwood,radius-.62,0,.109,.738,2.22);
  }
  for (const sign of sides) for (let i=0;i<4;i++) {
    box('wood',heartwood,0,0,sign*1.13,1.14,.52,.51,0,0,i*Math.PI/4);
    box('wood',iron,0,0,sign*1.43,.78,.335,.122,0,0,i*Math.PI/4);
  }
  return kit.finish();
}

export function buildGristmill(b, groundY) {
  const site = millWheelSite(b), radius = 4.24;
  const water = site.y-groundY, hub = water+radius-.22;
  const base = houseKit(b,'waterworks');
  const {box,rand} = base;
  // Steps in the old stone work seat both variants on the same sloping bank.
  box('cast',stone,0,-1.13,0,b.width-.22,3.22,b.depth-.22);
  for (let row=0;row<8;row++) {
    const y = .343-row*.364;
    for (let i=0;i<14;i++) {
      const x=(i-6.5)*.904+(row%2)*.23;
      box('cast',shade(stone,.6+rand()*.62),x,y,-4.428,.894,.352,.29+rand()*.17);
    }
    for (const sign of sides) for (let i=0;i<10-row;i++) {
      box('cast',shade(stone,.59+rand()*.52),sign*6.39,y,-4.13+i*.916,.31+rand()*.12,.356,.912);
    }
  }
  const end = site.offset-site.bearingReach;
  for (const z of [-9.72,end]) for (const side of sides) {
    const x=side*(z===end ? site.pierOffset : 1.8);
    for (let row=0;row<6;row++) box('cast',shade(stone,.55+rand()*.41),x,water-1.04+.32*row,z,1.01-row*.045,.32,1.32-row*.07);
  }
  const footing=base.finish();
  const gallery=houseKit(b,'machinery');
  const timber = (color,...args) => gallery.box('wood',color,...args);
  // A short open-sided gallery carries the shaft out to its in-stream bearing.
  for (const side of sides) {
    const x=side*1.8;
    for (const z of [-4.89,-7.31,-9.72]) {
      timber(oak,x,water+2.65,z,.29,5.01,.29);
      gallery.rail('wood',heartwood,v(x,water+.21,z),v(x,.25,z+2.14),.205);
    }
    timber(heartwood,x,.18,-7.3,.32,.38,5.95);
    timber(oak,x,1.63,-7.3,.158,.157,5.94);
    timber(oak,x,1.16,-7.3,.117,.11,5.94);
    timber(oak,x,2.45,-7.3,.22,.3,5.99);
  }
  for (let i=0;i<22;i++) timber(shade(oak,.83+rand()*.41),0,.41,-4.6-i*.255,4.03,.17,.241);
  roof(gallery,0,-7.23,2.34,6.5,3.69,1.02,Math.PI/2);
  for (const z of [-9.72,-7.31]) for (const sign of sides) {
    timber(iron,sign*1.8,.11,z,.33,.104,.36);
    timber(iron,sign*1.8,2.43,z,.33,.104,.36);
  }
  for (const sign of sides) {
    gallery.rail('wood',heartwood,v(sign*site.pierOffset,water+.65,end),v(sign*.63,hub-.23,end),.33);
    gallery.rail('wood',oak,v(sign*.92,water+1.12,end),v(0,hub-.3,end),.18);
    timber(iron,sign*.66,hub-.2,end,.11,.43,.61);
  }
  for (const z of [end,-9.72]) {
    timber(oak,0,hub-.32,z,z===end ? 2.42 : 3.86,.356,.54);
    timber(iron,0,hub,z,.81,.58,.61);
  }
  for (const angle of [0,Math.PI/4]) timber(heartwood,0,hub,(end-4.77)/2,.475,.475,-end-3.82,0,0,angle);
  for (let i=0;i<4;i++) timber(iron,0,hub,end-.493,.5,.23,.083,0,0,i*Math.PI/4);
  const drive=gallery.finish(), wheel=paddleWheel(b,radius);
  wheel.position.set(0,hub,site.offset);
  drive.add(wheel);
  return {house:millHouse(b), footing, drive, wheel};
}
