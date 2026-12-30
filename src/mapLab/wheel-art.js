// The hoof is fixed to a stone plinth. Repeat its bolt pattern on the rubbing.
function shoe(p,x,z,scale,ink,edge){
  p.save();p.translate(x,z);p.rotate(-.29);p.scale(scale,scale);
  p.beginPath();p.moveTo(-18,21);p.bezierCurveTo(-42,-41,42,-41,18,21);
  p.lineTo(7,19);p.bezierCurveTo(24,-23,-24,-23,-7,19);p.closePath();
  p.fillStyle=ink;p.fill();p.lineWidth=1;p.strokeStyle=edge;p.stroke();
  for(const side of [-1,1])for(const [a,b] of [[16,13],[17,4],[16,-5],[12,-12],[5,-17]]){
    dot(p,side*a,b,2,edge,ink,.3);
  }
  p.restore();
}
function wheelGround(p,clean=false){
  const {column,ramp}=game;
  const shade='#614932';
  rect(p,-429,-426,38,40,'#473824');
  rect(p,-432,-430,38,38,'#bbb5a0');
  rect(p,-429,-427,32,32,'#dfcfac');
  shoe(p,-412,-411,.63,'#32605c','#292524');
  // Door leaves hang apart at B, wide enough for a tank to pass.
  for(const x of [-283,-236]){
    rect(p,x,393,13,13,'#433b2e');
    stroke(p,[[x+5,398],[x-7,374]],'#432d1d',7);
    stroke(p,[[x+5,398],[x-7,374]],'#cfb479',1.6);
  }
  stroke(p,[[122,-532],[247,-530],[283,-514],...ramp],shade,17);
  stroke(p,[[122,-532],[247,-530],[283,-514],...ramp],'#d5c091',13);
  stroke(p,[[122,-532],[247,-530],[283,-514],...ramp],shade,1.8,[5,6]);
  p.save();p.translate(580,-246);p.rotate(-.17);
  rect(p,-24,-45,48,63,'#554939');
  for(let i=0;i<8;i++)rect(p,-17,-44+i*6,34,7,'rgb('+(160-i*15)+','+(141-i*14)+','+(113-i*10)+')');
  rect(p,-17,4,34,11,'#191712');
  for(let i=-20;i<21;i+=8)rect(p,i-4,12,7,9,'#dbc190');
  p.restore();
  for(const a of column){
    rect(p,a.x-19,a.z-14,38,28,'#7d704f');
    stroke(p,[[a.x+16,a.z-11],[a.x-16,a.z-11],[a.x-16,a.z+11],[a.x+16,a.z+11]],'#e9d294',3);
    if(!clean&&a.state==='Hit'){
      dot(p,a.u.x,a.u.z,14,'#453b31da');
      stroke(p,[[a.u.x-6,a.u.z-7],[a.u.x+5,a.u.z+8]],'#170f09',8);
    }
  }
  const v=game.sites.D;
  if(!clean&&game.signal&&!game.recall){
    p.lineWidth=7;p.strokeStyle='#70dcff';
    p.beginPath();p.arc(v.x,v.z,v.radius-10,-Math.PI/2,Math.PI*2*(game.signal/450)-Math.PI/2);p.stroke();
  }
}
function wheelMarks(){
  const {column,s,queued}=game;
  const detail=zoom>=1.75||scale>.72;
  for(const a of column){
    // Plot parked positions from the slip. Track a moving vehicle only in sight.
    const {u,state}=a;
    if(a.end||state==='Moving'&&!u.spottedByOrelia&&!show?.both)continue;
    if(!detail&&state==='Parked')continue;
    const [x,y]=point(state==='Parked'?a.x:u.x,state==='Parked'?a.z:u.z);
    ctx.save();ctx.translate(x,y);ctx.rotate(-u.hullYaw);
    rect(ctx,-6,-9,12,18,'#572b1c');rect(ctx,-4,-7,8,14,'#d98958');
    rect(ctx,-4,1,8,3,'#332820');stroke(ctx,[[0,-3],[0,-11],[-3,-11]],'#f9cc7d',2);
    ctx.restore();
    label(x,y-16,String(a.i+1),'#fff1bf','#5f2e22',11);
  }
  if(detail)label(...point(558,-210),'Ramp','#ffe1af','#45311c',11);
  for(const q of [...queued,...(s.pendingStrikes||[])]){
    if(!q.strikeKind||q.faction!=='orelia'||q.shellsLeft===0)continue;
    const [x,y]=point(q.x,q.z);
    const col=q.strikeKind==='he'?'#ff773b':'#f1e5c5';
    dot(ctx,x,y,Math.max(8,scale*24),col+'44',col,2);
    stroke(ctx,[[x-7,y],[x+7,y]],'#ffe3bc',1.6);stroke(ctx,[[x,y-7],[x,y+7]],'#ffe3bc',1.6);
  }
}
function engraving(body,description){
  const c=document.createElement('canvas');
  c.className='raceSlip';c.width=840;c.height=380;
  c.setAttribute('role','img');c.setAttribute('aria-label',description);
  body.append(c);
  const p=c.getContext('2d');p.scale(2,2);
  rect(p,0,0,420,190,'#ded2ad');
  for(let i=0;i<6000;i++){
    const x=(i*63127%1327)/1327*420,y=(i*31%1531)/1531*190;
    rect(p,x,y,1+(i%8)/2,.8,i%2?'#513c2e17':'#fff8be2b');
  }
  return p;
}
function rampPrint(body){
  const p=engraving(body,'Sketch of three parking bays. Bay one is on the east side, two and three are under the north gallery. Their route converges at the service ramp.');
  const ink='#293e54';
  for(let x=13;x<420;x+=22)rect(p,x,0,1,190,'#40566d26');
  for(let y=14;y<190;y+=22)rect(p,0,y,420,1,'#40566d26');
  p.fillStyle=ink;p.font='bold 13px monospace';p.fillText('06   /   EAST WATCH',18,25);
  rect(p,18,35,240,14,ink);rect(p,18,50,9,28,ink);
  p.fillStyle='#eee0be';p.font='bold 12px monospace';p.fillText('NORTH GALLERY',84,46);
  stroke(p,[[60,69],[151,69],[200,75],[258,122],[319,122],[359,156]],ink,3,[6,4]);
  stroke(p,[[299,76],[311,117]],ink,3,[6,4]);
  stroke(p,[[345,152],[361,159],[355,143]],ink,3);
  for(const [i,[x,y]] of [[300,70],[144,69],[60,69]].entries()){
    p.fillStyle=ink;rect(p,x-24,y-10,48,20,ink);
    for(const v of [-1,1])for(const offset of [-16,11])rect(p,x+offset,y+v*10-2,9,4,ink);
    dot(p,x,y,12,'#e1d2ad',ink,2);
    p.fillStyle=ink;p.font='bold 15px monospace';p.fillText(String(i+1),x-4,y+5);
  }
  p.save();p.translate(20,119);p.rotate(-.08);
  p.strokeStyle='#a94a37';p.strokeRect(0,0,140,45);
  p.fillStyle='#953c2d';p.font='bold 14px monospace';p.fillText('ONE AT A TIME',11,18);p.fillText('45 SEC  /  GAP',11,35);
  p.restore();
  p.fillStyle=ink;p.font='bold 13px monospace';p.fillText('SERVICE RAMP',297,180);
}
function hoofPrint(body){
  const p=engraving(body,'A graphite rubbing of the hoof and ten bolts, folded into the boy’s race card.');
  const ink='#3a3932';rect(p,206,0,3,190,'#72593438');
  for(let pass=0;pass<5;pass++)shoe(p,104+Math.cos(pass)*2,96+Math.sin(pass)*2,3.4,'#4141396e','#90816c');
  p.save();p.translate(221,71);p.rotate(-.089);
  p.font='italic 19px serif';p.fillStyle=ink;p.fillText('For the boy at',0,0);p.fillText('the grandstand.',0,24);
  p.font='italic 16px serif';p.fillText('One foot still here.',0,67);
  stroke(p,[[0,74],[125,72],[151,68]],ink,1);p.restore();
}
