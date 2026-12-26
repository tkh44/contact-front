// Broken Axle's eight pre-destroyed plots. Fallen landmarks lie in the
// foundation plane. None of these remnants imply a standing LOS blocker.
const brick=0x8c503d, stone=0xaca18a, ash=0x443b33, beam=0x493023;
const pine=0x9c7246, iron=0x3d4441, rust=0x8e4e32, bone=0xc0b395;
const ids={
  bldg_choir:'school', bldg_barn:'barn', bldg_chapel:'chapel',
  bldg_hospice:'ward', bldg_mill:'mill', bldg_forge:'smithy',
  bldg_compressor:'pump', bldg_granary:'shed'
};

export function ruinProfile(b) { return ids[b.id]; }

export function collapsedShell(b,box,rand) {
  const type=ruinProfile(b);
  const wood=['mill','barn','shed'].includes(type);
  const masonry=['school','smithy','pump'].includes(type)?brick:stone;
  const sides=[-1,1], w=b.width, d=b.depth;
  box(wood?0x362920:0x51483e,0,-.24,0,w,.66,d);
  // Exposed floorboards, patches of soot and splintered rafters. Keep
  // clusters asymmetric so the destroyed plots still feel like blast sites.
  const hitX=rand()*5-2.5,hitZ=rand()*5-2.5;
  for(let i=0;i<38;i++) {
    const x=hitX+(rand()-.5)*5,z=hitZ+(rand()-.5)*4.7;
    box(rand()<.45?0x2f2924:0x3b322a,x,.088+rand()*.012,z,1+rand()*1.61,.022,rand()+.53,0,rand()*3.14);
  }
  for(let i=0;i<6;i++) {
    const x=hitX+(rand()-.5)*4.1,z=hitZ+(rand()-.5)*4.16;
    box(i%2?ash:0x2d221c,x,.19,z,1.81+rand()*1.68,.24,.21,(rand()-.5)*.13,rand()*3.14);
  }
  // Chipped courses with missing bays and staggered returns. Broken sill
  // lengths fade closer to the strike, leaving a clear path across the slab.
  for(let side=0;side<4;side++){
    const along=side%2?d:w, face=side%2?w:d, dir=side<2?1:-1;
    const span=along/12, breach=2+8*rand();
    for(let j=0;j<12;j++){
      const u=(j-5.5)*span*dir,v=(face/2-.25)*dir;
      const rows=Math.floor(Math.min(1,Math.abs(j-breach)/3)*(wood?2:2.4+rand()*4));
      for(let k=0;k<rows;k++){
        const x=u+(k%2 ? .12:-.12);
        const shade=rand()<.25?ash:k===0?0x524a41:rand()<.7?masonry:stone;
        box(shade,side%2?v:x,.20+.245*k,side%2?x:v,span-.035,.238,.47,
          (rand()-.5)*.08,side%2?Math.PI/2:0);
      }
      if(wood && rows && j%3===0){
        const height=.47+rand()*.92;
        box(beam,side%2?v:u,height/2,side%2?u:v,.26,height,.26,.09*rand());
      }
    }
  }
  function plank(color,x1,z1,x2,z2,y,span=.22,depth=.19) {
    box(color,(x1+x2)/2,y,(z1+z2)/2,Math.hypot(x2-x1,z2-z1),depth,span,0,Math.atan2(z1-z2,x2-x1));
  }
  function wheel(x,z,r,material,broken) {
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      if(broken && i>13 && i<19) continue;
      box(material,x+r*Math.sin(a),.37,z+r*Math.cos(a),r*.265,.47,.22,0,a);
      if(i%3===0) plank(beam,x,z,x+r*Math.sin(a),z+r*Math.cos(a),.32,.24,.26);
    }
    box(iron,x,.45,z,.66,.72,.66);
  }
  if(type==='school') {
    // Ochre tile passage, two fire doors, slate and rows of broken desks.
    for(let j=-5;j<=5;j++){
      box(j%2?0x9b7853:0xb5976e,j*1.1,.112,2.91,1.08,.048,2.29);
      if(j!==-3 && j!==3) {
        const h=.19+rand()*.74;
        box(0xa79473,j*1.1,h/2+.09,1.68,1.08,h,.31);
        box(0x4a655b,j*1.1,.26,1.68,1.08,.27,.337);
      }
    }
    box(beam,-.56,.25,-1.57,.22,.39,6.47);
    box(0x283f39,-3.55,.67,-4.68,3.79,1.17,.19);
    box(pine,-3.55,.19,-4.51,3.88,.1,.24);
    for(let j=0;j<3;j++) for(const x of [-4.94,-2.95,1.54,3.73]){
      if(rand()<.25) continue;
      const z=-3.32+j*1.62;
      box(beam,x,.31,z,.85,.42,.46);
      box(rand()<.7?pine:ash,x,.56,z,1.26,.14,.71,.05,rand()*.27);
    }
  } else if(type==='barn' || type==='shed'){
    // A flattened bent is still legible from the overhead camera.
    const sign=type==='barn'?1:-1;
    for(let j=0;j<19;j++){
      if(rand()<.21) continue;
      const x=j*.61-5.48;
      const z=sign*(2.64+rand()*.54);
      const tint=type==='barn'?(j%3?0x7f3c29:0x522f22):(j%2?0x595f5c:0x666e69);
      box(tint,x,.22,z,.585,.19,3.68+rand()*.8,0,.034*rand(),.029);
      if(type==='shed') box(iron,x,.32,z,.064,.072,3.74);
    }
    if(type==='barn'){
      plank(beam,-5.98,.57,5.98,.57,.25,.34,.34);
      for(const s of sides){
        plank(pine,s*5.98,.57,0,-4.47,.26,.34,.31);
        plank(beam,0,.57,s*2.89,-2.03,.26,.32,.29);
        plank(beam,s*2.89,-2.03,s*2.89,.57,.29);
        box(iron,s*2.89,.47,-2.03,.44,.11,.48);
      }
      plank(beam,0,.57,0,-4.47,.29);
      for(const x of [-4.72,-1.22,3.1]) plank(beam,x,1.28,x+.41,4.94,.39,.28,.28);
    }else{
      for(const x of [-4.8,-3.57,-2.34,.95,2.18,3.41]){
        box(pine,x,.46,2.67,1.16,.78,1.22);
        for(const s of sides) box(ash,x+s*.33,.87,2.67,.08,.06,1.25);
      }
    }
  } else if(type==='chapel'){
    // Fallen arch of voussoirs around the surviving tiled aisle.
    for(let i=0;i<12;i++) {
      if(i===4) continue;
      box(i%3?0x622f27:0x512c24,0,.113,-4.95+i*.88,2.48,.05,.86);
    }
    for(const s of sides) {
      box(bone,s*1.06,.148,0,.1,.04,10.32);
      for(let j=0;j<4;j++){
        if(s===1 && j===1) continue;
        const z=-.98+j*1.29;
        box(beam,s*3.45,.23,z,3.5,.24,.46);
        box(pine,s*3.45,.45,z+.18,3.51,.57,.11);
      }
    }
    for(let j=-8;j<=8;j++) {
      if(j===-5 || j===7) continue;
      const a=j*Math.PI/17;
      box(j%3?stone:bone,3.81*Math.sin(a),.33,-1.28-3.81*Math.cos(a),.68,.47,j===0?1.24:.99,0,-a);
    }
    box(bone,0,.39,-2.94,2.16,.61,1.03);
  } else if(type==='ward'){
    for(let j=0;j<4;j++) for(const s of sides){
      if(s===1 && j===1) continue;
      const x=s*(2.95+rand()*1.63),z=j*2.12-3.47;
      box(iron,x,.28,z,2.84,.35,1.31);
      box(j===2?ash:bone,x,.55,z,2.61,.22,1.2);
      for(const sign of sides) box(iron,x+sign*1.41,.54,z,.08,.89,1.33);
    }
  } else if(type==='mill'){
    wheel(-2.3,.33,3.97,0x745036,true);
    for(let i=0;i<8;i++) box(i%2?pine:beam,4.11,.18,-3.83+i*.92,4.02,.16,.84,.028,.08);
  } else if(type==='pump'){
    wheel(3.36,-1.9,2.43,iron,false);
    for(let i=0;i<3;i++){
      const x=-5.26+i*1.58;
      box(iron,x,.34,-.53,1.03,.56,7.74);
      for(let j=-2;j<=1;j++) box(rust,x,.42,j*1.95,1.18,.71,.29);
      box(0x666b62,x,.75,-.53,.45,.28,7.7);
    }
  } else if(type==='smithy'){
    for(let i=0;i<4;i++) {
      const x=-4.8+i*2.95;
      box(brick,x,.43,-3.42,2.55,.77,2.34);
      box(0x2d2a25,x,.85,-3.42,1.78,.16,1.57);
      for(let j=0;j<5;j++) box(iron,x+j*.31-.62,.95,-3.42,.09,.12,1.96);
    }
    for(let i=0;i<7;i++) plank(i%3?rust:iron,-4.25,i*.47,3.96+rand(),i*.56+.42,.19,.19,.24);
  }
  // Broken material sits in drifts along the shell, keeping the signature
  // features and the walkable centre legible at tactical zoom.
  for(let i=0;i<115;i++){
    const x=hitX+(rand()-.5)*7.2,z=hitZ+(rand()-.5)*5.7;
    const r=.15+rand()*.49;
    box(i%3?(i%2?ash:0x2b231e):masonry,x,.11+r*.15,z,r,.54*r,.63*r,
      rand()-.5,rand()*Math.PI,rand()-.5);
  }
  for(let i=0;i<104;i++){
    const side=i%2, radius=.18+rand()*.65, dir=rand()<.5?-1:1;
    const x=(rand()-.5)*(side?w-1.6:d-1.6), z=dir*((side?d:w)/2-.7-rand()**2*1.65);
    const color=rand()<.55?ash:wood?beam:rand()<.5?masonry:stone;
    box(color,side?x:z,.13+radius*.12,side?z:x,radius,.58*radius,wood?.24:.68*radius,
      rand()-.5,rand()*Math.PI,rand()-.5);
  }
}
