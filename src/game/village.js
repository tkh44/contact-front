// Two-storey exteriors dimensioned to the garrison footprint. Bake surfaces
// by material, sharing the six physical texture sets of the original cottage.
import * as THREE from 'three';
import { roofProfile, regionalRoof } from './regionalHomes.js';
import { finishFacade } from './buildingFinish.js';
import { motorCourt } from './motorCourt.js';

const types = {
  post_office:'post', bakery:'baker', mill_house:'mill', depot:'depot',
  orchard:'orchard', cider:'cider', porter:'lodge', station:'station', garden:'garden',
  dairy:'dairy', dovecote:'dovecote', crofter:'croft', shepherd:'shepherd',
  house_nb_west:'mill', house_nb_east:'lodge', house_street_w1:'post',
  house_street_w2:'cider', house_hwy_ne:'depot', house_silo_mill:'station',
  house_sb_west:'garden', house_sw_farm:'dairy'
};
// Linear multipliers for patinated zinc, timber and lime plaster.
const zinc=[1.2,1.2,1.15], blue=[1.3,.94,1.52], slate=[1.35,.78,.88], copper=[1.2,1.64,1.17];
const tile=[1.02,.255,.16], sienna=[.71,.20,.12], honey=[1.28,.56,.23];
const cream=[1.21,1.29,1.42], chalk=[1.08,1.17,1.35], dark=[.16,.155,.12], oak=[.42,.32,.23];
const green=[.12,.51,.49], red=[.78,.14,.095], navy=[.135,.32,.44], iron=[.36,.39,.43];
// Roof, hip return in metres, woodwork, plaster, number of dormers.
const styles = {
  post:[blue,4.7,navy,chalk,1], baker:[tile,0,red,[1.12,.89,.58],0],
  mill:[zinc,0,green,cream,2], depot:[slate,2.2,navy,cream,0],
  orchard:[sienna,3.6,green,chalk,2], cider:[copper,0,green,[.87,1,.75],1],
  lodge:[honey,4.9,oak,chalk,0], station:[zinc,0,red,chalk,0],
  garden:[honey,0,green,[.94,1.13,.88],2], dairy:[tile,2.5,navy,cream,1],
  dovecote:[slate,4.6,green,chalk,0], croft:[copper,0,oak,[.94,.88,.79],1],
  shepherd:[sienna,1.8,red,[1.1,1,.84],2]
};

const base = {wood:0xb39773, plaster:0xd7c8a8, cast:0x938f86, brick:0x974d31, roof:0x456963, glass:0x2e4249};
const repeat = {cast:3.36,brick:2.24,wood:1.55,glass:1.6,roof:2.3,plaster:2.5};
const tint = (c,f) => c.map(v=>v*f);
const v = (x,y,z) => new THREE.Vector3(x,y,z);
const unit = new THREE.BoxGeometry();
const {position,normal,uv} = unit.attributes;

// Reuse the existing maps without blocking a mission on an asset download.
// Each UV repeat has the same physical size on a sill and on a long wall.
export function dressHouse(group, library) {
  for (const mesh of group.children) {
    const src = library.getObjectByName('rural_house_'+mesh.name)?.material;
    if (!src) continue;
    mesh.material.dispose();
    mesh.material = src.clone();
    finishFacade(mesh.name,mesh.material);
    mesh.material.vertexColors = true;
  }
}

// Five split doors, a braced hayloft, and paired louvred ridge vents. All
// parts use the existing house batches so breaches also cut the front.
function stableFront({box,rail},W,D,high) {
  const wood=(c,x,y,z,...size)=>box('wood',c,x,y,D+z,...size);
  const end=(x,y,z)=>v(x,y,D+z);
  const bay=(2*W-.4)/5;
  wood(dark,0,2.84,-.15,W*2,4.99,.28);
  for(let i=-2;i<=2;i++) {
    const x=i*bay;
    for(let j=-3;j<=3;j++) {
      wood(tint(oak,j%2?.92:1.09),x+j*.282,1.02,.034,.277,1.24,.11);
      wood(tint(red,j%2?.58:.51),x+j*bay/7,4.09,.046,bay/7-.009,2.38,.13);
    }
    for(const side of [-1,1]) {
      wood(cream,x+side*1.05,1.6,.115,.121,2.46,.19);
      wood(oak,x,1.02+side*.526,.121,1.98,.124,.123);
    }
    rail('wood',cream,end(x-.93,.52,.18),end(x+.93,1.53,.18),.113);
    for(let n=-3;n<=3;n++) wood(iron,x+n*.24,2.2,.069,.042,1.06,.05);
    wood(cream,x,1.67,.13,2.14,.13,.21);
    if(i) {
      wood(dark,x,4.18,.145,1.23,.84,.079);
      for(let n=-2;n<=2;n++) wood(oak,x,4.18+n*.142,.208,1.21,.057,.18);
    }
  }
  for(let i=-2;i<=3;i++) {
    const x=(i-.5)*bay;
    wood(oak,x,2.73,.127,.21,5.22,.32);
    rail('wood',oak,end(x,2.31,.22),end(x,2.86,.58),.16);
  }
  for(const s of [-1,1]) {
    wood(oak,.63*s,4.06,.226,1.22,1.99,.136);
    rail('wood',cream,end(s*1.13,3.19,.32),end(s*.09,4.91,.32),.135);
    const x=s*3.52;
    box('wood',dark,x,high+.27,0,1.46,1.39,1.44);
    for(let j=0;j<4;j++)box('wood',cream,x,high+.14+j*.204,0,1.57,.079,1.54);
    for(const d of [-1,1]) box('roof',slate,x+d*.49,high+1.03,0,1.1,.11,1.99,0,0,-d*.38);
  }
  box('roof',zinc,0,2.93,D+.3,W*2+.2,.09,.78,0,.19);
  wood(oak,0,2.81,.64,W*2+.22,.13,.14);
  // Shallow, ribbed aprons carry each stall across the foundation sill.
  for(let j=-2;j<=2;j++)
    box('cast',tint(oak,1.46),j*bay,.115,D+.69,bay-.028,.19,1.61,0,.268);
}

// A shared deep veranda, with posts set in stone and a clear central bay.
function timberPorch({box,rail},D,half,roof,paint) {
  for(const s of [-1,1]) {
    for(const x of [s*half,s*1.61]) {
      box('wood',paint,x,1.58,D+1.29,.2,2.22,.22);
      box('cast',chalk,x,.27,D+1.29,.43,.72,.42);
      rail('wood',oak,v(x,1.98,D+1.29),v(x-Math.sign(x)*.59,2.69,D+1.29),.14);
    }
    for(const y of [.62,1.24]) box('wood',paint,s*(half+1.61)/2,y,D+1.29,half-1.61,.12,.18);
    for(let j=1;j<10;j++) box('wood',oak,s*(1.61+(half-1.61)*j/10),.92,D+1.29,.069,.62,.074);
  }
  box('wood',oak,0,2.64,D+1.29,half*2+.49,.21,.24);
  box('roof',roof,0,2.86,D+.73,half*2+.77,.14,1.83,0,.19);
}

export function villageHouse(b) {
  const id=b.id.replace(/^bldg_/,''), type=b.style || types[id] || 'croft';
  const shopfront={
    town_chalet_n2:[copper,2.2,green,[1.07,.96,.78],1],
    town_outfitter_e2:[blue,0,navy,chalk,2],
    riverfront_boathouse:[sienna,0,green,cream,1],
    parkway_diner:[zinc,2.1,red,chalk,0],
    town_shop_w1:[tile,0,oak,[1.12,.89,.58],1]
  }[id];
  const chalet={
    town_chalet_n1:[copper,1.34,oak,[.94,.76,.58],0],
    town_chalet_w2:[slate,0,oak,[.86,.72,.57],0],
    town_cabin_e1:[copper,3.15,green,cream,1]
  }[id];
  // Keep the common footprint and openings while varying repeated trades.
  const frontage={
    shepherd:[zinc,0,red,[1.14,.97,.73],0],
    square:[sienna,2.3,green,[1.09,1.05,.86],2],
    shop:[blue,3.2,navy,chalk,1],
    lock:[zinc,1.8,navy,cream,2],
    apiary:[sienna,0,green,[1.17,1.06,.73],1],
    wheel:[slate,3.1,oak,cream,1],
    weigh:[blue,2.6,navy,cream,1],
    gate:[sienna,0,green,cream,2],
    stables:[zinc,0,oak,[.52,.195,.135],0],
    pear:[copper,1.8,oak,chalk,1]
  }[id];
  // Local finishes distinguish the park's cedar and painted metal from
  // the clay pantiles of the vale and weathered slate in the canal parish.
  const local={
    town_river_inn:[slate,1.8,green,[.91,.73,.57],0],
    hq_ranger_annex:[copper,1.56,green,[.75,.7,.58],0],
    park_gatehouse:[copper,1.31,green,[.99,.9,.73],0],
    ravine_watch_cabin:[zinc,0,oak,[.72,.55,.39],0],
    bypass_overlook_post:[blue,1.64,navy,[.86,.95,.9],0],
    hq_motor_pool:[zinc,0,green,chalk,0],
    porter:[sienna,1.31,green,[1.03,.98,.75],0],
    rectory:[slate,2.1,navy,[1.04,1.01,.83],0],
    vestry:[sienna,3.62,oak,[1.12,1.03,.92],0],
    apothecary:[tile,2.35,green,cream,0],
    smithy:[slate,0,oak,[.72,.7,.63],0],
    gatehouse:[copper,2.71,navy,[.91,1.03,.87],0],
    south:[sienna,1.49,red,[.94,.86,.74],0]
  }[id];
  const [roof,hip,paint,lime,dormers]=local || shopfront || chalet || frontage || styles[type];
  // The orchard weigh station and Axle freight office share a simulation id.
  const profile=roofProfile(id==='station' && !b.style ? 'vale_station' : id);
  const park=/^(town_|park_|parkway_|bypass_|gorge_|ravine_|hq_|riverfront_)/.test(id);
  const gallery=['town_river_inn','hq_ranger_annex','ravine_watch_cabin','porter','rectory','house_stock'].includes(id);
  const tiled=roof===tile || roof===sienna || roof===honey;
  const timber=['mill','lodge','croft','garden','dovecote'].includes(type);
  const masonry=id==='stables'||['post','depot','station','baker','cider'].includes(type);
  const W=b.width/2, D=b.depth/2, eave=5.35, high=b.height-.12, peak=high-eave;
  const kit=houseKit(b,type);
  const {box,face,rail,rand}=kit;
  box('cast',[.6,.56,.52],0,-.19,0,2*W,.99,2*D);
  box('cast',chalk,0,.34,0,2*W+.19,.18,2*D+.19);
  box('wood',dark,0,eave-.06,0,2*W+.66,.21,2*D+.6);
  for (let side=0;side<4;side++) {
    if(!side && id==='stables') {
      stableFront(kit,W,D,high);
      continue;
    }
    const yaw=side*Math.PI/2,co=Math.cos(yaw),si=Math.sin(yaw);
    const along=side%2?D:W,front=side%2?W:D;
    const at=(x,y,z)=>v(co*x+si*(front+z),y,-si*x+co*(front+z));
    const put=(k,c,x,y,z,w,h,d,pitch=0,roll=0)=>box(k,c,...at(x,y,z),w,h,d,yaw,pitch,roll);
    const bays=along>=6.4?5:3, step=(2*along-.74)/bays;
    const count=(bays-1)/2;
    for (let floor=0;floor<2;floor++) {
      const y0=.43+floor*2.44;
      const brick=masonry && (floor===0 || type==='depot');
      const wall=(x,w,y,h)=>put(brick?'brick':'plaster',brick?chalk:lime,x,y+h/2,-.145,w,h,.29);
      for (let j=-count;j<=count;j++) {
        const x=j*step, entry=!side&&!floor&&!j;
        const shop=!side&&!floor&&(shopfront||type==='baker'||type==='post')&&!entry;
        const w=entry?1.68:shop?step-.43:1.24, h=entry?2.17:shop?1.62:1.38;
        const bottom=y0+(entry?0:shop ? .44:.66), mid=bottom+h/2;
        // Window openings go through the facade. The reveal, sash, glazing
        // and drip mould are on separate planes to cast real shadows.
        const gap=(step-w)/2;
        for (const dir of [-1,1]) wall(x+dir*(step+w)/4,gap,y0,2.44);
        if (!entry) wall(x,w,y0,bottom-y0);
        wall(x,w,bottom+h,y0+2.44-bottom-h);
        put(entry?'wood':'glass',entry?paint:tint(chalk,.58+rand()*.7),x,mid,-.2,w,h,.05);
        for (const dir of [-1,1]) {
          put('wood',paint,x+dir*w*.5,mid,-.045,.12,h+.17,.23);
          if (!entry && !shop && !masonry && (side%2===0 || type==='lodge')) {
            const sx=x+dir*(w*.5+.315);
            put('wood',paint,sx,mid,.063,.45,h,.094);
            for (const k of [-1,1]) put('wood',tint(paint,.53),sx,mid+k*.44,.123,.46,.096,.04);
            for (const k of [-1,0,1]) put('wood',tint(paint,.8),sx+k*.14,mid,.117,.019,h,.02);
          }
        }
        put('wood',entry?dark:cream,x,mid,-.104,.067,h,.12);
        put('wood',cream,x,bottom+h*.66,-.1,w,.067,.12);
        put('cast',chalk,x,bottom+h+.094,.03,w+.34,.155,.27);
        put('cast',entry?iron:cream,x,bottom-.036,.015,w+.33,.115,.43);
        if (entry) {
          for (const s of [-1,1]) {
            put('glass',chalk,x+s*.39,mid+.47,-.15,.59,.82,.075);
            put('wood',tint(paint,.71),x+s*.39,mid-.55,-.145,.58,.71,.08);
            put('roof',honey,x+s*.13,mid,-.055,.07,.24,.065);
          }
        }
      }
      for (const dir of [-1,1]) {
        wall(dir*(along-.185),.37,y0,2.44);
        if (timber) {
          put('wood',oak,dir*(along-.12),y0+1.22,.045,.25,2.44,.13);
          put('wood',oak,dir*(along-.57),y0+1.98,.048,.14,1.18,.12,0,-dir*.75);
        } else {
          for(let k=0;k<8;k++) put('cast',tint(lime,.79+rand()*.19),dir*(along-.2),y0+.155+k*.305,.015,k%2 ? .41:.56,.284,.13);
        }
      }
      put(timber?'wood':'cast',timber?oak:cream,0,y0+2.4,.022,along*2+.15,.15,.25);
      if (timber && floor) for (let j=-count;j<count;j++)
        put('wood',oak,(j+.5)*step,y0+1.21,.04,.135,2.36,.12);
    }
    put('wood',dark,0,eave-.13,.22,along*2+.88,.23,.42);
    put('roof',iron,0,eave-.12,.455,along*2+.82,.125,.13);
    if (!(side%2)) for (const dir of [-1,1]) {
      const x=dir*(along-.47);
      rail('roof',iron,at(x,.22,.17),at(x,eave-.56,.17),.112);
      rail('roof',iron,at(x,eave-.56,.17),at(x,eave-.09,.45),.114);
      for (const y of [1,2.74,4.45]) put('roof',dark,x,y,.155,.16,.075,.18);
    }
    if (side%2 && !hip) {
      face('plaster',lime,at(-along,eave,0),at(along,eave,0),at(0,high,0),at(0,high,0));
      for (const s of [-1,1]) rail('wood',paint,at(s*along,eave,.058),at(0,high-.08,.058),.19);
      for(let j=0;j<5;j++) put('wood',oak,0,eave+.46+.15*j,.06,1.08-j*.105,.098,.11);
    }
  }

  // Four roof planes meet on a shortened ridge for a hipped roof. Slates
  // overlap down the slope. Zinc sheets instead get raised standing seams.
  const A=W+.4, B=D+.4, R=A-hip, surface=tiled?'plaster':'roof';
  const firstRoofVertex=kit.vertexCount(surface);
  for (const s of [-1,1]) {
    const along=(u,t)=>v(s*u*(A-hip*t),eave+t*peak,s*B*(1-t));
    const end=(u,t)=>v(s*(A-hip*t),eave+t*peak,-s*u*B*(1-t));
    for (const plane of hip?[along,end]:[along]) {
      const a=plane(-1,0),z=plane(1,0);
      face(surface,tint(roof,.55),a,z,plane(1,1),plane(-1,1));
      // Folded standing seams run straight up the pitch and stop at
      // the hip. Spreading them from the ridge would create a radial fan.
      if (!tiled) {
        const half=plane===along?A:B, cut=plane===along?hip:B;
        const cols=Math.ceil(2*half/.68);
        for(let i=1;i<cols;i++){
          const u=i*2/cols-1;
          const t=cut?Math.min(1,(1-Math.abs(u))*half/cut):1;
          const endU=half===cut ? Math.sign(u) : u*half/(half-cut*t);
          const p=plane(u,0), q=plane(endU,t);
          p.y+=.048; q.y+=.048;
          rail('roof',tint(roof,1.18),p,q,.046,.075);
        }
      }
      const rows=tiled?15:1;
      for (let j=0;j<rows;j++) {
        const lo=j/rows,hi=(j+1)/rows;
        const span=plane(-1,lo).distanceTo(plane(1,lo));
        const cols=tiled?Math.max(1,Math.round(span/.54)):1;
        for (let k=0;k<cols;k++) {
          const left=2*k/cols-1, right=2*(k+1)/cols-1;
          const offset=tiled ? .052:.022;
          const a=plane(left+.001,lo), b=plane(right-.001,lo);
          const c=plane(right-.001,hi),d=plane(left+.001,hi);
          a.y+=offset;b.y+=offset;c.y+=.019;d.y+=.019;
          face(surface,tint(roof,tiled ? .75+rand()*.44:.92+rand()*.15),a,b,c,d);
          if (tiled) {
            const low=a.clone(),lowB=b.clone();low.y-=.047;lowB.y-=.047;
            face(surface,tint(roof,.49),low,lowB,b,a);
          }
        }
      }
      if (hip) rail(surface,tint(roof,1.2),a,plane(-1,1),.18,.17);
    }
    if (!hip) for(const dir of [-1,1]) rail('wood',cream,along(dir,0),along(dir,1),.16,.21);
  }
  box(surface,tint(roof,1.18),0,high+.075,0,2*R+.17,.18,.24);
  // A hip cap straddles the eave height. Keep the exact range so a
  // transverse roof rotates all four edges of its flashing together.
  kit.group.userData.roofSpan={surface,start:firstRoofVertex,end:kit.vertexCount(surface)};
  // Front dormers and flashed chimney stacks give landmarks a distinct
  // silhouette at the normal overhead play distance.
  if(profile) regionalRoof(kit,profile,high,D,paint);
  else for(let i=0;i<dormers;i++){
    const x=(i-(dormers-1)*.5)*W*.85,z=D*.66,y=high-.39;
    box('wood',paint,x,y-.52,z-1.03,2.18,1.12,2.13);
    box('glass',chalk,x,y-.48,z+.07,1.6,.83,.09);
    for(const k of [-1,0,1]) box('wood',cream,x+k*.8,y-.48,z+.14,.088,.91,.09);
    for(const k of [-1,1]) {
      box('wood',cream,x,y-.48+k*.442,z+.14,1.9,.09,.18);
      box('roof',tiled?zinc:roof,x+k*.63,y+.27,z-1.07,1.41,.115,2.84,0,0,-k*.39);
      box('wood',cream,x+k*.63,y+.24,z+.36,1.41,.16,.12,0,0,-k*.39);
    }
    face('wood',paint,v(x-1.1,y,z),v(x+1.1,y,z),v(x,y+.51,z),v(x,y+.51,z));
  }
  if(id==='stables') return kit.finish();
  const stacks=type==='baker'||type==='post' ? [-1,1] : [profile?.[2]>0||id==='town_river_inn'?-1:1];
  for(const s of stacks){
    const x=(profile ? .69:type==='post' ? .52:.62)*s*W, z=-D*(profile ? .49:.32);
    const h=high+(park ? .39:.62)+(type==='baker' ? .54:0);
    if(park && !shopfront) {
      // Broad fieldstone stacks with a slate rain hood.
      box('cast',iron,x,h-1.52,z,1.16,3,.94);
      for(let i=0;i<7;i++)box('cast',tint(iron,i%2?1.82:1.46),x,h-.18-i*.224,z,1.21,.202,1.02);
      for(const dir of [-1,1])box('cast',iron,x+dir*.46,h+.073,z,.14,.23,.73);
      box('roof',slate,x,h+.24,z,1.39,.126,1.27);
      continue;
    }
    box('brick',chalk,x,h-1.51,z,.88,3,.78);
    for (const [y,w] of [[-.37,.96],[-.17,1.05],[-.04,1.15]]) box('cast',chalk,x,h+y,z,w,.14,w-.12);
    for (const t of [-1,1]){
      box('brick',cream,x+t*.24,h+.18,z,.37,.43,.38);
      box('cast',dark,x+t*.24,h+.401,z,.28,.02,.29);
    }
  }
  // Split-face stone bases and deep skirting on raised ranger buildings.
  // Follow the existing foundation below grade at sloped doorways.
  if(park || gallery) {
    for(const s of [-1,1]) {
      const n=Math.ceil(W/1.32), unit=(W-1.47)/n;
      for(let j=0;j<n;j++)box('cast',tint(iron,1.22+rand()*.72),s*(1.47+(j+.5)*unit),-.083,D+.075,unit-.028,.74,.19);
    }
  }
  // Low herb beds beside farmhouse steps. Keep paths open, and draw
  // leaves and blooms as sloped faces in the same timber texture batch.
  const garden=['dovecote','orchard','garden','apiary','apothecary','cottage','pear','nursery','house_green','house_gardens','house_nb_east'].includes(id);
  if(garden) {
    const bedWidth=W-2.96;
    for(const s of [-1,1]) {
      const bx=s*(W-.83-bedWidth*.5),bz=D+.79;
      box('wood',dark,bx,-.024,bz,bedWidth,.61,.93);
      box('wood',tint(oak,1.56),bx,.14,bz+.47,bedWidth+.05,.39,.118);
      for(const t of [-1,1])box('wood',oak,bx+t*bedWidth*.5,.16,bz,.122,.49,1.09);
      for(let j=0;j<17;j++) {
        const x=bx+(j/17-.47)*bedWidth,z=bz+(rand()-.5)*.53,h=.43+.43*rand();
        const leaf=tint([.21,.44,.102],.57+rand()*.67);
        const angle=rand()*Math.PI,dx=Math.cos(angle)*.23,dz=Math.sin(angle)*.23;
        for(const t of [-1,1]) {
          const q=v(x+t*dx,h,z+t*dz);
          face('wood',leaf,v(x-dz,.26,z+dx),v(x+dz,.26,z-dx),q,q);
          face('wood',leaf,v(x+dz,.26,z-dx),v(x-dz,.26,z+dx),q,q);
        }
        if(rand()<.41)box('wood',s>0?[1.92,1.27,.27]:[1.74,.22,.09],x+dx,h-.04,z+dz,.13,.12,.14,j);
      }
    }
  }
  // Street-level fittings are kept shallow to preserve vehicle clearance.
  for(let i=0;i<3;i++) box('cast',park?tint(iron,1.64):chalk,0,-.164+i*.199,D+.87-i*.32,2.78-i*.18,.63-i*.122,1.02-i*.18);
  if (gallery) {
    timberPorch(kit,D,W-.74,roof,paint);
    // Projecting gallery with turned pickets and an open central bay.
    for(const s of [-1,1]){
      for(const x of [s*(W-.74),s*1.61]) {
        box('wood',paint,x,3.95,D+1.29,.17,2.42,.18);
        rail('wood',oak,v(x,4.42,D+1.29),v(x-s*.62,5.07,D+1.29),.136);
      }
      box('wood',paint,s*(W-.74),3.43,D+.67,.12,.115,1.3);
    }
    box('wood',paint,0,3.45,D+1.29,b.width-1.24,.14,.19);
    box('wood',oak,0,5.07,D+1.29,b.width-1.16,.17,.19);
    const n=Math.ceil((W-.74)/.31);
    for(let i=1-n;i<n;i++) box('wood',i%2?cream:paint,i*(W-.74)/n,3.06,D+1.29,.105,.78,.1);
    box('roof',roof,0,5.26,D+.78,b.width-.73,.17,1.84,0,.18);
  } else if (chalet || id==='shepherd') {
    const half=id==='town_chalet_w2'?W-.64:id==='shepherd'?3.31:W*.67;
    timberPorch(kit,D,half,tiled?zinc:roof,paint);
  } else if (id==='square') {
    // The Bell Inn has a weathered copper bellcote and a deep, timbered
    // gallery. All of it shares the six cottage batches and fractures.
    box('brick',chalk,0,high-.19,0,1.66,1.04,1.53);
    box('cast',cream,0,high+.34,0,1.94,.19,1.78);
    for (const s of [-1,1]) {
      for (const t of [-1,1]) box('wood',oak,s*.68,high+1.05,t*.61,.19,1.38,.19);
      box('roof',copper,s*.54,high+1.97,0,1.34,.16,2.08,0,0,-s*.57);
      box('wood',cream,0,high+1.62,s*.71,1.92,.17,.17);
    }
    box('roof',copper,0,high+2.34,0,.18,.16,2.14);
    for (const [y,w] of [[1.44,.4],[1.25,.56],[1.05,.66],[.91,.92],[.74,.19]])
      box('wood',honey,0,high+y,0,w,.19,w);
    box('wood',oak,0,2.85,D+.72,9.94,.22,1.55);
    for (const x of [-4.71,-1.64,1.64,4.71]) {
      box('wood',green,x,1.54,D+1.29,.22,2.67,.23);
      box('cast',chalk,x,.34,D+1.29,.37,.68,.4);
      for(const s of [-1,1]) rail('wood',oak,v(x,2.08,D+1.29),v(x+s*.63,2.81,D+1.29),.12);
    }
    for (let i=-16;i<=16;i++) box('wood',green,i*.293,3.39,D+1.39,.094,.92,.11);
    box('wood',cream,0,3.89,D+1.39,9.73,.13,.18);
    for (const s of [-1,1]) box('wood',green,s*4.69,3.89,D+.72,.13,.13,1.39);
  } else if (shopfront && type==='station') {
    // Outfitter porch with diagonal brackets, signboard and deep picture windows.
    const half=W-1.06;
    for(const side of [-1,1]) {
      const x=half*side;
      box('wood',paint,x,1.25,D+1.27,.18,2.5,.18);
      rail('wood',oak,v(x,1.75,D+1.27),v(x-side*.72,2.42,D+1.27),.16);
      box('cast',chalk,x,.31,D+1.27,.34,.62,.34);
    }
    box('roof',roof,0,2.63,D+.76,half*2+.72,.15,1.79,0,.235);
    box('wood',paint,0,2.34,D+1.54,half*2+.42,.25,.16);
    box('wood',cream,0,2.39,D+1.64,half*2+.51,.066,.06);
  } else if (type==='baker'||type==='garden') {
    for(let i=-9;i<=9;i++) {
      const c=i%2?cream:paint;
      box('wood',c,i*.44,2.56,D+.72,.441,.088,1.64,0,.31);
      box('wood',c,i*.44,2.21,D+1.49,.441,.24,.06);
    }
  } else {
    const width=type==='post'?4.6:3.25;
    box('roof',roof,0,2.79,D+.64,width,.15,1.54,0,.13);
    for(const s of [-1,1]) {
      box('wood',paint,s*(width/2-.27),1.44,D+1.08,.17,2.5,.17);
      box('cast',chalk,s*(width/2-.27),.29,D+1.08,.35,.61,.35);
    }
  }
  if (type==='post') {
    // Enamel pillar box, mail slot and a contrasting stone clock surround.
    box('wood',red,1.46,.94,D+.57,.54,1.47,.51);
    box('wood',dark,1.46,1.44,D+.84,.36,.08,.04);
    box('wood',red,1.46,1.72,D+.57,.66,.14,.61);
    for (let k=0;k<12;k++){
      const angle=k*Math.PI/6;
      box('wood',navy,Math.sin(angle)*.86,4.22+Math.cos(angle)*.86,D+.23,.46,.17,.26,0,0,-angle);
    }
    box('cast',cream,0,4.22,D+.095,1.6,1.6,.19);
    for (let k=0;k<12;k++) {
      const a=k*Math.PI/6;
      box('wood',dark,Math.sin(a)*.64,4.22+Math.cos(a)*.64,D+.24,.056,.15,.07,0,0,-a);
    }
    for (const a of [-1.08,.46]) rail('wood',navy,v(0,4.22,D+.27),v(Math.sin(a)*.56,4.22+Math.cos(a)*.56,D+.27),.08);
  }
  return kit.finish();
}

// Both kits share the cottage's six PBR slots and metre-scaled UVs.
export function motelHouse(b) {
  const kit=houseKit(b,b.id);
  motorCourt(b,kit);
  return kit.finish();
}

export function houseKit(b,type) {
  const group=new THREE.Group(), batches={};
  group.name=b.name;
  group.userData.architecture=type;
  let seed=Array.from(b.id).reduce((s,c)=>Math.imul(s,31)+c.charCodeAt(0),37);
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const batch=k=>batches[k]??={p:[],uv:[],n:[],c:[],i:[]};
  const point=v(), n=v(), rot=new THREE.Quaternion(), euler=new THREE.Euler();
  function box(k,color,x,y,z,w,h,d,yaw=0,pitch=0,roll=0) {
    const g=batch(k), start=g.p.length/3, size=repeat[k];
    rot.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'));
    for (let j=0;j<24;j++) {
      point.fromBufferAttribute(position,j);
      point.set(point.x*w,point.y*h,point.z*d).applyQuaternion(rot);
      n.fromBufferAttribute(normal,j).applyQuaternion(rot);
      g.p.push(point.x+x,point.y+y,point.z+z);
      g.n.push(n.x,n.y,n.z);
      g.uv.push((uv.getX(j)*(j<8?d:w)+x+z)/size,(uv.getY(j)*(j>=8&&j<16?d:h)-y)/size);
      // Soil collects at the base of the plinth. Recesses under the
      // veranda retain a soft contact even outside the shadow cascade.
      const base=Math.max(0,Math.min(1,(point.y+y)/1.18));
      const ao=(.62+.38*base)*(n.y<-.5 ? .52:n.y>.5?1:position.getY(j)<0 ? .79:.95);
      g.c.push(color[0]*ao,color[1]*ao,color[2]*ao);
    }
    for (const i of unit.index.array) g.i.push(start+i);
  }
  // A single quadrilateral also covers triangles at the ends of a hip.
  function face(k,c,a,b,c1,d) {
    const g=batch(k),i=g.p.length/3;
    const normal=b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const u=b.clone().sub(a).normalize(), t=normal.clone().cross(u);
    for (const p of [a,b,c1,d]) {
      g.p.push(...p); g.c.push(...c); g.n.push(...normal);
      g.uv.push(p.dot(u)/repeat[k],-p.dot(t)/repeat[k]);
    }
    g.i.push(i,i+1,i+2);
    if (!c1.equals(d)) g.i.push(i,i+2,i+3);
  }
  function rail(k,c,a,b,w,h=w) {
    const dir=b.clone().sub(a), mid=a.clone().lerp(b,.5);
    box(k,c,...mid,w,h,dir.length()+.02,Math.atan2(dir.x,dir.z),-Math.asin(dir.y/dir.length()));
  }
  function finish() {
    for (const [name,g] of Object.entries(batches)) {
      const geo=new THREE.BufferGeometry();
      for(const [key,values,size] of [['position',g.p,3],['normal',g.n,3],['color',g.c,3],['uv',g.uv,2]])
        geo.setAttribute(key,new THREE.Float32BufferAttribute(values,size));
      geo.setIndex(g.i);
      const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,color:base[name]}));
      mesh.name=name;
      mesh.userData.privateModel=true;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  }
  return {box,face,rail,rand,group,finish,vertexCount:k=>batch(k).p.length/3};
}

// The apartment kit supplies three floors. Reuse its middle storey to
// match Siversk's four-storey blocks without stretching the window openings.
export function dressFlats(model,b,variant) {
  const palettes = {
    bldg_apt_clinic: [[.38,.77,.76],[1.06,1.14,1.16]],
    bldg_apt_depot: [[.47,.51,.63],[.91,.79,.66]],
    bldg_apt_brewery: [[.92,.47,.3],[.94,.77,.56]],
    bldg_apt_sq_west: [[.43,.67,.64],[1,.92,.83]],
    bldg_apt_sq_east: [[.83,.38,.24],[.97,.81,.67]],
    bldg_apt_sq_north: [[.42,.51,.67],[.87,.96,1.05]],
    bldg_apt_river_east: [[.55,.56,.5],[1,.89,.65]]
  };
  const [roof,wall] = palettes[b.id] || [slate,chalk];
  const span=2.4;
  const middle=model.children.find(o=>o.name.endsWith('floor_2'));
  const top=model.children.find(o=>o.name.endsWith('floor_3'));
  const cap=model.children.find(o=>o.name.startsWith('Roof_'));
  const utilities=model.getObjectByName('Utilities');
  if (variant==='intact' && b.stories===4 && middle && top && cap && utilities) {
    const upper=middle.clone();
    upper.position.y+=span;
    top.position.y+=span;
    cap.position.y+=span;
    utilities.scale.y*=(7.58+span)/7.58;
    top.name=top.name.replace('floor_3','floor_4');
    upper.name=upper.name.replace('floor_2','floor_3');
    model.add(upper);
    model.scale.y*=10.73/(10.73+span);
  }
  for (const section of model.children) {
    section.traverse(mesh=>{
      const mat=mesh.material;
      if (!mat || Array.isArray(mat)) return;
      let color;
      if (mat.name==='Brick_Roof_1K') color=roof;
      if (mat.name==='Concrete_Panel_1K' && section.name.includes('floor_'))
        color=section.name.endsWith('floor_1') ? tint(wall,.67) : wall;
      if (color) {
        mesh.material=mat.clone();
        mesh.material.userData.clonedForInstance=true;
        mesh.material.color.setRGB(...color);
      }
    });
  }
}
