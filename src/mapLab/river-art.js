// Directly trace the river function. A hand-drawn approximation here can
// put the apparent ramp thirty metres off the navigable deck.
function riverPlain(c,rand,tree,engine){
  c.save();c.rotate(.09);
  for(let i=-580;i<560;i+=86)for(let j=-408;j<408;j+=73){
    rect(c,i,j,84,71,['#b5a465','#b5b079','#98a35e','#879052','#b7a25d'][Math.floor(rand()*5)]);
    for(let x=1;x<84;x+=3)rect(c,x+i,j,1,71,'#53483420');
    for(let x=0;x<12;x++)tree(i+rand()*84,j+rand()*3,rand()*3+1);
  }
  c.restore();
  for(const [x,z,w,h] of [[-185,-198,271,130],[103,84,103,68],[-284,-184,123,95]]){
    rect(c,x,z,w,h,'#998f77');
    for(let b=1;b<h-6;b+=9)for(let a=1;a<w-10;a+=11)
      rect(c,x+a,z+b,10,8,rand()<.5?'#c5baa2':'#b3a889');
  }
  // Tree-lined backs of the rail lots and grape rows east of the grain yard.
  for(let x=-287;x<105;x+=12)tree(x,-205+rand()*4,5+rand()*3);
  for(let x=323;x<437;x+=9)for(let z=178;z<229;z+=6)tree(x,z+rand()*2,2.2);
  const edges=[[],[]];
  for(let x=-482;x<=482;x+=2){
    const center=engine.getRiverZCenter(x),r=engine.getRiverHalfWidth(x);
    edges[0].push([x,center-r]);edges[1].push([x,center+r]);
  }
  c.beginPath();
  for(const [x,z] of [...edges[0],...edges[1].slice().reverse()])c.lineTo(x,z);
  c.closePath();c.strokeStyle='#6b7650';c.lineWidth=26;c.stroke();
  c.strokeStyle='#a79463';c.lineWidth=14;c.stroke();
  c.strokeStyle='#d4c492';c.lineWidth=6;c.stroke();c.fillStyle='#416d78';c.fill();
  for(const edge of edges){
    stroke(c,edge,'#71938a',4);
    for(let i=0;i<edge.length;i+=3){
      const [x,z]=edge[i],o=edge===edges[0]?-1:1;
      if(Math.abs(x)>24&&Math.abs(x+312)>25&&Math.abs(x-276)>18){
        dot(c,x,z+o*rand()*6,rand()*3+1,'#bfb89980');
        if(rand()<.19)tree(x,z+o*11,4+rand()*4);
      }
    }
  }
  for(let i=0;i<2100;i++){
    const x=-480+rand()*960,z=engine.getRiverZCenter(x)+(.5-rand())*1.79*engine.getRiverHalfWidth(x);
    rect(c,x,z,rand()*11+.3,rand()+.2,rand()<.5?'#a4d1bf50':'#203f5744');
  }
}
function crossings(c,rand,engine){
  for(const t of engine.EARTHWORKS){
    c.save();c.translate(t.x,t.z);c.rotate(t.yaw);
    if(t.kind==='trench'){
      rect(c,-t.rx,-3,t.rx*2,6,'#dbbf87');rect(c,-t.rx,-2,t.rx*2,4,'#443726');
      stroke(c,[[-t.rx,0],[t.rx,0]],'#816f53',2,[1,1.5]);
    }else{
      dot(c,0,0,t.rx,'#856b49','#c4ad80',1);dot(c,.4,.5,t.rx*.71,'#5d493c');
    }
    c.restore();
  }
  // Railway ends in masonry piers. Only the gravel shallows beside it remain.
  for(const side of [-1,1]){
    for(let z=44;z<338;z+=4)rect(c,-334,side*z,11,2,'#564b40');
    for(const x of [-332,-326])stroke(c,[[x,44*side],[x,326*side]],'#373432',1.5);
    rect(c,-336,side*35-5,15,10,'#83725e');
  }
  for(let i=0;i<400;i++)dot(c,-321+rand()*18,rand()*76-38,.6+rand(),rand()<.5?'#c3b997':'#7f9d95');
  rect(c,-12,-46,27,96,'#1b323b99');rect(c,-10,-46,20,92,'#6c6559');
  stroke(c,[[0,-46],[0,46]],'#ffd385',1,[7,4]);
  for(const side of [-1,1]){
    rect(c,side*10-1,-46,2,92,'#c8c6ae');
    for(let z=-46;z<46;z+=11.5)stroke(c,[[side*10,z],[side*6,z+5.75],[side*10,z+11.5]],'#3a3732',1.5);
    for(const z of [-48,48])rect(c,side*11-2,z-3,4,6,'#494139');
  }
  for(let z=-40;z<48;z+=8){
    rect(c,266,z,20,7,'#242d29');rect(c,269,z,14,7.4,'#bf9b68');
    rect(c,271,z,10,7,'#8a7355');rect(c,266,z,2,6,'#98a78c');rect(c,284,z,2,6,'#98a78c');
  }
  for(const p of engine.INITIAL_PROPS)if(p.kind==='crates')rect(c,p.x-3,p.z-2,6,4,'#664026');
  // Market awnings, fruit bins and little pools of light on the bakery turn.
  for(const x of [-205,-190,-175,-160])for(const z of [-222,-187]){
    rect(c,x+1,z+2,11,7,'#392d23a8');
    for(let i=0;i<10;i+=2)rect(c,x+i,z,2,7,i%4?'#ead6a1':'#a64730');
    for(let i=0;i<9;i++)dot(c,x+rand()*10,z+7+rand()*2,1.1,i%2?'#ab4f23':'#eeb249');
  }
  rect(c,-160,-117,13,4,'#e0d589');
  stroke(c,[[-92,-157],[-92,-135],[-78,-135],[-78,-157],[-92,-157]],'#eee6ca',2);
  dot(c,-85,-146,5,'#6c9e98','#e1ddbb',2);
}
function riverDust(){
  const {s,first,sites,turn}=game;
  if(!first){
    // A pre-battle report. No enemy is made targetable by this overlay.
    const [x,y]=point(sites.M.x,sites.M.z);
    label(x,y,'III','#fff4d6','#953b27',11);
  }
  if(turn&&s.tick-turn<630){
    for(let i=0;i<17;i++){
      const t=(i*37+s.tick-turn)%128;
      const [x,y]=point(sites.B.x+t*.37,sites.B.z-i%4*6);
      dot(ctx,x,y,scale*(2+t*.07),'#e7cb81aa');
    }
  }
  if(first&&game.call&&s.tick-game.call<660&&game.reserveCount){
    const path=['M','B',first].map(k=>point(sites[k].x,sites[k].z));
    stroke(ctx,path,'#572b21bb',3.5);stroke(ctx,path,'#ffad80',2,[6,3]);
  }
}
// A contact print tucked inside the operator's order book.
function shopPrint(body){
  const c=document.createElement('canvas');c.className='shopPrint';c.width=840;c.height=245;
  c.setAttribute('role','img');c.setAttribute('aria-label','Three shop windows in the square. The wedding dress in the middle bay marks Exchange.');
  const p=c.getContext('2d');p.scale(2,2);
  rect(p,0,0,420,124,'#cec4a5');rect(p,0,0,420,15,'#887d66');
  for(let x=-70;x<431;x+=138){
    rect(p,x,16,132,88,'#514c42');rect(p,x+3,18,126,85,'#988c72');
    rect(p,x+9,21,117,80,'#3c3b34');
    rect(p,x+14,29,107,66,'#736d5c');
    for(let j=0;j<4;j++)rect(p,x+17+j*27,30,22,60,j%2?'#534e44':'#494941');
    for(let j=0;j<16;j++){
      rect(p,x+7+j*7.5,10,7.5,14,j%2?'#665d50':'#b1a487');
      dot(p,x+10.75+j*7.5,24,3.75,j%2?'#665d50':'#b1a487');
    }
    for(const left of [x+31,x+87]){
      p.save();p.translate(left,39);p.rotate(.07);
      const gown=left===155;
      rect(p,-1,-6,2,49,'#271f16');
      p.beginPath();
      for(const [a,b] of [[-3,-2],[-10,1],[-7,12],[-5,14],[gown?-23:-13,46],[0,49],[gown?23:13,46],[5,14],[7,12],[10,1],[3,-2],[0,3]])p.lineTo(a,b);
      p.fillStyle=gown?'#fff8d5':'#a29d85';p.fill();
      for(let i=-2;i<=2;i++)stroke(p,[[i*1.6,14],[i*5.4,46]],'#66594755',1);
      p.restore();
    }
    stroke(p,[[x+30,30],[x+62,90]],'#fff9dc15',12);
    rect(p,x+126,29,4,75,'#d3c5a2');
  }
  p.save();p.translate(155,64);p.rotate(-.32);
  p.beginPath();p.ellipse(0,0,33,42,0,0,Math.PI*2);p.strokeStyle='#ad422f';p.lineWidth=2;p.stroke();p.restore();
  p.font='bold 12px monospace';p.fillStyle='#4a4435';p.fillText('TOWN SQUARE WEST     /     EXCHANGE',46,117);
  body.append(c);
}
