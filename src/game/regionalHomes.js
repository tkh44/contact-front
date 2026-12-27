// Plot-specific rooflines. Dimensions are in the same local metres as the
// cottage walls. Keep the floor openings, collision envelope and six PBR
// batches shared with the original houses, including the fracture path.
import { Vector3 } from 'three';

const profiles = {
  // Parkway loggias, CCC workshops and broad timber trusses.
  town_chalet_n1: ['truss', 3.45, -.25],
  town_chalet_n2: ['lights', 3.48, -.48],
  town_chalet_w2: ['truss', 2.55, -2.15],
  town_cabin_e1: ['lantern', 1.16, -1.32],
  town_outfitter_e2: ['truss', 2.73, 1.88],
  town_river_inn: ['truss', 4.12, 0],
  park_gatehouse: ['lantern', 1.35, 0],
  bypass_overlook_post: ['monitor', 2.92, 0],
  gorge_tool_shed: ['lights', 3.11, -.4],
  ravine_watch_cabin: ['truss', 2.78, .8],
  hq_ranger_annex: ['monitor', 4.06, 0],
  hq_motor_pool: ['lights', 5.28, 0],
  riverfront_boathouse: ['monitor', 3.95, 0],
  // The agricultural lofts of Orchard Vale have loading gables. The
  // dovecote and the cider press vent above the ridge.
  mill_house: ['loft', 2.23, -1.95],
  cider: ['monitor', 3.26, -.76],
  porter: ['truss', 2.69, -1.3],
  dairy: ['lights', 3.54, -.9],
  dovecote: ['lantern', 1.52, 0],
  crofter: ['loft', 2.08, 1.65],
  depot: ['lights', 3.24, -.37],
  // Axle's market streets, canal and goods yard.
  vestry: ['lantern', 1.04, -.84],
  smithy: ['monitor', 4.53, 0],
  apothecary: ['loft', 2.51, 0],
  rectory: ['loft', 2.1, -1.98],
  toll: ['lantern', 1.16, 0],
  cooper: ['loft', 2.93, 1.1],
  station: ['monitor', 3.69, -.65],
  vale_station: ['loft', 2.35, 1.52],
  wheel: ['lights', 3.34, -.7],
  weigh: ['lights', 3.87, 0],
  gatehouse: ['lantern', 1.24, -.57],
  south: ['loft', 2.7, -1.31],
  pear: ['monitor', 3.16, 0],
  // Only longitudinal roofs take fittings here. The other cottages carry
  // the district's transverse hips and an independently rotated stove vent.
  house_nb_west: ['loft', 2.41, .78],
  house_silo_mill: ['monitor', 4.5, -.3],
  house_stock: ['loft', 2.54, -1.42],
  house_station: ['lights', 3.72, 0],
  house_pump: ['lights', 3.17, -.3],
  house_rail: ['monitor', 3.67, -.69],
  house_hwy_ne: ['lights', 4.03, -.57],
};

const wood=[.33,.25,.18], shadow=[.094,.099,.1], bone=[1.06,1.14,1.25];
const zinc=[1.15,1.19,1.13], pine=[.46,.66,.62], lead=[.52,.55,.63];
const v=(x,y,z)=>new Vector3(x,y,z);
const shade=(c,k)=>c.map(x=>x*k);

export function roofProfile(id) {
  return profiles[id];
}

// Ridge monitor with louvres or a square dovecote with a hipped cap.
function vent({box,face,rail},H,half,x,tower,paint) {
  const depth=tower?half:.98, sill=H+.05, top=H+(tower?1.02:.77);
  box('wood',paint,x,H-.38,0,half*2,.97,depth*2);
  box('wood',shadow,x,(top+sill)/2,0,half*2,top-sill,depth*2);
  for(let side=0;side<4;side++) {
    const yaw=side*Math.PI/2, c=Math.cos(yaw),s=Math.sin(yaw);
    const w=side%2?depth:half,d=side%2?half:depth;
    const put=(tint,u,y,z,a,b,h,pitch=0)=>box('wood',tint,x+c*u+s*(d+z),y,c*(d+z)-s*u,a,b,h,yaw,pitch);
    const bays=Math.ceil(w*1.52);
    for(let i=0;i<=bays;i++)put(bone,(2*i/bays-1)*w,(top+sill)/2,.035,.116,top-sill,.15);
    for(let i=1;i<=3;i++)put(tower?paint:pine,0,sill+(top-sill)*i/4,.048,2*w,.084,.16,.38);
    for(const y of [sill,top]) put(bone,0,y,.055,2*w+.25,.126,.18);
  }
  if(tower) {
    const cap=v(x,H+1.73,0);
    for(let k=0;k<4;k++) {
      const corner=i=>v(x+(i%4<2?-1:1)*(half+.25),top+.06,(i%4===0||i%4===3?-1:1)*(half+.25));
      const a=corner(k),b=corner(k+1);
      face('roof',pine,a,b,cap,cap);
      rail('roof',zinc,a,cap,.09);
    }
    box('roof',zinc,x,H+1.78,0,.23,.19,.23);
  } else {
    for(const s of [-1,1]) {
      box('roof',lead,x,top+.19,s*.61,half*2+.52,.13,1.31,0,s*.26);
      const a=v(x+s*half,top,-s*depth),b=v(x+s*half,top,s*depth),c=v(x+s*half,top+.33,0);
      face('wood',paint,b,a,c,c);
    }
    box('roof',zinc,x,top+.38,0,half*2+.61,.13,.17);
  }
}

// The valley of the cross gable ends inside the original roof. Its two
// independent slopes meet on a flashed ridge, with a full triangular front.
function gable({box,face,rail},H,D,w,x,loft,paint,metal) {
  const z=D+.17, beam=5.64, peak=H-.047, rise=peak-beam;
  const run=z+.46,centre=run/2, grade=(H-5.35)/(D+.4);
  const pitch=Math.atan2(rise,w), length=Math.hypot(w,rise);
  const front=(u,y,d=0)=>v(x+u,y,z+d);
  const timber=loft?paint:wood;
  box('wood',timber,x,5.39,z-.7,w*2,.51,1.4);
  face('wood',timber,front(-w,beam),front(w,beam),front(0,peak),front(0,peak));
  box('wood',wood,x,beam,z+.075,w*2+.25,.17,.19);
  for(const s of [-1,1]) {
    box('roof',metal,x+s*w*.5,(peak+beam)/2,centre,length+.35,.135,run,0,0,-s*pitch);
    for(let i=1;i<=Math.floor(w/.62);i++){
      const t=i*.62/w;
      box('roof',shade(metal,1.25),x+s*w*t,peak+.092-rise*t,centre,.045,.062,run-.06,0,0,-s*pitch);
    }
    // Zinc valley flashing follows the line where the two pitches meet.
    const valley=u=>v(x+s*u*w,peak+.095-u*rise,(H-peak+u*rise)/grade);
    rail('roof',zinc,valley(0),valley(1.035),.138,.074);
    box('wood',loft?bone:wood,x+s*w*.5,(peak+beam)/2,z+.465,length+.36,.172,.141,0,0,-s*pitch);
    const tip=front(s*(w-.1),beam,-.02);
    rail('wood',bone,tip,front(0,peak-.04,-.02),.12);
    if(!loft)rail('wood',bone,front(s*w*.63,beam+.05,.11),front(0,peak-.34,.11),.122);
  }
  box('roof',zinc,x,peak+.11,centre,.155,.14,run+.05);
  if(loft) {
    box('wood',shadow,x,6.01,z+.11,1.81,1.37,.08);
    for(let i=-3;i<=3;i++)box('wood',shade(paint,i%2?1:.78),x+i*.24,6.01,z+.17,.23,1.28,.085);
    for(const s of [-1,1])box('wood',bone,x,6.01+s*.52,z+.24,1.73,.11,.065);
    rail('wood',bone,front(-.77,5.51,.237),front(.77,6.51,.237),.104);
    box('wood',wood,x,6.97,z+.38,.16,.19,1.57);
    box('roof',lead,x,6.78,z+1.03,.17,.29,.13);
  } else {
    box('wood',bone,x,(beam+peak)/2,z+.11,.17,rise,.15);
    for(const s of [-1,1]) {
      // Recessed three-light fan with a heavy king post.
      const u=s*w*.51;
      const a=front(0,beam+.09,.043),b=front(u,beam+.09,.043),c=front(0,peak-.42,.043);
      face('glass',bone,s>0?a:b,s>0?b:a,c,c);
      box('wood',wood,x+u*.47,beam+.39,z+.095,.065,.67,.08);
    }
  }
}

export function regionalRoof(kit,profile,H,D,paint) {
  const [form,w,x]=profile;
  kit.group.userData.roofForm=form;
  if(form==='truss'||form==='loft') gable(kit,H,D,w,x,form==='loft',paint,form==='loft'?lead:pine);
  else if(form==='lights') {
    const pitch=Math.atan2(H-5.35,D+.4),z=D*.49,y=H-z*Math.tan(pitch);
    const n=Math.ceil(w*1.75);
    kit.box('roof',lead,x,y+.134,z,w*2,.16,2.21,0,pitch);
    for(const s of [-1,1]) {
      kit.box('roof',zinc,x,y+.278-s*.987*Math.sin(pitch),z+.04+s*.987*Math.cos(pitch),2*w+.04,.064,.09,0,pitch);
      kit.box('roof',zinc,x+s*w,y+.278,z+.04,.079,.068,2.04,0,pitch);
    }
    for(let i=0;i<n;i++) {
      const u=x+w*((2*i+1)/n-1);
      kit.box('glass',i%3?[1.86,2.15,2.28]:[1.31,1.67,1.92],u,y+.227,z+.03,2*w/n-.068,.06,1.94,0,pitch);
      if(i)kit.box('roof',zinc,u-w/n,y+.278,z+.04,.06,.058,2.04,0,pitch);
      kit.box('roof',zinc,u,y+.282,z+.04,2*w/n,.056,.066,0,pitch);
    }
  } else vent(kit,H,w,x,form==='lantern',paint);
}
