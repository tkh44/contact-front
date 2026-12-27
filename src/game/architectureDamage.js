import { isConcreteRuin } from './rubbleSurface.js';
import * as THREE from 'three';
import { architecturalBatch, plotSeed } from './architecture.js';

const strikePlane=[0,1.50,1.24,.87];

// Share a plot-specific strike plane between the fractured shell and
// exposed floor timbers. Steep rakes split a gable, shallow ones strip
// the street frontage. Successive hits always enlarge the same breach.
function strike(b,stage) {
  const seed=plotSeed(b);
  const rake=b.kind==='house' ? .69+((seed>>>14)%9)*.105 : 1.12;
  return {side:seed%2?1:-1, plane:strikePlane[stage], rake, front:2-rake};
}

// Clip actual triangles, including their UVs, so shadows and silhouettes
// agree. Only touched meshes get private buffers. No material clipping,
// render passes or per-pixel work on the rest of the map.
function fracture(source, matrix, distance) {
  const {position}=source.attributes, count=position.count;
  const point=new THREE.Vector3(), field=new Float32Array(count);
  let nearest=Infinity;
  for(let i=0;i<count;i++) {
    point.fromBufferAttribute(position,i).applyMatrix4(matrix);
    field[i]=distance(point.x,point.y,point.z);
    nearest=Math.min(nearest,field[i]);
  }
  if(nearest>.16) return null;
  const index=source.index?.array, length=index?.length ?? count;
  const faces=new Uint32Array(length*2), edges=[], polygon=[];
  let used=0;
  for(let i=0;i<length;i+=3) {
    let a=index ? index[i+2] : i+2;
    const first=index ? index[i] : i, second=index ? index[i+1] : i+1;
    if(field[first]>=0 && field[second]>=0 && field[a]>=0) {
      faces[used++]=first;
      faces[used++]=second;
      faces[used++]=a;
      continue;
    }
    if(field[first]<0 && field[second]<0 && field[a]<0) continue;
    polygon.length=0;
    for(let j=i;j<i+3;j++) {
      const b=index ? index[j] : j;
      if((field[a]<0)!==(field[b]<0)) {
        polygon.push(count+edges.length/3);
        edges.push(a,b,field[a]/(field[a]-field[b]));
      }
      if(field[b]>=0) polygon.push(b);
      a=b;
    }
    faces[used++]=polygon[0];
    faces[used++]=polygon[1];
    faces[used++]=polygon[2];
    if(polygon.length===4) {
      faces[used++]=polygon[0];
      faces[used++]=polygon[2];
      faces[used++]=polygon[3];
    }
  }
  const result=new THREE.BufferGeometry(), size=count+edges.length/3;
  for(const [name,attr] of Object.entries(source.attributes)) {
    const width=attr.itemSize, data=new Float32Array(size*width);
    if(!attr.isInterleavedBufferAttribute && !attr.normalized) data.set(attr.array);
    else for(let i=0;i<count;i++)for(let j=0;j<width;j++) data[i*width+j]=attr.getComponent(i,j);
    let offset=count*width;
    for(let i=0;i<edges.length;i+=3)for(let j=0;j<width;j++) {
      const a=data[edges[i]*width+j],b=data[edges[i+1]*width+j];
      data[offset++]=a+(b-a)*edges[i+2];
    }
    result.setAttribute(name,new THREE.BufferAttribute(data,width));
  }
  if(!result.attributes.color)
    result.setAttribute('color',new THREE.BufferAttribute(new Float32Array(size*3).fill(1),3));
  const color=result.attributes.color;
  for(let i=0;i<size;i++) {
    const ash=i<count ? Math.min(1,Math.max(0,field[i])/.16) : 0;
    const f=.18+.82*ash*ash;
    color.setXYZ(i,color.getX(i)*f,color.getY(i)*f,color.getZ(i)*f);
  }
  const Index=size>65535 ? Uint32Array : Uint16Array;
  result.setIndex(new THREE.BufferAttribute(new Index(faces.subarray(0,used)),1));
  return result;
}

// Restore from the original rather than fracturing the previous frame.
// Rewinding, and a GLB arriving after a hit, follow the same path.
export function restoreExterior(rec) {
  for(const {mesh,geometry,material} of rec.fractures || []) {
    mesh.geometry.dispose();
    mesh.geometry=geometry;
    if(material) {
      mesh.material.dispose();
      mesh.material=material;
    }
  }
  rec.fractures=null;
  rec.exteriorStage=0;
}

export function fractureExterior(rec,b,stage) {
  restoreExterior(rec);
  if(!stage || stage>=4) return;
  const model=rec.variants.intact;
  rec.exteriorStage=stage;
  model.updateWorldMatrix(true,true);
  const inverse=rec.group.matrixWorld.clone().invert();
  const {side,plane,rake,front}=strike(b,stage);
  const distance=(x,y,z)=>plane-y/b.height-side*rake*x/b.width-front*z/b.depth
    +.035*Math.sin(x*3+z*2.7)+.022*Math.sin(z*6-y*3.3);
  rec.fractures=[];
  model.traverse(mesh=>{
    if(!mesh.isMesh || Array.isArray(mesh.material)) return;
    const geometry=mesh.geometry;
    const cut=fracture(geometry,new THREE.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld),distance);
    if(!cut) return;
    const material=mesh.material.vertexColors ? null : mesh.material;
    if(material) {
      mesh.material=material.clone();
      mesh.material.vertexColors=true;
      mesh.material.userData.clonedForInstance=true;
    }
    mesh.geometry=cut;
    rec.fractures.push({mesh,geometry,material});
  });
}

// Fresh spall at the foot of the strike grows into broken joists, a
// fractured deck and exposed reinforcement. The entrance stays readable.
export function fallenMasonry(b,stage) {
  const batch=architecturalBatch('Spall and sheared courses');
  const {box,finish}=batch;
  let seed=plotSeed(b);
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const {side,plane,rake,front:fall}=strike(b,stage);
  const W=b.width/2,D=b.depth/2;
  const flat=b.kind==='apartment' && b.style!=='motel';
  const stone=isConcreteRuin(b);
  const shades=stone?[0x78756d,0x55524e,0xaba598,0x454341]:[0x844e39,0x53463a,0x9b785d,0x51362a];
  const front=flat ? D*3/4.095 : D;
  // A low fan of splinters on the firing floor. This prefix is only
  // drawn during inspection, never suspended in a breached exterior.
  if(flat || b.kind==='house' || b.kind==='lodge' || b.kind==='silo') {
    const floor=flat ? b.height*2.78/10.73 : .64;
    const x=side*W*.58,z=front*.55;
    for(let i=0;i<stage*18;i++) {
      const angle=rand()*Math.PI*2,radius=rand()*(.57+.52*stage);
      box(i%3?0x37312a:shades[i%4],x+radius*Math.cos(angle),floor+.025,
        z+radius*Math.sin(angle),.14+rand()*.36,.026+rand()*.042,.09+rand()*.18,angle);
    }
  }
  const roomCount=batch.indexCount;
  for(let i=0;i<stage*22;i++) {
    const l=rand(), x=side*W*(.96-.65*l), z=front+.3+rand()*(.85+stage*.4)*(1-l*.66);
    const h=.11+rand()*.17*(1+Math.floor(i/22));
    box(shades[i%4],x,h*.47,z,h*1.6,h,h*1.12,rand()*3,rand()-.5,rand()-.5);
  }
  if(stage>=2) {
    for(let i=0;i<stage*2;i++) {
      const x=side*W*(.42+.47*rand()),z=front+.71+rand()*.73;
      box(stone?0x66635c:0x40352d,x,.36,z,1.55+rand(),.19,stone?.68:.23,rand(),rand()*.38,rand()*.37);
    }
  }
  // Draw the apron in both views. Terminate the batch here for inspection
  // so upper-storey wreckage can never obscure a soldier on the firing floor.
  const apron=batch.indexCount;
  if(flat || b.kind==='house') {
    const scale=b.height/(b.stories===4?13.13:10.73);
    const decks=flat ? Array.from({length:b.stories},(_,i)=>(.38+2.4*i)*scale) : [.51,2.87,5.28];
    const spacing=flat ? .94 : .55;
    for(const y of decks) {
      for(let u=W-(flat?1.4:.55);u>-W;u-=spacing) {
        // Project the strike onto each storey, bridging back into the slab.
        const edge=(plane-y/b.height-rake*u/b.width)*b.depth/fall;
        if(edge>front+.4) break;
        const x=side*u, end=Math.min(front-.21,edge+.12+rand()*1.72);
        const start=flat ? edge-2.6 : -D+.23;
        if(end<=start) continue;
        const joist=rand()<.24, span=end-start;
        const color=flat ? (joist?0x383532:0x514e49) : (joist?0x3c2f24:0x69523d);
        box(color,x,y,(start+end)/2,spacing*(joist?.38:.98),.21,span,0,flat?rand()*.17:0);
        box(flat?0x663f2c:0x977552,x,y-.036,end+.23,flat?.06:.12,.09,.81,rand()*.24,rand()*.54);
        for(let j=0;j<3;j++) {
          box(shades[j],x+rand()*.42-.21,y+.18,end-rand()*1.25,
            .14+rand()*.51,.09+rand()*.17,.23+rand()*.45,rand()*3,rand()*.54,rand()*.47);
        }
      }
    }
  }
  const mesh=finish();
  mesh.userData.roomCount=roomCount;
  mesh.userData.apronCount=apron;
  return mesh;
}
