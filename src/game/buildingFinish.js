import * as THREE from 'three';

// Keep the shared PBR maps and one batch per material. Adjust the scale
// of the existing normals, leaving glass and the source GLB untouched.
export function finishFacade(surface,material) {
  const response={
    roof:[.88,.76,.73],wood:[.97,0,.88],plaster:[1,0,.72],cast:[1,0,.92],brick:[.97,0,1.08]
  }[surface];
  if (!response) return;
  const [roughness,metalness,relief]=response;
  material.roughness*=roughness;
  material.metalness*=metalness;
  material.normalScale.multiplyScalar(relief);
}

// A single shared wood-fibre and grit tile. The upper half of the UV
// atlas carries timber, the lower half chalk, stone, plaster and cloth.
// UVs are allocated per box, with a fresh offset for each plank.
let grain;
function millTexture() {
  if (grain) return grain;
  const size=256,data=new Uint8Array(size*size*4);
  let seed=2461;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let y=0;y<size;y++) {
    let fibre=random();
    for(let x=0;x<size;x++) {
      const wood=y>127;
      fibre=.92*fibre+.08*random();
      const wave=Math.sin(y*1.71+Math.sin(x*.043+y*.05)*1.5+Math.sin(y*1.6));
      const stain=wood ? (wave+1)*12+Math.max(0,.54-fibre)*325 : 8;
      const value=Math.max(85,255-stain-random()*(wood?24:31));
      const i=4*(y*size+x);
      data[i]=value;
      data[i+1]=value;
      data[i+2]=value;
      data[i+3]=255;
    }
  }
  grain=new THREE.DataTexture(data,size,size);
  grain.name='Floorboard grain and limewash';
  grain.generateMipmaps=true;
  grain.magFilter=THREE.LinearFilter;
  grain.minFilter=THREE.LinearMipmapLinearFilter;
  grain.wrapS=THREE.RepeatWrapping;
  grain.needsUpdate=true;
  return grain;
}

export function roomFinish() {
  return new THREE.MeshStandardMaterial({map:millTexture(),vertexColors:true,roughness:.86});
}

export function shadeJoinery(geo,tint,y,width,depth,floor) {
  const {position,normal,uv}=geo.attributes;
  const colors=new Float32Array(position.count*3);
  const grain=floor && y>.55;
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),z=position.getZ(i),h=position.getY(i);
    const wall=Math.min(width/2-Math.abs(x),depth/2-Math.abs(z));
    const ground=grain ? .56+.44*Math.min(1,Math.max(0,wall)*.75) :
      .65+.35*Math.min(1,Math.max(0,h-.62)*2.3);
    const ao=ground*(normal.getY(i)>.5 ? 1 : .84);
    colors[3*i]=tint.r*ao;
    colors[3*i+1]=tint.g*ao;
    colors[3*i+2]=tint.b*ao;
    if(grain) {
      const shift=Math.abs(Math.sin(z*31+x*.03));
      uv.setXY(i,x*.26+shift*.11,.55+uv.getY(i)*.1+shift*.28);
    } else uv.setXY(i,uv.getX(i),.025+uv.getY(i)*.45);
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
}
