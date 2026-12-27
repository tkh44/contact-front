// Bake a ten-metre apron into the existing road texture's alpha channel.
// Inverse of the building group's -rotY. Keep the road and trail channels
// independent so a compacted doorstep never changes a track or navigation.
export function bakeHousePlots(data,{width,depth,minX,minZ},buildings,roads) {
  for(const b of buildings) {
    const rx=b.width*.5,rz=b.depth*.5,c=Math.cos(b.rotY||0),s=Math.sin(b.rotY||0);
    const ex=Math.abs(c)*rx+Math.abs(s)*rz+11, ez=Math.abs(s)*rx+Math.abs(c)*rz+11;
    // Bias the footpath toward the nearest street in front of the entrance.
    // If the road passes behind the house, dissolve into the farmyard instead.
    const porch=b.kind==='house'&&b.id!=='mynatt_mill'&&b.id!=='bldg_stables';
    let reach=7.15,bend=0,closest=32;
    if(porch)for(const road of roads) {
      const dx=road.x2-road.x1,dz=road.z2-road.z1;
      const x=road.x1-b.x,z=road.z1-b.z;
      const t=Math.min(1,Math.max(0,-((x+s*rz)*dx+(z-c*rz)*dz)/(dx*dx+dz*dz||1)));
      const u=c*(x+t*dx)+s*(z+t*dz),v=c*(z+t*dz)-s*(x+t*dx)-rz;
      const d=Math.hypot(u,v);
      if(v<1 || d>=closest) continue;
      closest=d;
      reach=Math.max(5.6,Math.min(10,v+1.8));
      bend=Math.max(-.83,Math.min(.83,u/v));
    }
    const x1=Math.max(minX,Math.floor(b.x-ex)), x2=Math.min(minX+width,b.x+ex);
    const z1=Math.max(minZ,Math.floor(b.z-ez)), z2=Math.min(minZ+depth,b.z+ez);
    for(let z=z1;z<z2;z++)for(let x=x1;x<x2;x++) {
      const dx=x+.5-b.x,dz=z+.5-b.z;
      const u=dx*c+dz*s,v=dz*c-dx*s;
      let d=Math.hypot(Math.max(0,Math.abs(u)-rx),Math.max(0,Math.abs(v)-rz));
      if(porch && v>rz) {
        const walk=v-rz,t=walk/reach;
        const across=Math.abs(u-bend*Math.max(0,walk-1.45));
        // Low values at the steps keep a hard contact shadow. The walk
        // narrows and loses definition where it reaches undisturbed soil.
        d=Math.min(d,1.97+Math.max(0,across-.79)*3.28+7*t**5);
      }
      const i=((z-minZ)*width+x-minX)*4+3;
      data[i]=Math.min(data[i],Math.round(d*25.5));
    }
  }
}
