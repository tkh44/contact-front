import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildingDamageStage } from './buildingDamage.js';

// Match the renderer's garrison anchor. Tall details stay outside the firing
// rows, even when a squad shifts to a side wall or watches the entrance.
export const BUNKER_FLOOR = .64;

// The same single-draw cutaway serves inspection, damage and replay rewind.
// Rebuild only at threshold transitions. No hidden damage meshes per bunker.
export function syncBunkerDamage(mesh,b) {
  const stage=buildingDamageStage(b);
  if (mesh.userData.damageStage===stage) return;
  const previous=mesh.geometry;
  mesh.geometry=casemateGeometry(b,stage);
  mesh.userData.damageStage=stage;
  previous.dispose();
}

function casemateGeometry(b,damage) {
  // Chips scorch the slab before the two stages of structural bay loss.
  const stage=Math.max(0,damage-1);
  const w=b.width,d=b.depth,F=BUNKER_FLOOR,half=w/2,end=d/2;
  const p=[],c=[],n=[],indices=[];
  const boxGeo=new THREE.BoxGeometry(),sack=new RoundedBoxGeometry(1,1,1,1,.26);
  const pt=new THREE.Vector3(),normal=new THREE.Vector3(),tint=new THREE.Color();
  let seed=Math.round(Math.abs(b.x*103+b.z*313));
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=colors=>colors[Math.floor(rand()*colors.length)];
  const cast=[0x82827a,0x757670,0x777871,0x83837c],cap=[0xaaa99c,0x949789,0x9c9c90];
  const iron=0x343a39,shadow=0x282a28,rim=0x65685e;
  function block(color,x,y,z,a,h,t,yaw=0,shape=boxGeo) {
    const start=p.length/3,cos=Math.cos(yaw),sin=Math.sin(yaw);
    const {position,normal:ns}=shape.attributes;
    tint.setHex(color);
    for(let i=0;i<position.count;i++){
      pt.fromBufferAttribute(position,i);
      normal.fromBufferAttribute(ns,i);
      normal.set(normal.x/a,normal.y/h,normal.z/t).normalize();
      p.push(x+pt.x*a*cos+pt.z*t*sin,y+pt.y*h,z-pt.x*a*sin+pt.z*t*cos);
      n.push(normal.x*cos+normal.z*sin,normal.y,normal.z*cos-normal.x*sin);
      const ao=(.82+pt.y*.33)*(normal.y<-.5?.55:1);
      c.push(tint.r*ao,tint.g*ao,tint.b*ao);
      if(!shape.index) indices.push(start+i);
    }
    if(shape.index) for(const i of shape.index.array)indices.push(start+i);
  }
  // Spalling has a separate seed so existing floor tiles, intact bays and
  // bags stay in place as the damage progresses. Keep debris on the sill.
  let damageSeed=seed^0x61c5c;
  const noise=()=>((damageSeed=(Math.imul(damageSeed,1664525)+1013904223)>>>0)/4294967296);
  const chip=stage ? new THREE.OctahedronGeometry(1) : null;
  const hitSide=b.id==='bunker_south_bridge'||b.id==='bunker_lodge_gate' ? -1 : 1;
  function scorch(cx,cz,radius) {
    // Ragged concentric blast scar, a few millimetres above the slab.
    const start=p.length/3,segments=19;
    for(let i=0;i<segments;i++) {
      const a=2*Math.PI*i/segments, r=radius*(.73+.38*noise());
      for(const t of [0,.48,1]) {
        p.push(cx+Math.cos(a)*r*t,F+.004,cz+Math.sin(a)*r*t*.86);
        n.push(0,1,0);
        tint.setHex(t===0?0x191711:t===1?0x525049:0x302c25);
        c.push(tint.r,tint.g,tint.b);
      }
      const j=start+i*3,k=start+((i+1)%segments)*3;
      indices.push(j,k+1,j+1,j+1,k+1,k+2,j+1,k+2,j+2);
    }
    for(let i=0;i<7;i++) {
      const a=2*Math.PI*i/7, l=radius*(.52+.52*noise());
      block(0x292822,cx+Math.cos(a)*l*.78,F+.009,cz+Math.sin(a)*l*.78,l,.006,.035,-a);
    }
  }
  // Dark expansion joints, worn cast panels and a drain beside the door.
  block(0x373934,0,-.032,0,w,1.27,d);
  for(let i=0;i<6;i++)for(let j=0;j<5;j++){
    const x=(i-2.5)*w/6,z=(j-2)*d/5;
    block(pick([0x5b5c55,0x60605b,0x686762,0x616057]),x,F-.03,z,w/6-.027,.06,d/5-.027);
  }
  if(damage) scorch(hitSide*1.75,end-1.53,stage ? 1.43 : .74);
  if(stage===2) scorch(-hitSide*(half-1.82),-.87,1.54);
  block(iron,0,F+.007,-end+.52,1.91,.014,.61);
  for(let j=-7;j<=7;j++)block(rim,j*.12,F+.022,-end+.52,.06,.026,.56);
  for(let j=0;j<3;j++)block(0x88877c,0,.53-.16*j,-end-.17-.31*j,2.08,.19,.34);
  for(const sign of [-1,1]) {
    block(0xb99956,sign*.94,F+.014,-end+.85,.091,.026,1.69);
  }
  for(let side=0;side<4;side++) {
    const yaw=side*Math.PI/2,cos=Math.cos(yaw),sin=Math.sin(yaw);
    const len=side%2?end:half,front=side%2?half:end;
    const put=(col,x,y,z,a,h,t)=>block(col,x*cos+(front-z)*sin,y,(front-z)*cos-x*sin,a,h,t,yaw);
    // Leave a continuous low gunport between the two reinforced corners.
    const rear=side===2,span=len-.88,lo=rear?1.01:0;
    const bays=Math.ceil((span-lo)/1.45),step=(span-lo)/bays;
    for(const sign of [-1,1])for(let i=0;i<bays;i++){
      const x=sign*(lo+(i+.5)*step);
      const wall=pick(cast),coping=pick(cap);
      const direct=side===0 && sign===hitSide;
      const flank=side===(hitSide===1 ? 3 : 1);
      const breach=stage && ((direct && i===1) || (stage===2 &&
        ((direct && i===0) || (flank && i===1) || (side===2 && sign===hitSide && i===1))));
      if(breach) {
        put(0x4a4740,x,.649,.394,step-.017,.16,.764);
        // Break the reinforced sill down to a jagged bed of aggregate.
        for(let j=0;j<9;j++) {
          const u=x+step*(j-4)/9;
          const h=.055+.19*noise()+.24*Math.abs(j-4)/4;
          put(j%3?0x6a6861:0x48473f,u,.708+h/2,.394,step/9,h,.62+.13*noise());
          const z=.2+.42*noise(),lateral=u*cos+(front-z)*sin;
          block(j%2?0x938e80:0x54514a,lateral,.707+h,(front-z)*cos-u*sin,
            .085+noise()*.096,.065+noise()*.09,.16+noise()*.12,yaw+noise()*2,chip);
        }
        // Exposed oxidized bars, sheared at different heights. Short cross
        // ties stay between the faces of the original wall.
        for(let j=-2;j<=2;j++) {
          const h=.34+noise()*.34,u=x+j*step*.175;
          put(0x733e26,u,.705+h/2,.41,.05,h,.05);
          put(0xbe8652,u,.71+h,.41,.057,.024,.056);
        }
        put(0x593723,x,.989,.436,step,.048,.047);
        continue;
      }
      const burned=stage && ((direct && i!==1) || (stage===2 && flank));
      put(burned?0x514d44:wall,x,.84,.398,step-.009,.61,.776);
      put(iron,x,1.151,.397,step,.053,.804);
      put(burned?0x676359:coping,x,1.221,.407,step-.014,.104,.77);
      put(iron,x,1.288,.58,step-.018,.041,.22);
      for(const k of [-1,1])put(rim,x+k*step*.34,1.317,.58,.07,.032,.073);
      put(shadow,x,.779,.795,step,.27,.041);
      put(rim,x,.948,.814,step,.04,.09);
    }
    if(!rear)continue;
    for(const s of [-1,1]){
      put(pick(cast),s*1.14,1.29,.37,.32,.94,.76);
      put(iron,s*1.14,1.776,.37,.34,.054,.78);
    }
  }
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const x=sx*(half-.44),z=sz*(end-.44);
    const concrete=pick(cast),top=pick(cap);
    if(stage===2 && sx===hitSide && sz===1) {
      // Blast shears the corner cap, leaving its tie rods exposed above
      // the broken aggregate. The ammunition box remains inside the sill.
      block(0x514b43,x,.702,z,.88,.31,.88);
      for(let j=0;j<7;j++){
        const a=j*2.4;
        block(j%2?0x69655d:0x958e82,x+.23*Math.cos(a),.902,z+.25*Math.sin(a),
          .183+noise()*.13,.13+noise()*.23,.21,noise()*3,chip);
      }
      for(const a of [-.23,.23])for(const t of [-.21,.21]) {
        const h=.39+.39*noise();
        block(0x824525,x+a,.84+h/2,z+t,.057,h,.057);
      }
      block(0x352f2a,x+.08,1.042,z-.19,.68,.084,.145,.37);
    } else {
      block(concrete,x,1.083,z,.88,1.07,.88);
      block(top,x,1.66,z,.89,.095,.89);
      block(iron,x,1.72,z,.54,.038,.54);
      for(const a of [-.18,.18])for(const t of [-.18,.18])block(rim,x+a,1.757,z+t,.065,.053,.065);
    }
    // Lashed green ammunition tins tucked in the corners off the firing line.
    const tx=sx*(half-1.11),tz=sz*(end-1.08);
    block(0x414834,tx,F+.17,tz,.53,.34,.39);
    block(0x616648,tx,F+.36,tz,.56,.065,.41);
    for(const a of [-.17,.17])block(iron,tx+a,F+.39,tz,.05,.036,.44);
    block(0xc4a864,tx,F+.4,tz,.16,.025,.11);
  }
  // Layered hessian glacis. Individual tied ends cast shallow chipped shadows.
  for(let row=0;row<3;row++)for(let i=0;i<10-row%2;i++){
    const x=(i-4.5+(row%2)*.5)*.92;
    const z=end+.39-.094*row-.023*x*x;
    const cloth=pick([0x82755a,0x786b50,0x9a8869,0x938467]);
    const height=.21+row*.291+rand()*.039,turn=x*.047+(rand()-.5)*.13;
    const torn=stage && Math.abs(x-hitSide*1.85)<(stage===2?1.97:1.16);
    if(torn && row>0)continue;
    block(torn?0x484335:cloth,x,height,z,.963,torn?.27:.39,.67,turn,sack);
  }
  // Broken duckboard walkway and scattered spent cases under the gunports.
  for(let j=0;j<8;j++) {
    if(j===2) continue;
    block(pick([0x735b41,0x61513e,0x594c3c]),0,F+.019,-end+1.16+j*.27,1.60,.038,.242,.027*rand());
  }
  for(let i=0;i<36;i++){
    const x=(rand()-.5)*(w-2.2),z=end-1.1-rand()*1.3;
    block(i%4?0xa17f42:0x302f28,x,F+.021,z,.042,.042,.118,rand()*Math.PI);
  }
  boxGeo.dispose();sack.dispose();chip?.dispose();
  const geo=new THREE.BufferGeometry();
  for(const [key,values] of [['position',p],['normal',n],['color',c]])
    geo.setAttribute(key,new THREE.Float32BufferAttribute(values,3));
  geo.setIndex(indices);
  return geo;
}

export function bunkerInterior(b) {
  const stage=buildingDamageStage(b);
  const mesh=new THREE.Mesh(casemateGeometry(b,stage),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92}));
  mesh.name=b.name+' • open casemate';
  mesh.userData.privateModel=true;
  mesh.userData.damageStage=stage;
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}
