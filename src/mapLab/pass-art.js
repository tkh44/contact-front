// Late sun across the actual simulation heightfield. Tracing the contours
// here lets the player see where the bypass climbs out of the river cut.
function mountainRelief(c,park,rand){
  const surface=document.createElement('canvas');
  surface.width=960;surface.height=640;
  const ink=surface.getContext('2d'),img=ink.createImageData(960,640),data=img.data;
  const h=park.elevation;
  for(let z=-320,i=0;z<320;z++)for(let x=-480;x<480;x++){
    const y=h(x,z),e=h(x+1,z),s=h(x,z+1);
    const slope=Math.min(1,Math.max(-1,(e-y)*.96+(s-y)*.7));
    const contour=Math.floor(y/3)!==Math.floor(e/3)||Math.floor(y/3)!==Math.floor(s/3);
    const t=Math.min(1,y/33),light=(contour?-22:0)+slope*49+(rand()-.5)*10;
    data[i++]=184-77*t+light;data[i++]=165-45*t+light;
    data[i++]=111-22*t+light*.84;data[i++]=255;
  }
  ink.putImageData(img,0,0);c.drawImage(surface,-480,-320);
  c.lineCap='round';
  const river=park.riverPolyline.map(p=>[p.x,p.z]);
  for(const [weight,color] of [[29,'#6f694e'],[26,'#c7bd97'],[19,'#2a5152'],[16,'#468286'],[9,'#417479']]){
    stroke(c,river,color,weight);
  }
  for(let i=1;i<river.length;i++){
    const [x,z]=river[i-1],dx=river[i][0]-x,dz=river[i][1]-z,d=Math.hypot(dx,dz);
    for(let j=0;j<d*.65;j++){
      const u=rand(),r=(j%4===0?9:7)*(rand()>.5?-1:1);
      const px=x+u*dx+dz*r/d,pz=z+u*dz-dx*r/d;
      if(j%4===0)dot(c,px,pz,rand()*2+.7,'#847b60','#dbc9a5',.5);
      else stroke(c,[[px,pz],[px+dx*.035,pz+dz*.035]],'#b1d4c193',.8);
    }
  }
}
function mountainMarks(c,park){
  for(const deck of park.crossings){
    c.save();c.translate(deck.x,deck.z);c.rotate(deck.yaw);
    const a=deck.halfLength,w=deck.halfWidth;
    if(deck.kind==='bridge'||deck.footOnly){
      rect(c,-a+2,-w+4,2*a,2*w+1,'#17352dbb');
      rect(c,-a,-w,2*a,2*w,'#d6bc8f');
      for(let j=-w;j<=w;j+=w*2)stroke(c,[[-a,j],[a,j]],'#6a5846',2);
      for(let x=-a;x<a;x+=3)rect(c,x,-w,.7,2*w,'#51463777');
    }else{
      for(let x=-a;x<a;x+=3)dot(c,x,Math.sin(x)*2.8,2.5,'#c6b18b','#e0d8b8',.7);
    }
    c.restore();
  }
  for(const trench of park.earthworkList){
    if(trench.kind!=='trench')continue;
    c.save();c.translate(trench.x,trench.z);c.rotate(trench.yaw);
    rect(c,-trench.rx,-2.4,trench.rx*2,4.8,'#514230');
    for(let i=-trench.rx;i<trench.rx;i+=3)rect(c,i,-3.5,2.5,1.8,'#dfc197');
    c.restore();
  }
  // Masonry gate and hand-laid forecourt.
  let x=-28;
  for(const z of [-5,17]){
    rect(c,x-5,z-4,10,8,'#473b30');rect(c,x-4,z-4,8,6,'#ead1a3');
    rect(c,x-3,z-3,6,4,'#a26e50');
  }
  rect(c,x+1,-2,6,16,'#39251e77');
  rect(c,x-3,-2,5,16,'#e6cf9f');rect(c,x-2,-2,2,16,'#79523e');
  rect(c,344,-32,43,32,'#c9b285');
  dot(c,368,5,4,'#5b5540','#f0dfb2',1.4);
  stroke(c,[[368,5],[373,10]],'#4c4436',1);
  for(let j=0;j<4;j++)rect(c,377+j*4,5,2,12,'#e9d79e');
}
function gateDetails(c,game){
  for(const b of game.s.buildings){
    if(b.hp<=0)continue;
    if(b.kind==='bunker'){
      c.save();c.translate(b.x,b.z);c.rotate(b.rotY||0);
      rect(c,-b.width/2,-b.depth/2,b.width,b.depth,'#544f3f');
      rect(c,1-b.width/2,1-b.depth/2,b.width-2,b.depth-2,b.hp>=b.maxHp/2?'#8a8770':'#726551');
      rect(c,-3,b.depth/2-2,6,1.5,'#302c20');c.restore();
    }else if(b.id==='visitor_lodge_hq'){
      for(const x of [358,375])rect(c,x,-22,3,6,'#473424');
      stroke(c,[[356,-14],[380,-14]],'#f2b973',1);
    }
  }
  if(game.tow==='moving'){
    const t=game.tractor;
    c.save();c.translate(t.x,t.z);c.rotate(-t.hullYaw);
    rect(c,-.7,-13,1.4,13,'#493c2d');
    for(const x of [-4,2])rect(c,x,-13,2.5,5,'#24251e');
    rect(c,-3,-12,6,4,'#6c7543');rect(c,-1,-18,2,9,'#343c2c');c.restore();
  }
}
