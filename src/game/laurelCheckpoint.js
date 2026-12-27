// The abandoned checkpoint and the scenic pullouts share a small set of fixtures.
// These dress existing cover and stay outside the vehicle lanes.
import * as THREE from 'three';

const iron = 0x595952, oak = 0x6b5038, bone = 0xe1d7ae, orange = 0xbd4827;
const v = (x,y,z) => new THREE.Vector3(x,y,z);

export function buildLaurelCheckpoint(parent, ground) {
  const batch = new Map();
  const box = new THREE.BoxGeometry();
  const tooth = new THREE.CylinderGeometry(.2,.76,1,4);
  const cone = new THREE.CylinderGeometry(.035,.235,.68,12);
  const pipe = new THREE.CylinderGeometry(.5,.5,1,8);
  const scratch = new THREE.Object3D();
  function part(geo,color,x,y,z,w,h,d,rotation=0) {
    if (!batch.has(geo)) batch.set(geo,[]);
    scratch.position.set(x,y,z);
    scratch.scale.set(w,h,d);
    if (typeof rotation === 'number') scratch.rotation.set(0,rotation,0);
    else scratch.quaternion.copy(rotation);
    scratch.updateMatrix();
    batch.get(geo).push([scratch.matrix.clone(),color]);
  }
  const up=v(0,1,0), rot=new THREE.Quaternion();
  function beam(a,b,width,depth,tint,shape=box) {
    const axis=b.clone().sub(a);
    const middle=a.clone().lerp(b,.5);
    const distance=axis.length();
    part(shape,tint,middle.x,middle.y,middle.z,width,distance,depth,rot.setFromUnitVectors(up,axis.normalize()));
  }
  // Weathered roadside signs. A single atlas keeps the lettering crisp on approach.
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=1024;
  const ctx=canvas.getContext('2d');
  const atlas=new THREE.CanvasTexture(canvas);
  atlas.colorSpace=THREE.SRGBColorSpace;
  atlas.anisotropy=4;
  const signFace=new THREE.MeshStandardMaterial({map:atlas,roughness:.73,emissiveMap:atlas,emissive:0x555044});
  function sign(row,x,z,yaw,width,bg,label,sub,small=false) {
    const y=ground(x,z), w=width, h=w/4, center=y+(small?1.7:2.55);
    const dx=Math.cos(yaw), dz=-Math.sin(yaw);
    for (const side of [-.38,.38]) {
      const px=x+dx*side*w,pz=z+dz*side*w,base=ground(px,pz)-.32;
      part(box,oak,px,(base+center+h*.38)/2,pz,.15,center+h*.38-base,.17,yaw);
    }
    part(box,0x463e30,x,center,z,w+.1,h+.1,.22,yaw);
    ctx.save();
    ctx.translate(0,row*256);
    ctx.fillStyle=bg;
    ctx.fillRect(0,0,1024,256);
    ctx.lineWidth=8;
    ctx.strokeStyle=ctx.fillStyle='#eadfc2';
    ctx.strokeRect(12,12,1000,232);
    ctx.textAlign='center';
    ctx.font='bold 112px sans-serif';
    ctx.fillText(label,512,136,935);
    ctx.font='bold 52px sans-serif';
    ctx.fillText(sub,512,207,917);
    for(let i=0;i<1800;i++){
      ctx.fillStyle=i%2?'#110c0626':'#fff2cf21';
      ctx.fillRect((i*677)%1024,(i*17.31)%256,3+(i%20),1+i%4);
    }
    ctx.restore();
    const geo=new THREE.PlaneGeometry(w,h);
    const uv=geo.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setY(j,(uv.getY(j)+3-row)/4);
    const face=new THREE.Mesh(geo,signFace);
    face.position.set(x-.114*dz,center,z+.114*dx);
    face.rotation.y=yaw;
    parent.add(face);
  }
  sign(0,-37,20.7,-1.92,4.8,'#633a23','SUGARLANDS','VISITOR CENTER    ↑',true);
  sign(1,-63,-4.9,-1.28,4.4,'#2e493b','US 441   SOUTH','PARK ENTRANCE    ↑');
  sign(2,29,-204.4,-1.2,4.3,'#694527','HIGHLINE','SCENIC OVERLOOK',true);
  sign(3,-40,-10.9,-1.32,3.4,'#8c2821','STOP','CHECKPOINT',true);
  // Leaning posts and sagging concertina on the OUTSIDE of both bunker lines.
  const wire=[];
  function entanglement(x,z,length,slope) {
    const bays=Math.ceil(length/3), turns=Math.round(length*1.35);
    const at=(u,dy,dz=0)=>v(x+u,ground(x+u,z+slope*u)+dy,z+slope*u+dz);
    for(let i=0;i<=bays;i++){
      const d=length*i/bays;
      beam(at(d,-.22),at(d,1.18,i%3===1?.14:-.08),.082,.084,iron);
      if(i%3===0)beam(at(d,.94),at(d,-.15,-.73),.064,.064,iron);
      if(i)for(const dy of [.43,.92])wire.push(at(d-length/bays,dy),at(d,dy));
    }
    let last;
    for(let i=0;i<=turns*12;i++) {
      const a=i*Math.PI/6;
      const p=at(length*i/(turns*12),.54+.47*Math.cos(a),.48*Math.sin(a));
      if(last) wire.push(last,p);
      if(i%5===0)wire.push(p.clone().addScalar(-.065),p.clone().addScalar(.065));
      last=p;
    }
  }
  entanglement(-12,-13.7,24,-.075);
  entanglement(-11,23.7,26,.09);
  entanglement(87,25,20,.13);
  entanglement(319,-43,12,.13);
  const coil=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire),new THREE.LineBasicMaterial({color:0x605c52}));
  coil.name='Gate wire';
  parent.add(coil);
  for(const [x,z] of [[-12,-9.7],[-10,19.8],[82,-6],[80,23]]){
    for(let i=0;i<6;i++){
      const px=x+i*2.46,pz=z+.55*(i%2),h=1.05+.16*Math.sin(i*5);
      part(tooth,i%2?0x9b9687:0xb9b1a0,px,ground(px,pz)+h*.38,pz,1.48,h,1.48,.73+.1*Math.sin(px));
    }
  }
  // Two raised booms frame the central road. The open roadway is fully usable.
  for(const s of [-1,1]){
    const z=6+s*9.6, x=-34, y=ground(x,z);
    part(box,iron,x,y+.51,z,.44,1.4,.46);
    part(box,orange,x,y+1.21,z,.58,.3,.54);
    for(let j=0;j<11;j++){
      const p=k=>v(x,y+1.33+k*.44,z+s*k*.092);
      beam(p(j),p(j+1),.135,.16,j%2?orange:bone);
    }
    for(let j=0;j<4;j++){
      const cx=-38-j*2.5,cz=6+s*(9.2+j*.22),cy=ground(cx,cz);
      part(box,0x36332f,cx,cy+.025,cz,.56,.09,.56,.2*j);
      part(cone,orange,cx,cy+.402,cz,1,1,1);
      part(pipe,bone,cx,cy+.46,cz,.262,.108,.262);
    }
  }
  // Galvanized double shoulder rails follow the grade, with alternating reflectors.
  function guardrail(a,b,n) {
    const yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
    let prior;
    for(let i=0;i<=n;i++){
      const t=i/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t,y=ground(x,z);
      // Distinct block-outs and a dark lower flange keep the rail from
      // reading as a second lane stripe at the tactical camera height.
      const end=i===0 || i===n;
      part(box,0x43392e,x,y+.38,z,.23,1.35,.33,yaw);
      part(box,0x605948,x,y+.82,z,.28,.31,.46,yaw);
      if(end || i%2===0)part(box,end ? 0xd98e2c : 0xeeb95a,x,y+1.045,z,end ? .37 : .18,.16,.31,yaw);
      const here=v(x,y+.74,z);
      if(prior){
        beam(prior,here,.18,.18,0x4e504b);
        beam(prior.clone().add(v(0,.15,0)),here.clone().add(v(0,.15,0)),.12,.125,0x797b72);
      }
      prior=here;
    }
  }
  // Timber grade, on the exposed shoulder between the two tree lines.
  guardrail([-181,-99],[-210,-115],10);
  guardrail([-210,-115],[-230,-137],9);
  guardrail([-230,-137],[-233,-162],8);
  guardrail([-216,-168],[-219,-192],8);
  guardrail([-36,-204],[-3,-194],11);
  guardrail([5,-191],[30,-183],8);
  guardrail([62,-194],[111,-183],16);
  // Leave the river-side trail landing open on the downhill shoulder.
  guardrail([68,-176],[80,-173.5],4);
  guardrail([92,-171],[103,-168.8],4);
  for(const [geometry,list] of batch){
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.84}),list.length);
    const tint=new THREE.Color();
    list.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.setHex(c))});
    mesh.name='Laurel Gate roadside fixtures';
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
  }
}
