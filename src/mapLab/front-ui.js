let frontage=null,draftFront=null;
function clearFront(){
  frontage=null;draftFront=null;
  document.body.removeAttribute('data-front');
  $('#frontPanel').hidden=true;
}
function beginFront(fromMap=false){
  if(!game.align||game.result||frontage)return;
  playing=false;deploying=false;
  if(plainIntro||hoofIntro){plainIntro=hoofIntro=0;cx=cz=0;zoom=1}
  frontage={groups:[selection],ranks:2,type:mode==='ATTACK_MOVE'?mode:'MOVE',append,reverse:false};
  const panel=$('#frontPanel');
  document.body.setAttribute('data-front','');
  panel.hidden=false;
  const wings=$('#frontGroups');wings.replaceChildren();
  for(const [i,w] of game.wings.entries()){
    if(!w.friendly||!game.inPlay(i).length)continue;
    const b=button(wings,w.name+' '+game.frontReady(i).length,()=>{
      const g=frontage.groups;
      if(g.includes(i))frontage.groups=g.filter(j=>i!==j);
      else{g.push(i);g.sort((a,b)=>a-b)}
      surveyLine();
    });
    b.dataset.formation=i;
  }
  const across=$('#across');across.replaceChildren();
  for(const v of game.s.vls){
    const b=button(across,v.name,()=>frontAt(v));
    b.title='Line across '+v.name;
  }
  $('#frontAll').onclick=()=>{
    const every=Array.from(wings.children,b=>Number(b.dataset.formation));
    frontage.groups=frontage.groups.length===every.length?[selection]:every;surveyLine();
  };
  $('#ranks').onclick=()=>{frontage.ranks=3-frontage.ranks;surveyLine()};
  $('#reverseFront').onclick=()=>{frontage.reverse=!frontage.reverse;surveyLine()};
  $('#frontAppend').onclick=()=>{frontage.append=!frontage.append;surveyLine()};
  $('#frontMode').onclick=()=>{frontage.type=frontage.type==='MOVE'?'ATTACK_MOVE':'MOVE';surveyLine()};
  $('#discardFront').onclick=()=>{clearFront();hud();draw()};
  $('#sendFront').onclick=()=>{
    if(!frontage||!draftFront?.ok||!game.align(frontage)){surveyLine();return}
    const name=frontage.type==='MOVE'?'Move':'Advance';
    const count=draftFront.slots.length,held=frontage.groups.flatMap(game.frontWaiting).length;
    ghost=draftFront.routes;
    selection=frontage.groups[0];team=null;mode='MOVE';append=false;
    mark=null;shown='';
    $('#feedback').textContent=name+' · '+count+' teams in '+(frontage.ranks===2?'two ranks':'one rank')+'. '+(held?held+' held back. ':'')+'Press Start.';
    clearFront();hud();draw();
    $('#board').scrollIntoView({block:'nearest'});
  };
  surveyLine();hud();deskReset();
  if(!fromMap)$('#board').scrollIntoView({block:'start'});
}
function frontAt(v){
  frontage=game.frontAt(frontage,v.id);
  surveyLine();
}
function surveyLine(drag=false){
  if(!frontage)return;
  const {groups,ranks,a,b,type,append,reverse}=frontage;
  const n=groups.reduce((sum,i)=>sum+game.frontReady(i).length,0);
  const waiting=groups.flatMap(game.frontWaiting);
  const note=$('#frontWaiting');
  note.hidden=!waiting.length;
  note.textContent=waiting.length?'Stays behind · '+waiting.map(u=>u.name+(u.immobilized?' (disabled)':' (panicked)')).join(', '):'';
  const many=$$('#frontGroups button');
  many.forEach(el=>el.setAttribute('aria-pressed',groups.includes(Number(el.dataset.formation))));
  $('#frontStrength').textContent=n+' teams · '+groups.length+(groups.length===1?' wing':' wings');
  $('#frontAll').textContent=groups.length===many.length?'One wing':'All wings';
  $('#ranks').textContent=ranks===1?'One rank':'Two ranks';
  $('#reverseFront').setAttribute('aria-pressed',reverse);
  $('#frontAppend').setAttribute('aria-pressed',append);
  $('#frontAppend').textContent=append?'Adding leg':'Add leg';
  $('#frontMode').textContent=type==='MOVE'?'Move':'Advance';
  $('#frontMode').setAttribute('aria-pressed',type==='ATTACK_MOVE');
  draftFront=b?game.surveyFront(frontage,!drag):null;
  const can=!!draftFront?.ok;
  const report=$('#frontReport');
  report.classList.toggle('invalid',n<2||!!b&&!can);
  const heading=can?['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(draftFront.nx,-draftFront.nz)*4/Math.PI)+8)%8]:'';
  report.textContent=n<2?'Choose wings with at least two teams.':
    !a?'Mark a front on the map or choose a site.':
    !b?'Mark the other end of your line.':
    !can?draftFront.why:
    Math.round(draftFront.width)+' m · Face '+heading+' · '+(n<=ranks?'20 m':Math.round(draftFront.pitch)+' m')+' apart';
  $('#sendFront').textContent='Queue '+n+' teams';
  $('#sendFront').disabled=!can||drag;
  draw();
}
function markFront(x,y,end=false,drag=false){
  const p=world(x,y).map(Math.round);
  if(end||frontage.a&&!frontage.b)frontage.b=p;
  else{frontage.a=p;delete frontage.b}
  surveyLine(drag);
}
function frontMarks(){
  const {a,b}=frontage;
  if(!a)return;
  const start=point(...a);
  if(!b){dot(ctx,...start,7,'#f5d583','#212721',2);return}
  const {ok,slots,block,x,z,nx,nz}=draftFront;
  const color=ok?'#ffe1a0':'#ff9373',ink='#142921';
  const path=[start,point(...b)];
  stroke(ctx,path,ink,4);stroke(ctx,path,color,2,[6,3]);
  for(const v of path)dot(ctx,...v,4,color,ink,1.5);
  for(const p of slots){
    const [sx,sy]=point(p.x,p.z),r=Math.min(6,Math.max(2.6,scale*5));
    const fill=p.blocked?'#ff7659':ok?'#9ff3ef':'#dfa089';
    if(p.vehicle){rect(ctx,sx-r-1,sy-r-1,2*r+2,2*r+2,ink);rect(ctx,sx-r,sy-r,2*r,2*r,fill)}
    else dot(ctx,sx,sy,r,fill,ink,1.4);
  }
  if(block){
    const [u,v]=point(...block);
    for(const sign of [-1,1]){
      const bar=[[u-7,v-7*sign],[u+7,v+7*sign]];
      stroke(ctx,bar,ink,6);stroke(ctx,bar,color,3);
    }
  }
  if(!ok)return;
  const [mx,my]=point(x,z),gap=frontage.ranks===2?scale*10:0;
  const steps=draftFront.width*scale<130?[0]:[-.32,0,.32];
  for(const t of steps){
    ctx.save();ctx.translate(mx+t*(b[0]-a[0])*scale,my+t*(b[1]-a[1])*scale);
    ctx.rotate(Math.atan2(nz,nx));
    ctx.translate(gap+7,0);
    for(const [col,w] of [[ink,5],[color,2.6]]){
      stroke(ctx,[[0,0],[16,0]],col,w);stroke(ctx,[[9,-6],[16,0],[9,6]],col,w);
    }
    ctx.restore();
  }
}

// Only paint pending orders that still stand. Replacing a destination for
// even one team breaks the continuous line. Appending a leg keeps it.
function frontQueue(){
  for(const [i,c] of game.queued.entries()){
    if(!c.frontEnds)continue;
    let j=i+1;
    while(game.queued[j]?.frontPart===j-i+1)j++;
    const units=new Set(game.queued.slice(i,j).flatMap(q=>q.unitIds));
    if(game.queued.slice(j).some(q=>!q.queue&&q.unitIds?.some(id=>units.has(id))))continue;
    const [a,b]=c.frontEnds.map(p=>point(...p));
    stroke(ctx,[a,b],'#0a2229',3);stroke(ctx,[a,b],'#fed585',1.6);
    ctx.save();ctx.translate((a[0]+b[0])/2,(a[1]+b[1])/2);
    ctx.rotate(Math.atan2(Math.cos(c.facingYaw),Math.sin(c.facingYaw)));
    for(const [color,w] of [['#15241e',5],['#fed585',2.7]]){
      stroke(ctx,[[1,0],[23,0]],color,w);
      stroke(ctx,[[15,-6],[23,0],[15,6]],color,w);
    }
    ctx.restore();
  }
}
