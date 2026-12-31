// Static two-pixel survey, in metres. The three farms have different field
// directions. Keep the long ovals, the dry ditch and the highway visible
// when the tactical layer is removed. Only the actual groves give cover.
function countryGround(c,rand,m){
  const shape=(p,fill)=>{
    c.beginPath();for(const [x,z] of p)c.lineTo(x,z);
    c.closePath();c.fillStyle=fill;c.fill();
  };
  const field=(p,a,b,angle,span,mode=0)=>{
    c.save();shape(p,a);c.clip();
    const xs=p.map(v=>v[0]),zs=p.map(v=>v[1]);
    const x0=Math.min(...xs),z0=Math.min(...zs);
    const w=Math.max(...xs)-x0,h=Math.max(...zs)-z0;
    const r=Math.ceil(Math.hypot(w,h)/2);
    c.translate(x0+w/2,z0+h/2);c.rotate(angle);
    for(let z=-r,j=0;z<r;z+=span,j++){
      rect(c,-r,z,2*r,span*.48,b);
      rect(c,-r,z,2*r,1,'#fff9c326');
      if(j%6===0){
        rect(c,-r,z,2*r,1,'#5e401f44');
        rect(c,-r,z+2.3,2*r,.8,'#5e401f40');
      }
      if(mode===1&&j%2===0)for(let x=-r+8;x<r;x+=12){
        const y=z+rand()*1.6;
        dot(c,x+2,y+3,3.2,'#3628106b');
        dot(c,x,y,3.1,'#c78838','#89602d',.6);
        dot(c,x-.8,y-.8,2.1,'#efbb60');
      }
      if(mode===2){
        for(let x=-r;x<r;x+=13){
          const i=x+rand()*2;
          rect(c,i,z,8+rand()*3,3,'#3329107a');
          rect(c,i-1,z-1.6,9+rand()*2,2.4,'#a8a459');
        }
      }
      if(mode===3&&j%3===1){
        const x=rand()*r*1.8-r*.9;
        dot(c,x+3,z+3,4.6,'#563f1b80');
        dot(c,x,z,4.5,'#b6803a','#835827',.9);
        dot(c,x-.4,z-1.2,3.6,'#f6d792');
        dot(c,x-.4,z-1.2,1.6,'#9a622c');
      }
    }
    c.restore();
    stroke(c,[...p,p[0]],'#42361944',1.7);
  };
  rect(c,-480,-320,960,640,'#967645');
  // West of the drainage cut. Stone benches curve around the press.
  field([[-490,-340],[-260,-340],[-236,-146],[-349,-127],[-490,-181]],'#8b834d','#545f3988',-.2,8,2);
  field([[-490,-181],[-346,-127],[-236,-146],[-203,43],[-490,48]],'#807942','#64703785',-.17,13);
  field([[-490,48],[-325,48],[-368,182],[-490,207]],'#d1a65c','#a96c3e70',1.86,6);
  field([[-490,207],[-368,182],[-399,329],[-490,329]],'#99a060','#7d8248ad',-.25,9,1);
  field([[-325,45],[-203,43],[-183,213],[-275,332],[-399,329]],'#9fa65e','#837a4658',-1.2,7);
  // High stubble in the middle, an uncut strip below the elevator.
  field([[-260,-335],[109,-335],[94,-220],[-233,-129]],'#c89556','#b4863e90',-.3,6,3);
  field([[-236,-130],[92,-224],[149,-111],[-213,3]],'#d0af6d','#ffde864f',1.29,5);
  field([[-215,-1],[150,-112],[167,-31],[-206,53]],'#b29854','#edd58373',-.265,6,3);
  field([[-210,52],[168,-33],[193,119],[-179,206]],'#d6b267','#a3753b55',-.23,7,3);
  field([[-178,204],[196,116],[227,336],[-277,336]],'#a69d5a','#cbc27c70',1.47,7);
  field([[-151,260],[124,253],[143,330],[-156,330]],'#be854a','#80563870',.09,4);
  // Eastern pasture. Avoid a continuous hedge that might read as cover.
  field([[73,-337],[501,-337],[501,-192],[120,-94]],'#ac9656','#7f783865',-.265,9,3);
  field([[87,-287],[255,-328],[268,-241],[103,-199]],'#99724b','#71492e57',-.26,3);
  field([[109,-115],[501,-208],[501,340],[201,340]],'#a7a358','#8a914d65',1.23,7);
  field([[405,51],[503,19],[503,340],[230,340],[263,255]],'#bf9255','#f9da8057',.52,7,3);
  field([[405,-181],[499,-213],[499,-18],[421,-6]],'#8a7945','#73492459',-.16,6,2);
  // Banded grazing turf sits inside the white breakable rail.
  const round=o=>Array.from({length:97},(_,i)=>m.railPoint(i*Math.PI/48,o));
  shape(round(9),'#6d713e');stroke(c,round(7),'#bfa561',3.4);
  c.save();shape(round(-14),'#809154');c.clip();
  c.translate(282,8);c.rotate(-.31);
  for(let j=-8;j<=8;j+=2)rect(c,-88,j*18,176,18,'#516b3b50');
  c.restore();
  stroke(c,round(-10),'#624225',22);stroke(c,round(-10),'#d09a5c',19);
  for(let j=0;j<7;j++)stroke(c,round(-18+2.5*j),j%2?'#a6713d99':'#ffd99688',1,[2+rand()*11,.8]);
  stroke(c,round(-21),'#ebd795',1.45);
  // Grandstand apron, horse barn yard, granite grain apron and press.
  for(const [x,z,w,h,col] of [
    [261,-106,71,46,'#b69b71'],[205,-44,45,25,'#a28952'],
    [-94,-250,128,59,'#a59474'],[-78,-219,163,59,'#c1b695'],[-313,-108,52,30,'#b49367']
  ]){
    rect(c,x-3,z-3,w+6,h+6,'#54482752');rect(c,x,z,w,h,col);
    for(let k=x+8;k<x+w;k+=11)rect(c,k,z,.8,h,'#6456324a');
  }
  for(let j=0;j<7;j++){
    const bank=[];
    for(let x=-480;x<-228;x+=7)bank.push([x,-188+j*22-x*.154+12*Math.cos(x/38+j*.32)]);
    stroke(c,bank,'#42361a9f',8);stroke(c,bank,'#b29961',5,[6,1]);
    stroke(c,bank.map(([x,z])=>[x,z-2]),'#e1c283',2);
    for(let i=1;i<bank.length;i++){
      const [x,z]=bank[i];
      if(x>-333&&z<-50&&z>-114)continue;
      for(const d of [7,13]){
        dot(c,x+1,z+d+1.3,3.1,'#353a20ab');dot(c,x,z+d,2.7,'#657438');
        dot(c,x-.5,z+d-.7,1.64,'#b5a24c');
      }
    }
  }
  const ditch=[];
  for(let z=-324;z<=324;z+=6)ditch.push([-215+.17*z+Math.sin(z/10)*1.6,z]);
  stroke(c,ditch,'#564b2c77',23);
  stroke(c,ditch,'#736d40',14);stroke(c,ditch,'#413923',6);
  stroke(c,ditch,'#b4a176',2.4,[3,2]);
  stroke(c,ditch.map(([x,z])=>[x-7,z]),'#cab46a',2);
  // Two parallel wheel marks turn at the ends of the wheat.
  for(const [x,z,a] of [[123,52,-.19],[-137,142,2.91],[153,-257,2.82]]){
    c.save();c.translate(x,z);c.rotate(a);
    for(const d of [0,4]){
      c.beginPath();c.moveTo(-43,-d);c.lineTo(0,-d);
      c.bezierCurveTo(26+d*1.3,-d,26+d*1.3,36+d,0,36+d);
      c.lineTo(-80,36+d);c.lineWidth=1.45;c.strokeStyle='#5f3e2061';c.stroke();
    }
    c.restore();
  }
  // A machinery track under the trees hints at the way home before
  // the district order. Its two white markers only appear on the call.
  for(const d of [-3,3])stroke(c,[[-5+d,241],[-13+d,279],[-2+d,321]],'#5f491f78',1.8);
  // Follow the ridgelines from the height function used by the sim.
  for(let x=-480;x<480;x+=3)for(let z=-320;z<320;z+=3){
    const diff=m.land.elevation(x,z+5)-m.land.elevation(x,z-5);
    if(Math.abs(diff)<.04)continue;
    c.globalAlpha=Math.min(.31,.18*Math.abs(diff));
    rect(c,x,z,3,3,diff>0?'#fff2b5':'#312916');
  }
  c.globalAlpha=1;
}
function countryArt(c,m){
  // Four galvanized storage bins beside the elevator. A high conveyor
  // crosses the apron, clear of the highway. Light from the upper left.
  for(const [x,z] of [[42,-209],[65,-209],[42,-186],[65,-186]]){
    for(let j=3;j<=18;j+=3)dot(c,x+j*.7,z+j,10,'#352b1e41');
    dot(c,x,z,10.6,'#4f463a');
    for(let j=0;j<24;j++){
      const a=j*Math.PI/12;
      c.beginPath();c.moveTo(x,z);c.arc(x,z,9.6,a,a+.302);c.closePath();
      const v=Math.round(170-54*Math.sin(a+.7)+(j%2)*12);
      c.fillStyle='rgb('+v+','+(v+2)+','+(v-8)+')';c.fill();
    }
    dot(c,x,z,2.7,'#615f53');dot(c,x-.5,z-.6,1.6,'#e1dec2');
  }
  for(const [x,z,x2,z2] of [[19,-201,54,-201],[54,-212,54,-182]]){
    stroke(c,[[x+6,z+11],[x2+6,z2+11]],'#41312277',3);
    stroke(c,[[x,z],[x2,z2]],'#3c322a',4);
    stroke(c,[[x,z],[x2,z2]],'#e0c68d',2.7,[2,.6]);
  }
  for(let j=0;j<9;j++)rect(c,-85+j*5,-220,3,6,'#49352595');
  for(let j=0;j<5;j++)rect(c,-80+j*4,-163,2.3,6,'#e4d5a8');
  for(const x of [-48,-40,-32])for(const z of [-236,-227]){
    rect(c,x+2,z,6,6,'#574625');rect(c,x,z-2,6,6,'#c7a765');
    rect(c,x+1,z-1,4,1,'#fff2bc');
  }
  // White saddling boxes, the starting line and two pennants on the
  // grandstand side of the oval. Rail segments are drawn live elsewhere.
  for(let j=0;j<8;j++){
    rect(c,285+j*4,-77,3,8,'#745035');
    rect(c,285+j*4,-78,1,8,'#fff5d6');
  }
  for(const x of [276,325]){
    stroke(c,[[x,-84],[x+6,-73]],'#4036259f',2.5);
    stroke(c,[[x,-84],[x,-101]],'#504638',2);
    rect(c,x,-102,10,6,'#a43726');rect(c,x,-101,6,1,'#ffac71');
  }
  const ends=[m.railPoint(.18,-20),m.railPoint(.18,-1)];
  stroke(c,ends,'#f1e7ca',4.5);
  stroke(c,ends,'#564332',2.5,[2,2]);
  for(const x of [-313,-304,-295,-286]){
    dot(c,x,-80,3.5,'#594529');dot(c,x-1,-81,2.6,'#bf7a3c','#edb679',.5);
  }
  // On the inside ditch a bicycle lies on its side under the rail.
  c.save();c.translate(315,-55);c.rotate(-.61);
  for(const x of [-5,5])dot(c,x,0,2.9,'#b2a065','#392f24',.95);
  stroke(c,[[-5,0],[0,-3],[3,0],[-5,0],[-1,-3],[5,0],[3,-4]],'#773420',1.25);
  rect(c,-1,-4,2.3,1.6,'#ffe3a0');c.restore();
  const sun=c.createRadialGradient(-36,-135,120,15,-43,560);
  sun.addColorStop(0,'#ffe1ad0e');sun.addColorStop(.62,'#3a452108');sun.addColorStop(1,'#20251366');
  rect(c,-480,-320,960,640,sun);
}
function harvestRoads(c,m,rand){
  // Process in layers so sharp joins share one shoulder. Draw the
  // footpath first. Its ruts stop at the paved crossroad.
  const roads=[...m.land.roads].sort((a,b)=>rank(a)-rank(b));
  function rank(r){return ['trail','mud_road','cobblestone','asphalt'].indexOf(r.kind)}
  const layer=(road,edge)=>{
    const {x1,z1,x2,z2,halfWidth:r,kind}=road;
    const len=Math.hypot(x2-x1,z2-z1),paved=kind==='asphalt',trail=kind==='trail',mud=kind==='mud_road';
    c.save();c.translate(x1,z1);c.rotate(Math.atan2(z2-z1,x2-x1));
    const line=(d,col,w,dash=[])=>stroke(c,[[0,d],[len,d]],col,w,dash);
    if(edge){
      line(0,'#33271642',2*r+6);line(0,'#5e462c9a',2*r+2.5);
    }else{
      line(0,paved?'#696759':trail?'#b0975d':mud?'#996a43':'#bb9c6d',2*r);
      if(paved){
        line(-r+1.5,'#c1b49a',1.1);line(r-1.5,'#c1b49a',1.1);
        line(0,'#e5cfa3',1.1,[7,6]);
      }else if(!trail&&!mud){
        for(let j=1;j<len;j+=3.2){
          rect(c,j,-r,1,2*r,'#42362030');
          rect(c,j+.8,rand()*11-r,1,5,'#f9df9760');
        }
      }
      for(const side of [-1,1]){
        const drift=Array.from({length:1+Math.ceil(len/10)},(_,i)=>[
          Math.min(i*10,len),side*(trail?2.4:4.5)+Math.sin(i*.55)*.8
        ]);
        stroke(c,drift,paved?'#43453677':mud?'#68412d9e':'#efce91af',trail?1.8:2.4);
        if(!trail){
          for(let x=18;x<len-12;x+=36){
            rect(c,x+2,side*(r+2.6)+2,2.2,2,'#513f2c91');
            rect(c,x,side*(r+2.6),2,2,'#e4d0a9');
          }
        }
      }
      for(let j=0;j<len*.34;j++)rect(c,rand()*len,(rand()*2-1)*(r-2),1+rand()*3,1,'#342e2333');
    }
    c.restore();
  };
  for(const edge of [true,false])for(const road of roads)layer(road,edge);
}
function farmRoof(c,b){
  const a=b.width/2,d=b.depth/2;
  const high=b.name==='Grain elevator',stand=b.name==='Grandstand';
  const back=high?'#485358':stand?'#8f3723':'#844129';
  const front=high?'#d1d6c3':stand?'#f6e8c3':'#d67c4b';
  c.save();c.translate(b.x,b.z);c.rotate(b.rotY||0);
  if(b.hp<=0){
    rect(c,-a,-d,2*a,2*d,'#574531');
    for(let i=0;i<14;i++)rect(c,(i*13%Math.max(1,b.width-4))-a,(i*11%Math.max(1,b.depth-4))-d,3,2,i%2?'#897057':'#302e26');
  }else{
    const depth=b.height*(b.hp<b.maxHp*.5 ? .64 : 1);
    c.beginPath();c.moveTo(-a,d);c.lineTo(-a+depth*.67,d+depth);
    c.lineTo(a+depth*.67,d+depth);c.lineTo(a+depth*.67,-d+depth);
    c.lineTo(a,-d);c.closePath();c.fillStyle='#36291988';c.fill();
    rect(c,-a,-d,2*a,2*d,'#453426');
    rect(c,-a+1,-d+1,2*a-2,d-1,front);rect(c,-a+1,0,2*a-2,d-1,back);
    for(let j=-a+2;j<a-1;j+=3.6){
      rect(c,j,-d+1,1,2*d-2,'#372c233d');
      if(stand)rect(c,j,-d+1,1.8,2*d-2,'#d6512e');
    }
    rect(c,-a,0,2*a,1.3,'#452e24');rect(c,-a,-1,2*a,1.2,'#ffe5a9');
    if(high){
      rect(c,-7,-12,14,23,'#534331');rect(c,-6,-11,12,17,'#8b3d24');
      rect(c,-6,-11,6,17,'#dc7444');rect(c,-5,-10,9,3,'#f4d68f');
    }
    if(b.hp<b.maxHp*.5){
      dot(c,a*.3,-1,d*.6,'#44352b');dot(c,a*.17,1,d*.5,'#27251f');
    }
  }
  c.restore();
}
function trackDamage(c){
  const {s,breaks,columns}=game;
  for(const [i,[x,z]] of engine.rail.entries()){
    const hit=breaks.get(i);
    if(!hit){
      stroke(c,[[x,z],engine.rail[(i+1)%engine.rail.length]],'#f6f1d8',2.4);
      dot(c,x,z,1.45,'#64432b');
    }else{
      const {u,tick}=hit;
      const t=lowMotion.matches?1:Math.min(1,(s.tick-tick)/96);
      const a=i*2.75;
      const dx=x+5*t*Math.cos(a),dz=z+5*t*Math.sin(a);
      stroke(c,[[dx,dz],[dx+6*Math.sin(a),dz+6*Math.cos(a)]],'#ede4be',2);
      if(u.alive&&i%4===0&&s.tick-tick<360&&!lowMotion.matches){
        c.save();c.translate(u.x,u.z);c.rotate(-u.hullYaw);
        stroke(c,[[0,-3],[-4,-12],[2,-21]],'#fff3c9',2.4);
        stroke(c,[[-7,-12],[0,-13]],'#9c754e',2);c.restore();
      }
    }
  }
  if(deploying)deploymentStrip(c,(x,z)=>[x,z]);
  for(const group of columns){
    if(s.tick-group.tick>1470||group.arrival)continue;
    const lead=group.units.find(u=>u.alive&&u.speed>.6);
    if(!lead)continue;
    const [x,z]=group.origin[group.units.indexOf(lead)];
    const m=Math.max(1,Math.hypot(x-lead.x,z-lead.z));
    for(let i=0;i<12;i++){
      const t=(lowMotion.matches?i*3:((s.tick-group.tick)/2+i*13)%46);
      dot(c,lead.x+(x-lead.x)/m*t+Math.sin(i*3)*6,lead.z+(z-lead.z)/m*t+Math.cos(i)*6,3+t*.24,'#fcd68c84');
    }
  }
}
// Match harvest.deploy's bounds in metres, including clicks between the pads.
function deploymentStrip(c,project){
  // Follow the rolling southern slope as the 3D camera tilts at close zoom.
  const edge=[];
  for(let x=-441;x<441;x+=21)edge.push(project(x,149));
  for(let z=149;z<298;z+=15)edge.push(project(441,z));
  for(let x=441;x>-441;x-=21)edge.push(project(x,298));
  for(let z=298;z>149;z-=15)edge.push(project(-441,z));
  c.beginPath();
  for(const [x,y] of edge)c.lineTo(x,y);
  c.closePath();
  c.fillStyle='#b9e1a74d';c.fill();
  edge.push(edge[0]);
  stroke(c,edge,'#141815be',4,[9,4]);
  stroke(c,edge,'#b9e1a7',2,[9,4]);
}
function countryLabels(){
  if(deploying){
    if(tacticalEdition)deploymentStrip(ctx,point);
    for(const [i,[x,z]] of engine.pads.entries()){
      const [a,b]=point(x,z);
      dot(ctx,a,b,11,'#141815','#b9e1a7',1.5);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px system-ui';
      ctx.fillStyle='#fff4d8';ctx.fillText(i+1,a,b);
    }
  }
}
function raceSlip(body){
  const c=document.createElement('canvas');c.width=768;c.height=360;
  c.className='raceSlip';
  c.setAttribute('role','img');c.setAttribute('aria-label','Back of the race card. The north court has a horse. A black cross blocks the keep. A path through the gardens leads behind the battery.');
  const p=c.getContext('2d');p.scale(2,2);
  rect(p,0,0,384,180,'#dfcea7');
  for(let x=1;x<384;x+=17)rect(p,x,0,1,180,'#a7814e44');
  for(let y=1;y<180;y+=17)rect(p,0,y,384,1,'#a7814e44');
  rect(p,0,0,384,24,'#924531');
  p.fillStyle='#fff1d3';p.font='bold 11px monospace';
  p.fillText('DISTRICT RACES      /      OWNERS’ CUP     06',14,16);
  for(let y=29;y<178;y+=7)dot(p,142,y,1.2,'#796849');
  p.save();p.translate(62,92);p.rotate(-.16);
  p.font='bold 22px serif';p.fillStyle='#763627';p.fillText('VESK',-33,6);
  stroke(p,[[-41,10],[39,13]],'#763627',2);p.restore();
  p.fillStyle='#64432f';p.font='italic 13px serif';p.fillText('Found at the stand',16,151);
  const ink='#39332b';
  stroke(p,[[172,39],[351,37],[354,167],[173,161],[169,40],[176,45]],ink,2.6);
  stroke(p,[[232,77],[287,75],[290,122],[233,124],[231,76]],ink,3);
  stroke(p,[[230,76],[289,123]],ink,7);stroke(p,[[289,75],[232,124]],ink,6);
  stroke(p,[[177,67],[183,57],[190,54],[197,45],[202,54],[201,67],[184,68],[182,62],[175,66]],ink,2);
  for(let x=306;x<349;x+=10)stroke(p,[[x,56],[x+5,44],[x+10,56]],ink,2);
  stroke(p,[[192,72],[196,139],[320,144],[323,64]],'#a34532',2.3,[5,4]);
  stroke(p,[[315,75],[323,64],[329,75]],'#a34532',2);
  body.append(c);
}
