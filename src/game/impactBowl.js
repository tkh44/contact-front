// The terrain pass opens the opaque center of a dry-land strike. Keep
// shallow overlays where an elevated span or waterline needs an intact bed.
import * as THREE from 'three';

// Radius, lift, soil brightness, opacity, in order from seat to ejecta.
const profile = [
  [0,    0,    .048, 1],
  [.20,  .005, .074, 1],
  [.39,  .04,  .15,  1],
  [.52,  .19,  .42,  1],
  [.64,  .62,  .91,  1],
  [.73,  1,    1.60, 1],
  [.83,  .67,  1.18, .97],
  [.99,  .21,  .74,  .83],
  [1.16, .04,  .60,  .44],
  [1.4,  0,    .72,  0]
];

export function impactBowl(x,z,radius,hard,ground,excavate=false) {
  const sides=36;
  const positions=[],colors=[],uvs=[],indices=[],clods=[];
  const lift=Math.min(.49,radius*.158)*(hard ? .63 : 1);
  const depth=excavate ? Math.min(.54,radius*.132)*(hard ? .62 : 1) : 0;
  const seed=x*1.271-z*.734;
  const tone=hard ? [.88,.91,.94] : [1.08,.73,.47];
  const directions=Array.from({length:sides},(_,i)=>{
    const angle=i*Math.PI*2/sides+seed;
    const split=Math.sin(angle*11+seed)*Math.cos(angle*7);
    const irregular=1+.087*Math.sin(angle*3)+.062*Math.cos(angle*5-seed)+.061*split;
    const sector=Math.floor(i/6);
    const clodIndex=Math.abs(Math.floor(seed)+sector*7)%4;
    return {dx:Math.cos(angle)*irregular,dz:Math.sin(angle)*irregular,split,clodIndex};
  });
  for (let j=0;j<profile.length;j++) {
    const [r,h,tint,opacity]=profile[j];
    for(let i=0;i<(j ? sides : 1);i++) {
      const {dx,dz,split}=directions[i];
      const grit=Math.sin(i*143.7+j*89.34+seed)*Math.cos(i*18.4+seed);
      const distance=radius*r*(1+grit*(r>1 ? .12 : .04));
      const wx=x+dx*distance,wz=z+dz*distance;
      const relief=h*(1+.32*split+.21*grit);
      const hollow=depth*Math.max(0,1-(distance/(.42*radius))**2);
      const wy=ground(wx,wz)+.034+lift*relief-hollow;
      positions.push(wx,wy,wz);
      // UVs keep grit in world metres so a heavy strike does not enlarge the stones.
      uvs.push((wx*.87+wz*.5)/3.25,(wz*.87-wx*.5)/3.25);
      const light=(excavate && j<3 ? tint+.08 : tint)*(1+.34*grit+.21*split);
      const alpha=opacity*(r>1 ? 1+.42*split+.42*grit : 1);
      colors.push(tone[0]*light,tone[1]*light,tone[2]*light,alpha);
      // Put clods directly on six irregular points of the lip. Do not use a
      // fixed elevation offset, which leaves stones hanging over small impacts.
      if (j===5 && i%6===directions[i].clodIndex) clods.push([wx,wy,wz]);
      if (!j) continue;
      const a=1+(j-1)*sides+i,b=1+(j-1)*sides+(i+1)%sides;
      // Increasing angle runs clockwise in XZ from above. Reverse the fan
      // and both strip triangles so the top surface faces the commander.
      if (j===1) indices.push(0,b,a);
      else indices.push(a-sides,b-sides,a,b-sides,b,a);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return {geo,clods};
}
