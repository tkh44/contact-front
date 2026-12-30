// Veyra was built on the square foundations of a much older fort.
// Draw the survey once. The same plan underlies the film and live battle.
// All random wear is local to the print and has no effect on combat.
function mason(c,rand){
  const box=(x,y,w,h,s)=>rect(c,x,y,w,h,s);
  function fill(points,s){
    c.beginPath();for(const q of points)c.lineTo(...q);c.closePath();
    c.fillStyle=s;c.fill();
  }
  function pool(x,y,w,h,s){
    c.save();c.translate(x,y);c.scale(1,h/w);
    const wash=c.createRadialGradient(0,0,1,0,0,w);
    wash.addColorStop(0,s);wash.addColorStop(1,s.slice(0,7)+'00');
    box(-w,-w,2*w,2*w,wash);c.restore();
  }
  function arc(x,y,r,a,b,s,w,dash=[]){
    c.beginPath();c.arc(x,y,r,a,b);c.lineWidth=w;c.strokeStyle=s;c.setLineDash(dash);c.stroke();c.setLineDash([]);
  }
  function inside(x,y,angle,f){
    c.save();c.translate(x,y);c.rotate(angle);f();c.restore();
  }
  function split(x,y,length,angle,heavy=1.5){
    const pts=[[x,y]];
    for(let i=0;i<length;i+=7){
      const a=angle+rand()*1.85-.925;
      x+=7*Math.cos(a);y+=7*Math.sin(a);pts.push([x,y]);
      if(rand()<.18)stroke(c,[[x,y],[x+Math.sin(a)*13,y-Math.cos(a)*13]],'#422b227d',.9);
    }
    stroke(c,pts.map(([x,y])=>[x+1,y+1]),'#ffffd966',heavy+.7);
    stroke(c,pts,'#39252099',heavy);
  }
  return {box,fill,pool,arc,inside,split};
}
function courtGround({c,tree,rand}){
  const {box,fill,pool,arc,inside,split}=mason(c,rand),tau=Math.PI*2;
  // Dry moat. The cut is continuous behind the holes in the curtain.
  box(-720,-720,1440,1440,'#342f30');
  for(let i=0;i<4;i++)inside(0,0,i*tau/4,()=>{
    for(let j=-720;j<720;j+=4){
      const n=j+rand()*8;
      stroke(c,[[n,-720],[n-20,-685]],rand()<.5?'#edd9b225':'#100f163f',3);
    }
    box(-689,-691,1378,23,'#19191c');
    box(-694,-694,1388,4,'#746553');
    box(-675,-677,1350,5,'#544940');
  });
  box(-668,-668,1336,1336,'#675549');
  box(-630,-630,1260,1260,'#97856b');
  // Broad washes: wet lime, trodden clay, lawn and the smoke of the arsenal.
  for(const [x,y,w,h,col] of [[-318,289,560,807,'#be7648'],[372,337,654,720,'#628450'],
    [-522,-140,320,612,'#757e54'],[-83,512,350,396,'#ab9b55'],[399,-268,620,398,'#4e5760']]){
    c.save();c.beginPath();c.rect(-628,-628,1256,1256);c.clip();pool(x,y,w,h,col);c.restore();
  }
  for(let i=0;i<1100;i++){
    const x=rand()*1192-596,y=rand()*1192-596,r=rand()*61+8;
    pool(x,y,r,r*.68,i%2?'#29292123':'#fbe59125');
  }
  // The two galleries have been resurfaced in different centuries.
  for(let row=0;row<33;row++){
    const y=-621+row*13;
    for(let x=-621+(row%2)*7;x<610;x+=19){
      if(y> -256+rand()*66||x>0&&y> -328+rand()*44)continue;
      const light=x<0?['#bea98b','#ae9b80','#c4b191','#bbab91']:['#857c6e','#89857c','#968d7b','#958778'];
      box(x,y,18,12,light[Math.floor(rand()*4)]);
      if(rand()<.22)box(x,y,17,1,'#f7ddad8c');
    }
  }
  for(let n=0;n<65;n++)split(rand()*1110-550,-580+rand()*258,12+rand()*48,rand()*tau,1);
  // A. Compass rose in the court. The empty plinth is stamped over it.
  inside(-412,-409,0,()=>{
    for(const [r,w,col] of [[135,8,'#665649'],[133,3,'#eddbaf'],[121,11,'#934e37'],[111,3,'#645344'],[78,3,'#efdbb4']])
      arc(0,0,r,0,tau,col,w);
    for(let i=0;i<16;i++)inside(0,0,i*tau/16,()=>{
      const a=i%2?78:109;
      fill([[-12,-30],[0,-a],[0,-26]],'#80624b');
      fill([[12,-30],[0,-a],[0,-26]],'#e6cd98');
      fill([[-6,-121],[0,-127],[6,-121],[0,-115]],'#ebd698');
    });
    for(let k=0;k<7;k++)split(-95+rand()*176,-80+rand()*148,38,rand()*tau,2);
  });
  for(const y of [-562,-260]){
    for(let x=-287;x<=181;x+=35){
      pool(x+6,y+8,18,16,'#191823d9');
      fill([[x-8,y],[x+8,y],[x+26,y+21],[x+9,y+23]],'#35283187');
      dot(c,x,y,10,'#7e6d54','#55473b',1);dot(c,x-2,y-2,8,'#ead39e');
      dot(c,x-2,y-2,5,'#ae9c74');
    }
  }
  // B. Broken paddocks, worn training oval and the black gate.
  for(const x of [-590,-288])for(const y of [224,340,479]){
    for(let n=0;n<5;n++)box(x+4+rand()*28,y+rand()*74,18,12,'#dca15765');
    const rail=[[x,y+94],[x,y],[x+54,y],[x+54,y+94]];
    stroke(c,rail.map(([a,b])=>[a+6,b+9]),'#36252473',5);
    stroke(c,rail,'#534132',4);stroke(c,rail,'#ce9d66',1.9);
    for(let k=0;k<=90;k+=15)for(const dx of [0,54])box(x+dx-2,y+k,5,5,'#edce93');
  }
  inside(-145,449,-.13,()=>{
    c.scale(1,.68);
    for(const [r,w,col] of [[121,4,'#685039'],[115,15,'#c29962'],[104,3,'#70553e'],[96,1,'#e2bc81']])
      arc(0,0,r,0,tau,col,w);
    for(let i=0;i<36;i++)inside(0,0,i*tau/36,()=>{
      box(-2,99,4,7,'#5f432e');box(-1,99,3,3,'#fae2b5');
    });
  });
  for(let y=-347;y<=370;y+=29)tree(-596,y,8+rand()*8);
  for(let i=0;i<60;i++)tree(-602+rand()*110,557+rand()*50,5+rand()*8);
  // C. Surviving parterres with clipped box hedges and old pink roses.
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const x=86+i*99,y=126+j*122;
    box(x,y,90,111,'#415d40');
    box(x+8,y+8,74,95,'#708749');
    box(x+14,y+14,62,83,'#4d713e');
    for(let k=0;k<89;k+=11){tree(x+k,y,6);tree(x+k,y+110,6)}
    stroke(c,[[x+4,y+8],[x+84,y+103]],'#d9bd8d',5);
    stroke(c,[[x+84,y+8],[x+4,y+103]],'#d9bd8d',5);
    dot(c,x+44,y+54,17,'#3d5a3c','#dbcda4',4);
    for(let k=0;k<20;k++){
      const t=rand()*tau;dot(c,x+44+10*Math.cos(t),y+54+10*Math.sin(t),1+rand()*2,k%4?'#c99266':'#f7deb4');
    }
  }
  for(let y=-176;y<470;y+=27)for(const x of [363,449])tree(x+rand()*3,y,8+rand()*4);
  // D. The armorer's parade yard has been clawed up by gun tractors.
  for(let i=0;i<10;i++)for(let j=0;j<3;j++){
    const x=98+i*27,y=-574+j*19;
    box(x,y,17,9,'#383438');box(x-2,y-3,17,9,'#897054');box(x-1,y,17,2,'#cfa771');
  }
  for(let j=0;j<5;j++)for(const side of [-7,7]){
    const x=225+51*j+side;
    stroke(c,[[x,-590],[x+2,-478],[x+37,-372],[x+25,-228]],'#2f28277a',4,[2,1]);
  }
  for(let i=0;i<10;i++)pool(78+rand()*481,-318+rand()*86,120,61,'#25212667');
}
function curtain({c,scatter,rand}){
  const {box,fill,pool,arc,inside,split}=mason(c,rand),tau=Math.PI*2;
  const ink='#29282a',stone='#a18a68',sun='#e1c799',umber='#534839';
  function scar(x,y,r){
    inside(x,y,rand()*tau,()=>{
      const ring=[];
      for(let i=0;i<24;i++){
        const a=i*tau/24,n=.78+rand()*.31;
        ring.push([n*Math.cos(a)*r,n*Math.sin(a)*r]);
      }
      pool(0,0,r*2.3,r*2.7,'#281d1dea');
      for(let i=0;i<38;i++)inside(0,0,rand()*tau,()=>{
        fill([[r*.55,3],[r*(1.17+rand()*1.07),0],[r*.57,-4]],rand()<.75?'#2b1c2077':'#eed6a059');
      });
      fill(ring,umber);
      fill(ring.map(([x,y])=>[x*.95,y*.91]),'#bc9969');
      fill(ring.map(([x,y])=>[x*.82,y*.74]),'#4a3830');
      fill(ring.map(([x,y])=>[x*.48,y*.44]),'#302627');
      scatter(0,0,r*1.7,Math.floor(r*2.1));
    });
  }
  function stoneWalk(x,y,a,b,w){
    const dx=a-x,dy=b-y,n=Math.hypot(dx,dy);
    inside(x,y,Math.atan2(dy,dx),()=>{
      box(0,-w/2-2,n,w+5,ink);box(0,-w/2,n,w,stone);
      box(0,-w/2+2,n,2,sun);box(0,w/2-6,n,5,umber);
      box(0,-w*.29,n,w*.58,'#6e5e4a');
      for(let i=0;i<n-6;i+=11){
        box(i,-w*.26,9,w*.52,rand()<.5?'#82725a':'#9b8465');
        for(const j of [-1,1])if(rand()>.09){
          box(i+1,j*w*.43-1,7,6,umber);box(i,j*w*.43-4,7,6,sun);
        }
      }
    });
  }
  function drum(x,y,r,intact=true){
    pool(x+10,y+13,r*1.65,r*1.75,'#180e15ee');
    dot(c,x+6,y+8,r+2,ink);
    dot(c,x,y,r,stone,ink,2.5);dot(c,x,y,r*.77,umber,sun,1.8);
    dot(c,x,y,r*.66,'#302b2a');
    if(intact){
      for(let i=0;i<16;i++){
        const p=i*tau/16;
        const edge=t=>[x+Math.cos(t)*r*.71,y+Math.sin(t)*r*.71];
        const color=['#66554d','#423b3a','#373437','#394342','#40524d','#786251','#9c8763','#8c704e'][Math.floor(i/2)];
        fill([[x-5,y-6],edge(p),edge(p+tau/16+.012)],color);
      }
      dot(c,x-5,y-6,r*.13,sun,ink,1);
    }else{
      for(let i=0;i<11;i++)arc(x,y,r*(.6-i*.021),i*.43,i*.43+.38,'#7d6e57',3);
      scatter(x-4,y-4,r*.55,17);
    }
    for(let i=0;i<18;i++)if(rand()>.09){
      const a=i*tau/18;
      arc(x+1,y+3,r*.91,a,a+.2,umber,r*.22);
      arc(x,y,r*.91,a,a+.2,sun,r*.18);
    }
  }
  // Worn tracks and windblown fragments. Leave the center of each drive
  // visible between the wheel marks, including where the avenues join.
  for(const [x,y,rot] of [[-420,-4,.018],[405,-2,0],[2,-411,Math.PI/2],[-3,419,Math.PI/2]]){
    inside(x,y,rot,()=>{
      for(let i=0;i<95;i++){
        const side=rand()>.5?-1:1,z=rand()*744-372;
        if(i%4===0)split(side*19,z,13+17*rand(),side>0?3.1:0,1.15);
        if(i%6===0)scatter(side*21,z,11,10);
        box(side*(13+rand()*5),z,rand()*3,4+rand()*13,'#59423353');
      }
    });
  }
  for(let i=0;i<2100;i++){
    const x=rand()*1200-600,y=rand()*765-188;
    if(Math.max(Math.abs(x),Math.abs(y))<205)continue;
    box(x,y,rand()*6,1.3,i%2?'#fff4c14f':'#4533214b');
    if(i%5===0)stroke(c,[[x,y],[x+rand()*8,y-4]],'#47442757',1.7);
  }
  // The ground pigments and the road ink sit below the ruins. Their
  // shadows fall the same way even where the wall turns a corner.
  for(const a of [-1,1]){
    stroke(c,[[a*640+12,-578+17],[a*640+12,578+17]],'#201a2196',47);
    stroke(c,[[-578+12,a*640+17],[578+12,a*640+17]],'#201a2196',47);
  }
  for(let i=0;i<4;i++)inside(0,0,i*tau/4,()=>{
    const x=[-372,163,-116,344][i];
    stoneWalk(-562,-644,x-42,-644,39);stoneWalk(x+42,-644,562,-644,39);
    stoneWalk(-640,-552,-551,-641,42);
    for(const b of [-235,0,235])if(Math.abs(b-x)>70)drum(b,-643,30,rand()>.49);
    drum(-597,-597,50,i%2===0);drum(-560,-638,24,false);
    pool(x,-642,135,83,'#1e1c20fc');
    // The rubble closes the mouth of the breach right across the ditch.
    for(let j=0;j<17;j++)inside(x+rand()*85-43,-677+rand()*65,rand()*3,()=>{
      box(-9,0,34,14,ink);box(-11,-5,34,14,stone);box(-11,-5,34,4,sun);
    });
    scatter(x,-646,67,510);scar(x-8,-655,32);
    stroke(c,[[x-58,-679],[x+57,-679]],ink,12);
    stroke(c,[[x-58,-682],[x+57,-682]],'#ae916d',3,[4,3]);
    for(let j=0;j<7;j++){
      const xx=rand()*1080-540;
      scatter(xx,-614,23,30);
      if(j<2)scar(xx,-591,13+rand()*14);
    }
  });
  // A roofless basilica dropped through five floors. The apse and a few
  // ribs of the crossing are visible through the fallen roof.
  pool(16,26,355,366,'#312322af');
  box(-191,-184,412,414,'#251e2377');
  box(-201,-201,402,402,ink);
  for(let j=0;j<23;j++)for(let i=0;i<24;i++)
    box(-169+i*14,-170+j*15,13,14,rand()<.5?'#49403b':'#584d43');
  for(let i=0;i<4;i++)inside(0,0,i*tau/4,()=>{
    const gap=[-42,85,19,-91][i];
    stoneWalk(-180,-181,gap-41,-181,33);stoneWalk(gap+41,-181,180,-181,33);
    for(let k=-130;k<164;k+=52)if(Math.abs(k-gap)>51)stoneWalk(k,-165,k,-145,18);
    scatter(gap,-169,58,240);
  });
  for(const i of [-1,1])for(const j of [-1,1])drum(i*169,j*169,34,i!==j);
  arc(0,-57,85,Math.PI,tau,ink,27);
  arc(0,-62,85,Math.PI,tau,stone,19);
  arc(0,-62,85,Math.PI,tau,sun,19,[3,14]);
  for(let i=0;i<9;i++){
    const a=Math.PI+i*tau/16;
    stoneWalk(82*Math.cos(a),-62+82*Math.sin(a),119*Math.cos(a),-62+119*Math.sin(a),12);
  }
  for(const k of [-1,1]){
    stoneWalk(k*83,-65,k*83,126,18);
    for(let z=-68;z<133;z+=46){
      const x=k*38;
      fill([[x-9,z],[x+9,z],[x+38,z+30],[x+19,z+32]],'#201c1ed7');
      dot(c,x,z,11,stone,ink,3);dot(c,x-2,z-3,8,sun);
    }
  }
  for(let k=0;k<6;k++)box(-86,118+k*7,171,5,k%2?stone:umber);
  scatter(3,0,161,1024);
  for(const [x,y,r] of [[-119,81,58],[128,-97,46],[-51,-95,31],[41,64,43],
    [-291,-290,18],[53,-452,29],[550,-499,17],[179,-239,24],[200,147,28],
    [287,345,17],[-548,248,21],[-347,-5,23],[-222,523,15],[-471,-297,12]]){
    scar(x,y,r);
    for(let i=0;i<3;i++)split(x,y,1.6*r,rand()*tau);
  }
  for(const i of [-1,1]){
    stroke(c,[[0,i*617],[0,i*210]],'#2a2b1f94',3,[13,8]);
    stroke(c,[[i*617,0],[i*210,0]],'#2a2b1f94',3,[13,8]);
  }
  // Water troughs, fountain and the four trophy guns beside the magazine.
  for(const y of [342,376,411,450]){
    box(-513,y,33,11,umber);box(-511,y+2,29,7,'#7a9791');box(-509,y+3,19,1,'#e9dec5');
  }
  dot(c,478,258,34,umber);dot(c,473,252,31,'#638b82','#dfcfa8',7);
  dot(c,473,252,22,'#588278','#8eb5a7',2);dot(c,473,252,10,sun,umber,3);
  for(let x=315;x<475;x+=33){
    box(x,-563,18,27,'#3c3834');box(x-2,-567,18,27,'#82715b');
    stroke(c,[[x+4,-564],[x-26,-564]],'#393931',6);
  }
}

// Ruts and dressed stone use the same endpoints as the path finder.
// Keep a single tint for the four main drives. No extra roads in the print.
function carriage(c,road){
  const {x1,z1,x2,z2,halfWidth:r,kind}=road;
  const path=[[x1,z1],[x2,z2]],lane=kind==='trail';
  stroke(c,path,'#453528bd',r*2+4);
  stroke(c,path,lane?'#ad9067':'#d4be92',r*2);
  stroke(c,path,lane?'#957c59':'#b9a786',r*1.65);
  c.save();c.translate(x1,z1);c.rotate(Math.atan2(z2-z1,x2-x1));c.lineCap='butt';
  const n=Math.hypot(z2-z1,x2-x1);
  for(let i=0;i<n;i+=10){
    const m=(i*4927+Math.abs(x1+z1))%1531;
    if(!lane){
      rect(c,i,-.78*r,9,r*1.5,m%4===1?'#35221119':'#f2edc424');
      rect(c,i+2,r*.82,8,1.6,'#fff1c759');
      rect(c,i,-r*.92,9,2.8,'#6f583b4f');
    }
    rect(c,i-2,m%24/12*r-r,3,1,'#5a453359');
  }
  for(const j of [-1,1]){
    const k=r*j*.47;
    stroke(c,[[1,k],[n-1,k]],lane?'#dbbd886b':'#70583e7a',lane?2:3);
    if(!lane)stroke(c,[[1,k+2],[n-1,k+2]],'#eed7a4',2,[13,2]);
  }
  c.restore();
}
// Draw only the actual building rectangles. Broken platforms report the
// current damage state, including a battery or chapel hit during a run.
function estateRoof(c,b){
  const {name,width:w,depth:d,height:h,hp,maxHp}=b;
  c.save();c.translate(b.x,b.z);
  const vertical=d>w;
  if(vertical)c.rotate(Math.PI/2);
  const a=Math.max(w,d)/2,t=Math.min(w,d)/2;
  const light=hp>maxHp*.5;
  const green=name==='Orangery'||name==='Bell tower'||name==='Palace chapel';
  const metal=name==='Magazine'||name==='Switchboard'||name==='Gun workshop';
  const tile=metal?['#8c9090','#475059']:green?['#70a08a','#385956']:['#c57244','#7a3c2c'];
  const dark='#30262a';
  if(hp>0){
    const offset=h*.77;
    const x=vertical?offset:offset*.69,y=vertical?-offset*.69:offset;
    for(let i=0;i<=2;i++)rect(c,-a+x*i/2,-t+y*i/2,2*a,2*t,'#30201d51');
  }
  rect(c,-a,-t,2*a,2*t,dark);
  if(hp>0){
    rect(c,-a+2,-t+2,2*a-4,t-2,light?tile[0]:'#846447');
    rect(c,-a+2,0,2*a-4,t-2,light?tile[1]:'#543c30');
    for(let i=-a+3;i<a-2;i+=6){
      rect(c,i,-t+2,1,2*t-4,'#241b2566');
      rect(c,i+1,-t+2,.9,t-2,'#fff4c595');
      if(name.endsWith('arcade'))rect(c,i,t-1,3,3,'#e1cf9e');
    }
    rect(c,-a+2,-1,2*a-4,2,'#e9ca94');
    if(green&&name!=='Orangery')dot(c,-4,0,t*.7,'#447465','#decb94',2);
    if(a>18)rect(c,a-12,-8,5,7,'#4d392c');
  }
  if(!light){
    const n=hp>0?9:22;
    for(let j=0;j<n;j++){
      const x=(a-5)*(j*13%19-9)/9,y=(t-4)*(j*71%13-6)/6;
      rect(c,x-3,y-2,6,5,j%3===0?'#d5b27e':'#73624c');
    }
  }
  c.restore();
}
