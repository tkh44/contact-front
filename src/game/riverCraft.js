// Two stranded working boats, grounded in the shoal between the channel and
// the bank. Cosmetic only. One indexed draw per hull including deck gear.
import * as THREE from 'three';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const iron=0x373d39,rust=0x764635,rubber=0x232728,cream=0xc4baa0,hull=0x315654;

// Pitted paint and streaks are projected in hull metres, so a short
// handrail and the wheelhouse keep the same scale of chips and oxidation.
function paint() {
  const size=256,data=new Uint8Array(size*size*4);
  let seed=81275;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const noise=Float32Array.from({length:size*size},random);
  function field(x,y,step) {
    const n=size/step,ix=Math.floor(x/step),iy=Math.floor(y/step);
    const a=x/step-ix,b=y/step-iy;
    const get=(u,v)=>noise[((ix+u)%n)+size*((iy+v)%n)];
    return (get(0,0)*(1-a)+get(1,0)*a)*(1-b)+(get(0,1)*(1-a)+get(1,1)*a)*b;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const at=(x+y*size)*4;
    const weather=field(x,y,32)*.43+field(x,y,8)*.34+field(x,y,4)*.23;
    const run=field((x*4)%size,y,32);
    const chip=THREE.MathUtils.smoothstep(weather+.24*random()+run*.19,.84,1.08);
    const tone=147+105*weather+75*(random()-.5)+26*run;
    data[at]=Math.min(255,tone*(1-.32*chip));
    data[at+1]=Math.min(255,tone*(1-.63*chip));
    data[at+2]=Math.min(255,tone*(1-.81*chip));
    data[at+3]=255;
  }
  const map=new THREE.DataTexture(data,size,size);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,map,roughness:.87});
  mat.addEventListener('dispose',()=>map.dispose());
  return mat;
}

function boat(tug,material) {
  const vertices=[],colors=[],indices=[],uv=[],tint=new THREE.Color();
  function face(shade,a,b,c,d) {
    const start=vertices.length/3;
    tint.setHex(shade);
    const n=b.clone().sub(a).cross(c.clone().sub(a));
    const horizontal=Math.abs(n.y)>Math.max(Math.abs(n.x),Math.abs(n.z));
    for(const point of [a,b,c,d]){
      const light=.46+.54*THREE.MathUtils.smoothstep(point.y,-.18,1.05);
      uv.push((horizontal||Math.abs(n.x)<Math.abs(n.z)?point.x:point.z)*.56,
        (horizontal?point.z:point.y)*.56);
      vertices.push(point.x,point.y,point.z);
      colors.push(tint.r*light,tint.g*light,tint.b*light);
    }
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function rail(shade,a,b,width,height=width) {
    const dir=b.clone().sub(a).normalize();
    const norm=Math.abs(dir.y)>.94 ? V(1,0,0):V(0,1,0);
    const u=norm.cross(dir).normalize().multiplyScalar(width/2);
    const v=dir.clone().cross(u).normalize().multiplyScalar(height/2);
    const end=p=>[p.clone().add(u).add(v),p.clone().sub(u).add(v),p.clone().sub(u).sub(v),p.clone().add(u).sub(v)];
    const L=end(a),R=end(b);
    face(shade,...L);face(shade,...R);
    for(let i=0;i<4;i++)face(shade,L[i],L[(i+1)%4],R[(i+1)%4],R[i]);
  }
  const box=(shade,x,y,z,w,h,d)=>rail(shade,V(x-w/2,y,z),V(x+w/2,y,z),d,h);
  // Rib sections, measured along the keel from the blunt stern to the bow.
  const stations=tug?[[-7,1.45,.95],[-6.3,1.94,.98],[-3.4,2.12,1.04],[1.8,2.08,1.12],
    [4.3,1.93,1.33],[5.9,1.46,1.59],[7,.68,1.79],[7.5,.06,1.87]]:
    [[-3.7,.65,.61],[-3.3,.91,.63],[-1.8,1.06,.72],[.6,1.13,.76],[2.36,.88,.82],[3.54,.29,1],[3.83,.035,1.08]];
  const gunwale=([x,w,h],side,t)=>V(x-(1-t)*Math.max(0,x)*.13,-.53+t*(h+.53),side*w*(.64+.36*t));
  for(const s of [-1,1]) {
    for(let j=1;j<stations.length;j++){
      const a=stations[j-1],b=stations[j];
      const points=(t)=>[gunwale(a,s,t),gunwale(b,s,t)];
      for(let k=0;k<6;k++){
        const color=tug?[rust,0x783527,hull,0x426262,0x34524d,cream][k]:
          [0x594535,0x43392d,0x9b6f46,0x947654,0x39646b,0x547875][k];
        const [A,B]=points(k/6),[C,D]=points((k+1)/6);
        face(color,A,B,D,C);
        if(!tug||k===3)rail(iron,C,D,.023);
      }
      const [A,B]=points(1);
      rail(tug?iron:0x775a3b,A,B,.102);
      if(tug){
        const [l,r]=points(.76);
        face(0x66665b,l,r,V(r.x,r.y,0),V(l.x,l.y,0));
        if(j>=4){
          const up=V(0,.66,0);
          rail(iron,A,A.clone().add(up),.057);
          rail(iron,A.clone().add(up),B.clone().add(up),.048);
        }
      }
    }
  }
  for(const a of [stations[0],stations.at(-1)])face(tug?hull:0x775a3b,gunwale(a,-1,0),gunwale(a,1,0),gunwale(a,1,1),gunwale(a,-1,1));
  if(tug){
    // Wheelhouse with an open door, split panes, drip moulding and exhaust.
    box(0x53574e,-1.22,.78,0,4.49,.61,3.29);
    box(cream,-1.22,1.52,0,4.36,1.09,3.09);
    box(0x172829,-1.22,2.58,0,4.26,1.03,3.02);
    for(const s of [-1,1]){
      for(let i=0;i<6;i++)box(cream,-3.36+i*.858,2.57,1.52*s,.087,1.12,.088);
      for(let i=-2;i<=2;i++)box(cream,-1.22+s*2.16,2.57,.71*i,.084,1.12,.08);
      box(iron,-1.22,2.06,1.55*s,4.45,.089,.093);
      box(0x222726,-2.86,1.67,1.57*s,.79,1.76,.06);
      if(s>0)rail(hull,V(-3.27,1.66,1.58),V(-3.76,1.66,2.08),.09,1.74);
      for(let j=0;j<7;j++)box(j%3===0?rust:0x948571,-2.31+j*.46,1.83,1.549*s,.055,.37-.038*j,.034);
      // The fenders hang from paired staples. The flooded stern has lost one.
      for(const x of [-5.4,-.73,3.47]){
        if(x<0&&s<0&&x< -4)continue;
        const z=2.12*s;
        for(const side of [-1,1])rail(rust,V(x+side*.29,1.10,z*.94),V(x+side*.17,.79,z),.05);
        const point=t=>V(x+.46*Math.cos(t),.53+.46*Math.sin(t),z);
        for(let i=0;i<14;i++)rail(rubber,point(i*Math.PI/7),point((i+1)*Math.PI/7),.24,.21);
      }
    }
    box(iron,-1.22,3.13,0,4.69,.16,3.36);
    for(let i=0;i<11;i++)box(i===3||i===9?0x80513c:0x5a6962,-3.31+i*.415,3.25,0,.401,.11,3.26);
    // Salt-eaten seams, roof hatch dogs and stove pipe flashing.
    for(let i=0;i<11;i++)for(const z of [-1.42,1.42]){
      box(iron,-3.31+i*.415,3.311,z,.055,.02,.082);
    }
    for(const z of [-1.38,1.38]){
      for(let i=0;i<8;i++){
        const x=-3.14+i*.43;
        box(i%3===0?rust:iron,x,3.34,z,.06,.092,.059);
      }
      rail(iron,V(-3.22,3.38,z),V(.15,3.38,z),.051);
    }
    // One faded life ring lashed to the cabin roof.
    const loop=t=>V(-2.61+.415*Math.cos(t),3.42,-.72+.415*Math.sin(t));
    for(let i=0;i<20;i++)rail(i%5===0?cream:0xae4e2c,loop(i*Math.PI/10),loop((i+1)*Math.PI/10),.14,.1);
    box(0x464b45,-1.73,3.37,.28,1.22,.15,1.01);
    box(0x887e68,-1.73,3.47,.28,1.05,.058,.86);
    box(iron,-1.73,3.56,.25,.52,.075,.068);
    for(const x of [-2.14,-1.33])box(iron,x,3.52,.73,.15,.08,.14);
    for(let i=0;i<16;i++){
      const t=i*Math.PI/8,next=t+Math.PI/8;
      const exhaust=(a,y)=>V(-3.93+.32*Math.cos(a)-.07*y,y,.32*Math.sin(a)-.8);
      face(i%3===0?0x554840:iron,exhaust(t,.42),exhaust(next,.42),exhaust(next,3.86),exhaust(t,3.86));
      face(0x272723,exhaust(t,3.82),exhaust(next,3.82),exhaust(next,3.98),exhaust(t,3.98));
    }
    for(let i=0;i<5;i++){
      const y=.89+.54*i;
      rail(iron,V(-3.61,y,.36),V(-3.61,y,1.11),.061);
    }
    for(const z of [.36,1.11]) {
      rail(iron,V(-3.61,.6,z),V(-3.61,3.27,z),.06);
      for(const y of [1.16,3.12])rail(iron,V(-3.61,y,z),V(-3.22,y,z),.063);
    }
    rail(iron,V(-.19,3.01,-.49),V(.78,5.26,-.52),.092);
    rail(cream,V(.63,4.89,-1.39),V(.63,4.89,.37),.063);
    for(const s of [-1,1])rail(iron,V(.65,4.91,-.49),V(-1.48,3.29,s*1.62),.026);
    for(let i=0;i<3;i++){
      const x=-6.41+i*.81;
      box(i===1?0x494c4b:0x6f4f3d,x,.87,.55,.71,.74,1.11);
      for(const t of [-1,1])box(iron,x+t*.22,1.25,.55,.044,.034,1.12);
    }
    for(let i=0;i<11;i++)box(i%4===0?rust:0x595751,1.43+i*.27,.868+.021*i,0,.25,.11,2.79);
    for(const z of [-.66,.66]){
      box(iron,4.85,1.35,z,.27,.72,.27);
      box(iron,4.85,1.76,z,.44,.11,.39);
    }
    // Towline drops from the bow and disappears into the shallows.
    rail(0x716049,V(4.83,1.62,.67),V(6.1,1.68,1.51),.085);
    rail(0x716049,V(6.1,1.68,1.51),V(8.2,-.42,2.76),.085);
  } else {
    for(let i=-3;i<=3;i++)box(i%2?0x644c33:0x806443,0,.17,i*.216,5.14,.073,.202);
    for(const x of [-2.48,-.39,1.55])box(0x946947,x,.52,0,.43,.103,1.8);
    for(let i=0;i<2;i++){
      const a=V(-2.2,.69,.31+i*.23),b=V(1.74,.71,-.47+i*.16);
      rail(0xb99c69,a,b,.067);
      rail(0x7a5135,b,V(2.55,.78,-.64+i*.16),.19,.055);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,material);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.name=tug?'Stranded harbour tug':'Abandoned fishing skiff';
  return mesh;
}

export function addRiverCraft(group) {
  const material=paint(),tug=boat(true,material),skiff=boat(false,material);
  tug.position.set(-195,-.13,17.86);
  tug.rotation.set(.119,.38,-.012,'YXZ');
  skiff.position.set(87,-.06,-27.75);
  skiff.rotation.set(-.13,-.16,.042,'YXZ');
  group.add(tug,skiff);
  return ()=>{
    tug.geometry.dispose();
    skiff.geometry.dispose();
    material.dispose();
  };
}
