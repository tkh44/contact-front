// Driver orders remain separate from formation selection. Do not rebuild
// the driver's button under someone's finger as the simulation advances.
function parishStart(){
  $('#pumps').hidden=!game.fuel;
  if(!game.fuel)return;
  $('#drivers').replaceChildren();
  zoom=1.115;cz=-32;
  for(const t of game.trucks){
    const n=t.truckNumber;
    const row=document.createElement('div');
    row.className='driver';row.id='truck'+n;
    const info=document.createElement('div');
    info.append(document.createElement('b'),document.createElement('small'));
    row.append(info);$('#drivers').append(row);
    for(const job of ['fix','west','east','hold']){
      const b=button(row,'',()=>{
        const ok=job==='fix'?game.recover():game.dispatch(n,job);
        if(ok){
          if(job==='fix'){selection=0;mode='MOVE';append=false;team=null}
          if(!playing)ghost=engine.projectRoutes(game.s,game.queued);
          $('#feedback').textContent=(job==='fix'?'Spanner to the ditch':'Tanker '+n+' · '+b.textContent)+(playing?'.':' queued. Press Start.');
        }
        hud();draw();
      });
      b.dataset.job=job;
    }
  }
  $('#radio').onclick=roadReport;
  $('#forkRetry').onclick=()=>{
    const body=openLedger('Back to the Fork');
    addLine(body,'Restore the battle as the first tanker set out. You will lose later orders.');
    button(body,time(game.approach/30)+' · Retry approach',()=>retryAt('approach')).className='full';
  };
}
function pending(t){return game.queued.find(q=>q.cmd==='CONVOY'&&q.unitId===t.id)?.action}
function receiving(t){return t.route==='west'?'West Depot':'East Silos'}
function driverStatus(t){
  if(t.stranded)return t.stranded;
  if(pending(t))return 'Queued · '+pending(t);
  if(t.immobilized&&t.alive){
    if(!game.inPlay(0).length)return 'Stranded · no engineers';
    const here=game.crew.repairingId===t.id;
    if(here||t.trackService)return (here?'Lifting ':'Interrupted ')+(t.trackService||0)+' / 6';
    if(game.queued.some(q=>q.unitIds?.includes(game.crew.id)&&q.x===t.x&&q.z===t.z))return 'Recovery queued';
    const p=game.crew.waypoints.at(-1);
    if(p&&Math.hypot(p.x-t.x,p.z-t.z)<10)return 'Spanner · '+Math.round(Math.hypot(game.crew.x-t.x,game.crew.z-t.z))+' m';
    return 'Wheel down · M';
  }
  return ({
    moving:'To '+receiving(t),waiting:'Ready · Fork',staged:'Secure '+t.waitFor,
    held:'Stopped · '+t.route,delivered:'Signed · '+receiving(t),
    queued:'In line · '+t.route,blocked:'Secure '+receiving(t),
    unloading:'Pumping · '+t.unloadLeft+' s',lost:'Lost'
  })[t.convoyStatus];
}
function parishHud(){
  $('#forkRetry').hidden=!game.approach;
  $('#radio').textContent=game.result==='Victory'?'Quartermaster':'Road report';
  if(game.result==='Victory')$('#next').textContent=game.allocation&&game.allocation!=='foot'?'Harvest Plain':'Quartermaster';
  if(game.result==='Withdrawal'&&game.approach)$('#again').textContent='Retry approach';
  for(const t of game.trucks){
    const n=t.truckNumber,row=$('#truck'+n);
    const running=['moving','staged'].includes(t.convoyStatus);
    row.dataset.done=t.convoyStatus;
    row.querySelector('b').textContent='Tanker '+n+(t.alive&&t.hp<t.maxHp?' · '+Math.ceil(t.hp/t.maxHp*100)+'%':'');
    row.querySelector('small').textContent=driverStatus(t);
    for(const b of row.querySelectorAll('button')){
      const job=b.dataset.job;
      b.hidden=!!game.result||!t.alive||!!t.arrivalTick||(t.immobilized?job!=='fix':
        job==='fix'||(job==='hold'?!running:(running&&job===t.route)||(t.committed&&job!==t.route)));
      if(b.hidden)continue;
      b.textContent=({west:'West',east:'East',fix:'Recover tanker',hold:'Hold'})[job];
      b.setAttribute('aria-label',b.textContent+' · Tanker '+n);
      b.disabled=!!pending(t)||(job==='fix'&&(!game.inPlay(0).length||driverStatus(t)==='Recovery queued'));
    }
  }
}
function parishBrief(body){
  addLine(body,'8:10 AM   /   THE CHURCH CLOCK','pumpSlip');
  addLine(body,'A sliver of blue glass, low in the ditch. One has his mirror tilted until the church tower hangs upside down in it.');
  addLine(body,'“Still got the load?”\n“Yes.”\n“Still got the road?”\nThere is a considerable pause. “Some of it.”');
  addLine(body,'Choose the escorts before you start. Recover tanker sends Spanner to One. They work automatically while stationary near the wheel. Fire can interrupt the lift. After a retreat, order recovery again to resume. Order One west after the horn stops.');
  addLine(body,'The others can pass One. Once a bend turns green, the drivers leave the Fork and commit to that road. West is long. Give the escort a head start. The east patrol can signal a carrier when it reaches the silos. Try to beat them there.');
  addLine(body,'Each pump needs a captured site and 18 quiet seconds per truck. Hold stops a driver on the road. A truck can change destinations until it leaves the Fork. A receipt counts even if the pump falls later.');
}
function roadReport(){
  const body=openLedger(game.result==='Victory'?'The grease pencil':'The road to Saint Anne');
  const {sites,trucks,bearing}=game;
  const stops=names=>[...names].map(k=>sites[k].name+' · '+(game.held(k)?'open':sites[k].attacked?'under fire':'secure it')).join('\n');
  if(!game.result){
    addLine(body,'WEST   /   MILL BEND\n'+stops('FMW')+'\n\nEAST   /   THE SHEETS\n'+stops('FCE'),'pumpSlip');
    addLine(body,game.intercepted?'The patrol broke before it reached the signal post.':game.call?'The patrol signalled a carrier. Keep a screen between the silos and the road.':
      'Patrol last reported at '+time(bearing.tick/30)+' on the northern road. The dashed red line shows the suspected route to the east pump.');
  }
  addLine(body,trucks.map(t=>'0'+t.truckNumber+'   '+driverStatus(t)).join('\n'),'pumpSlip');
  if(game.recovered)addLine(body,'The driver asks permission to get out and be sick. “Permission granted,” Orr says. Then, a little more softly, “Take your time.”');
  else if(trucks[0].alive)addLine(body,'In the wing mirror of One the church tower still stands upside down.');
  if(!game.result){parishBrief(body);return}
  if(game.result!=='Victory')return;
  if(game.intact)addLine(body,'All three hulls accounted for.'+(game.recovered?' The road crew is clear.':' One still needs a tow.'));
  addLine(body,game.receipts.map(({n,route,tick})=>time(tick/30)+'   '+(route==='west'?'WEST DEPOT':'EAST SILOS')+'   /   '+n).join('\n'),'pumpSlip');
  if(!game.allocation){
    addLine(body,'The first load keeps the valley running tonight. The quartermaster puts a pencil between two boxes. “Where does the second one go?”');
    for(const [code,title] of [['armor','Siversk · Fuel another carrier'],['lamp','Mountain service · Scouts and a lit shelter']]){
      button(body,title,()=>{if(game.choose(code)){hud();roadReport()}}).className='full';
    }
    return;
  }
  const story={
    armor:'SIVERSK   /   SECOND CARRIER\nAda puts a spare oil lamp in the luggage rack. The road crew paints another white stripe on the crossing.',
    lamp:'MOUNTAIN SERVICE   /   GENERATOR\nA scout draws a crooked line through the trestle. Beside the words MOUNTAIN SERVICE Ada draws a bell.',
    foot:'ONE LOAD   /   FOOT CROSSING\n“The bus?” Ada asks. Orr folds the bridge plan back up. “You wait for the road like everybody else.”'
  };
  addLine(body,story[game.allocation],'pumpSlip');
  rememberFuel();
  addLine(body,'Your signed order will be waiting at Siversk after Harvest Plain.');
  button(body,'03 · Open Country',()=>{$('#dialog').close();advanceTo('plain')}).className='full';
  if(!journey.on)button(body,'04 · Inspect the crossing',()=>{$('#dialog').close();openMap('siversk')}).className='full';
}

function parishArt(c,tree,scatter){
  // Truck yard, buried storage drums and the three white grain bins.
  for(const sign of [-1,1]){
    const x=sign*315;
    rect(c,x-38,-244,76,33,'#9d9376');
    for(let i=-1;i<=1;i++){
      const x0=x+23*i;
      dot(c,x0+5,-222,10,'#39372c80');
      dot(c,x0,-227,10,sign>0?'#e9e3c9':'#6b8278','#534b36',1.5);
      dot(c,x0,-227,3,'#544d37');
      if(sign<0)stroke(c,[[x0-9,-227],[x0+9,-227]],'#dad7bf',2);
    }
    stroke(c,[[x-27,-209],[x+27,-209]],'#422e22',3);
    stroke(c,[[x-27,-209],[x+27,-209]],'#f1b563',3,[4,4]);
  }
  for(let i=0;i<8;i++)tree(-204-i*12,-64-i*4,5);
  scatter(-154,-52,9,23);
  stroke(c,[[-116,-40],[-151,-56],[-170,-67]],'#6a503d',5);
  stroke(c,[[115,-91],[187,-116]],'#483327',1);
  for(let j=0;j<6;j++){
    c.save();c.translate(116+12*j,-91-4*j);c.rotate(-.33);
    rect(c,1,3,10,12,'#5850478a');rect(c,0,0,10,12,'#fffcdf');c.restore();
  }
}
function parishOverlay(){
  for(const [route,road] of Object.entries(game.roads)){
    const active=game.trucks.some(t=>t.alive&&(pending(t)||t.route)===route&&!t.immobilized);
    stroke(ctx,road.slice(2).map(p=>[p.x,p.z]),active?'#b9e1a7':'#f4e0a8ad',active?4:2,[7,4]);
  }
  const {bearing,sites}=game;
  if(!game.call&&!game.intercepted){
    const a=[bearing.x,bearing.z],b=[sites.E.x,sites.E.z];
    stroke(ctx,[a,b],'#8e362b',4,[8,6]);
    dot(ctx,...a,8,'#953629','#ffe8c2',2);
  }
  // The upside-down clock in the driver's mirror.
  const church=game.s.buildings.find(b=>b.kind==='church');
  if(church?.hp>0){
    dot(ctx,2,18,7,'#f4e1ae','#423427',1.5);
    stroke(ctx,[[-2,21],[2,18],[6,21]],'#3c3126',1.5);
  }
}
function driverLabels(){
  const used=[];
  const {bearing,call,intercepted}=game;
  if(!call&&!intercepted){
    const [x,y]=point(bearing.x,bearing.z);
    if(bearing.x<172)label(x,y-16,'Patrol  →','#ffdacf','#6e2b20f2',width<500?10:12);
  }
  for(const t of game.trucks){
    if(!t.alive)continue;
    const [x,y]=point(t.x,t.z);
    const r=Math.max(8,Math.min(13,scale*7));
    const y0=used.reduce((v,p)=>Math.abs(p.x-x)<2*r+2&&Math.abs(p.y-v)<2*r+2?p.y+2*r+2:v,y);
    used.push({x,y:y0});
    if(y!==y0)stroke(ctx,[[x,y],[x,y0]],'#fff6bd',1);
    dot(ctx,x,y0,r,t.immobilized?'#953728':'#141815','#ffe59c',2);
    if(t.trackService){
      ctx.beginPath();ctx.arc(x,y0,r+3,-Math.PI/2,Math.PI*(t.trackService/3-.5));
      ctx.strokeStyle='#b9e1a7';ctx.lineWidth=3;ctx.stroke();
    }
    ctx.fillStyle='#fff6bd';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold '+Math.round(r*1.35)+'px ui-monospace,monospace';ctx.fillText(t.truckNumber,x,y0+.5);
  }
  return used;
}
function pumpBanners(){
  for(const key of ['W','E']){
    const v=game.sites[key];
    const [x,y]=point(v.x,v.z);
    const at=game.trucks.find(t=>t.alive&&t.arrivalTick&&t.route===(key==='W'?'west':'east')&&t.convoyStatus!=='queued');
    const count=game.receipts.filter(t=>t.route===(key==='W'?'west':'east')).length;
    if(!at&&!count)continue;
    const info=at?(at.convoyStatus==='blocked'?'Blocked':at.unloadLeft+' s'):'Signed · '+count;
    label(x,y+v.radius*scale+11,info,at?'#311f0e':'#b9e1a7',at?'#ffdc8e':'#141815',width<500?10:12);
  }
}
