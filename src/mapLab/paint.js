// Cache the illustrated survey at two pixels per metre. Dynamic units, shell
// holes, sight reports and routes are drawn from the current battle each frame.
function stroke(c,p,color,w,dash=[]){
  c.beginPath();for(const [x,y] of p)c.lineTo(x,y);
  c.strokeStyle=color;c.lineWidth=w;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function dot(c,x,z,r,color,border=null,width=1){
  c.beginPath();c.arc(x,z,r,0,Math.PI*2);c.fillStyle=color;c.fill();
  if(border){c.strokeStyle=border;c.lineWidth=width;c.stroke()}
}
function rect(c,x,z,w,h,col){c.fillStyle=col;c.fillRect(x,z,w,h)}
function survey(engine){
  const {mapId:id,land}=engine,[w,h]=land.frame, canvas=document.createElement('canvas');
  canvas.width=w*4;canvas.height=h*4;
  const c=canvas.getContext('2d');c.scale(2,2);c.translate(w,h);
  let seed=843;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const scatter=(x,z,r,n)=>{
    for(let i=0;i<n;i++){
      const d=Math.sqrt(rand())*r,t=rand()*Math.PI*2;
      c.save();c.translate(x+Math.cos(t)*d,z+Math.sin(t)*d);c.rotate(rand()*6);
      rect(c,-2,-1,1+rand()*6,1+rand()*4,['#b6a582','#5b5143','#817562','#a69779','#483e33'][i%5]);c.restore()
    }
  };
  const crater=(x,z,r)=>{
    scatter(x,z,r*1.6,25);
    dot(c,x,z,r,'#a99474','#65553f',2);
    dot(c,x,z-1,r*.8,'#493d33');dot(c,x,z-2,r*.53,'#2e2e24')
  };
  const tree=(x,z,r)=>{
    dot(c,x+r*.42,z+r*.58,r,'#273b26a0');
    dot(c,x,z,r,rand()>.4?'#455b36':'#304d38');
    dot(c,x-r*.2,z-r*.16,r*.78,rand()>.6?'#788643':'#617445');
    dot(c,x-r*.25,z-r*.37,r*.45,'#acb55765')
  };
  const wall=(x,z,x1,z1,width=15)=>{
    const pts=[[x,z],[x1,z1]];
    stroke(c,[[x+4,z+7],[x1+4,z1+7]],'#231f19a0',width+3);
    stroke(c,pts,'#574c3b',width+3);stroke(c,pts,'#b3a485',width);
    stroke(c,pts,'#e2cd9f',width,[6,6]);stroke(c,pts,'#817058',width-7);
    stroke(c,pts,'#4c4137',width-9,[1,7]);
  };
  const tower=(x,z,r)=>{
    dot(c,x+5,z+6,r+2,'#372d25a4');
    dot(c,x,z,r,'#bba985','#423c32',3);dot(c,x,z,r*.66,'#544a3a','#e3cc9b',2);
    dot(c,x,z,r*.43,'#292620');
    for(let a=0;a<6.25;a+=Math.PI/6)rect(c,x+Math.cos(a)*(r-3)-2,z+Math.sin(a)*(r-3)-2,4,4,'#ead8af');
  };
  rect(c,-w,-h,2*w,2*h,'#a9ad78');
  if(id==='plain'||id==='anne'||(id==='orchard'||id==='last'||id==='light')){
    c.save();c.rotate(-.18);
    for(let x=-w-100;x<w+80;x+=99)for(let z=-h-120;z<h+110;z+=113){
      rect(c,x,z,97,110,['#c7b274','#b2ad65','#8f9e61','#ad995c','#beb886'][Math.floor(rand()*5)]);
      for(let i=1;i<96;i+=4)rect(c,x+i,z,1,110,'#39320e26');
      for(let i=0;i<8;i++)tree(x+rand()*100,z+rand()*3,2+rand()*3);
    }
    c.restore();
    if(id==='plain'){
      for(const i of [-1,1])for(let j=1;j<9;j++){
        stroke(c,[[-480,i*105+50+j*5],[480,-i*105+50+j*5]],'#64573c5c',1);
      }
      for(let i=0;i<4;i++)stroke(c,[[-248+i*5,-260],[-164+i*5,280]],i%2?'#617141':'#848664',5);
      c.beginPath();c.ellipse(282,8,89,138,-.31,0,Math.PI*2);c.strokeStyle='#d6b977';c.lineWidth=11;c.stroke();
    }
  }
  if(id==='gate'||id==='right')mountainRelief(c,land.park,rand);
  if(id==='siversk')riverPlain(c,rand,tree,engine);
  if(id==='estate')courtGround({c,tree,rand});
  if(id==='veyra'){
    rect(c,-w,-h,2*w,2*h,'#463f32');
    for(let i=-940;i<640;i+=10)stroke(c,[[i,320],[i+640,-320]],'#68563e',3);
    rect(c,-258,-257,516,514,'#b0af7d');
    rect(c,-252,-253,506,169,'#bdae8d');
    for(let i=-252;i<252;i+=15)for(let j=-253;j<-90;j+=12)rect(c,i,j,14,11,rand()>.5?'#ebd0a13d':'#8077671a');
    for(let x=80;x<230;x+=76)for(let z=77;z<221;z+=76){
      rect(c,x,z,61,61,'#6a844a');stroke(c,[[x,z],[x+61,z+61]],'#cdb482',5);stroke(c,[[x+61,z],[x,z+61]],'#cdb482',5);
      for(let j=0;j<=60;j+=7){tree(x+j,z,4);tree(x,z+j,4)}
    }
    for(let j=0;j<45;j++)tree(-244+rand()*37,-235+rand()*450,3+5*rand());
    for(let j=0;j<8;j++){rect(c,-99+j*27,-231,7,7,'#5e4c37');rect(c,-101+j*27,-234,7,7,'#e2cfab')}
  }
  if(id==='light')orchardDetails(c,rand);
  if(isStation(id)){
    for(let j=-170;j<180;j+=12){
      const line=[];for(let x=-250;x<260;x+=10)line.push([x,j+6*Math.sin(x/25+j/75)]);
      stroke(c,line,'#60643c55',1)
    }
    for(const side of [-1,1])for(let i=0;i<112;i++)tree(side*(160+rand()*78),rand()*300-150,2+rand()*6);
    stroke(c,[[-9,-42],[-9,157]],'#665540',22);
    stroke(c,[[-9,-42],[-9,157]],'#332e26',17,[3,3]);
    for(const x of [-14,-4])stroke(c,[[x,-42],[x,157]],'#c5c3ac',2);
    rect(c,-27,-54,37,20,'#927b5f');
  }
  for(let j=0;j<13000;j++)rect(c,(rand()*2-1)*w,(rand()*2-1)*h,rand()*3,1,rand()>.48?'#39341a22':'#f9e9ad38');
  for(const f of id==='siversk'?engine.INITIAL_FORESTS:land.forests)for(let i=0;i<f.radius*2.1;i++){
    const a=rand()*Math.PI*2,d=Math.sqrt(rand())*f.radius;
    tree(f.x+d*Math.cos(a),f.z+d*Math.sin(a),rand()*5+4)
  }
  c.lineCap='round';
  for(const road of id==='siversk'?engine.ROAD_SEGMENTS:land.roads){
    const {x1,z1,x2,z2,halfWidth:r,kind}=road;if(kind==='water')continue;
    if(id==='estate'){carriage(c,road);continue}
    const pts=[[x1,z1],[x2,z2]];
    stroke(c,pts,'#55442b99',2*r+3);stroke(c,pts,kind==='asphalt'?'#716e5c':'#dcca98',2*r);
    stroke(c,pts,kind==='asphalt'?'#898674':'#ac9469',1.5*r);
    stroke(c,pts,kind==='asphalt'?'#d5c891':'#c7b989',kind==='asphalt'?1:r*.66,kind==='asphalt'?[6,5]:[]);
  }
  c.lineCap='butt';
  if(id==='gate'||id==='right')mountainMarks(c,land.park);
  if(id==='siversk')crossings(c,rand,engine);
  if(id==='plain')countryArt(c,rand,tree,engine);
  if(id==='anne')parishArt(c,tree,scatter);
  if(id==='estate')curtain({c,scatter,rand});
  if(id==='veyra'){
    const ring=[[-210,-272],[210,-272],[272,-210],[272,210],[210,272],[-210,272],[-272,210],[-272,-210]];
    ring.forEach(([x,z],i)=>wall(x,z,...ring[(i+1)%8],22));
    for(const pt of [...ring,[0,-272],[0,272],[272,0],[-272,0]])tower(...pt,19);
    rect(c,-110,-98,220,196,'#574d3e');
    for(const side of [-1,1]){
      wall(-101,side*88,101,side*88,20);wall(side*97,-90,side*97,90,20);
      wall(-55,side*48,55,side*48,16);wall(side*55,-52,side*55,52,16);
      for(const j of [-1,1])tower(86*side,76*j,21);
    }
    scatter(0,0,92,840);
    for(const [x,z,r] of [[50,25,21],[-45,-75,18],[-9,42,14],[-69,52,15],[-126,-267,13],[273,107,13],[137,269,12],[-271,87,11],[-127,104,9],[52,-212,7],[94,143,8],[213,-11,11],[-196,-91,9],[-9,170,12]]){
      scatter(x,z,r*2.4,60);crater(x,z,r)
    }
    for(const z of [-1,1])for(const x of [-1,1])scatter(x*242,z*241,26,110);
    stroke(c,[[0,-260],[0,-103]],'#3a3526ac',1,[6,5]);
    stroke(c,[[0,102],[0,260]],'#3a3526ac',1,[6,5]);
    stroke(c,[[-260,0],[-110,0]],'#3a3526ac',1,[6,5]);
    stroke(c,[[112,0],[260,0]],'#3a3526ac',1,[6,5]);
  }
  if((id==='orchard'||id==='last'||id==='light')){
    // Street furniture and the district pickup landmark.
    for(const z of [48,52,56,60,64])rect(c,-33,z,4,3.8,'#635543');
    rect(c,-31,47,1,21,'#f1d5ae');
    rect(c,9,52,2,15,'#a54936');
    for(let j=0;j<4;j++){
      c.save();c.translate(-61,-38);c.rotate(j*Math.PI/2+.37);
      rect(c,-1.6,0,3.2,20,'#766144');rect(c,-4,7,5,13,'#ead6a6');c.restore()
    }
    dot(c,-61,-38,4,'#a54936');
  }
  if(id==='light')orchardDetails(c,rand);
  if(isStation(id)){
    rect(c,-220,-149,440,298,'#22342926');rect(c,-135,-27,6,6,'#9e3422');
    for(const [x,z] of [[-218,0],[218,0]])stroke(c,[[x,-147],[x,147]],'#364126',5,[3,3]);
  }
  if(id==='shift'||id==='dusk')siding(c,rand,tree);
  for(const p of land.props)rect(c,p.x-2,p.z-1,4,2,'#514b38');
  return canvas;
}
