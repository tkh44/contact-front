function countryArt(c,rand,tree,m){
  // Trace the two folds from the survey, including the dry ditch at the
  // western terraces. Shade follows the same heights used for sight lines.
  for(let x=-480;x<480;x+=3)for(let z=-320;z<320;z+=3){
    const diff=m.land.elevation(x,z+4)-m.land.elevation(x,z-4);
    if(Math.abs(diff)<.08)continue;
    c.globalAlpha=Math.min(.26,.14*Math.abs(diff));
    rect(c,x,z,3,3,diff>0?'#fff5b8':'#232e1e');
  }
  c.globalAlpha=1;
  for(let j=0;j<3;j++){
    const run=[];
    for(let x=-479;x<-159;x+=14)run.push([x,-130+35*j+-x*.15+10*Math.cos(x/46+j*.25)]);
    stroke(c,run,'#48483189',7);stroke(c,run,'#c7b080',3,[8,2]);
  }
  for(let i=0;i<38;i++){
    const x=-420+rand()*164,z=-173+rand()*212;
    dot(c,x,z,2.4,'#503b21');dot(c,x-1,z-1.1,1.8,'#e1ac56');
  }
  for(let i=0;i<110;i++){
    const x=rand()*344-141,z=rand()*223-134;
    if(Math.abs(x+12)<25||Math.abs(z-40)<12)continue;
    dot(c,x+2,z+2,3,'#81512d99');dot(c,x,z,2.5,'#e8ca7f','#9a692d',.8);
  }
  const round=o=>Array.from({length:97},(_,i)=>m.railPoint(i*Math.PI/48,o));
  stroke(c,round(-9),'#947247',19);stroke(c,round(-9),'#cfaa73',16);
  stroke(c,round(-8),'#b38c56',4,[11,2]);
  stroke(c,round(-18),'#7a5f38',2);
  // Broken posts are drawn separately from the cinder track.
  for(let i=0;i<11;i++)rect(c,264+i*3,-69,2.5,10,i%2?'#34312a':'#f0dcad');
  for(let i=0;i<3;i++){
    const x=289+i*11;
    rect(c,x,-84,9,12,'#705136');
    for(let j=0;j<4;j++)rect(c,x,-82+3*j,9,1.8,'#f0d491');
  }
  for(const [x,z] of [[43,-207],[43,-186],[63,-186],[63,-207]]){
    dot(c,x+4,z+5,10,'#6456389a');
    dot(c,x,z,9,'#a79e8a','#4c4439',2);
    dot(c,x-1,z-1,6,'#cbc5af');dot(c,x-2,z-2,2,'#776f5f');
  }
  for(const z of [-70,88]){
    for(let x=20;x<145;x+=12)tree(x,z-x*.23,3+rand()*3);
  }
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
  if(deploying){
    rect(c,-441,149,882,149,'#0c6ba572');
    stroke(c,[[-441,149],[441,149],[441,298],[-441,298],[-441,149]],'#cbf6ff',3,[9,4]);
  }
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
function countryLabels(){
  if(deploying){
    for(const [i,[x,z]] of engine.pads.entries()){
      const [a,b]=point(x,z);
      dot(ctx,a,b,11,'#14435e','#e9f5dc',1.5);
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
