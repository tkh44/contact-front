// Campaign ink over the live renderer. Keep projected text and pointer bounds
// in CSS pixels, including when Right of Way reverses the column's camera.
const hudGold='#ffda75',hudFriendly='#b9e1a7',hudRed='#ff907a',hudInk='#111511';
const hudPlates=[];
function hudUnitAt(x,y){
  return hudPlates.find(p=>Math.abs(p.x-x)<=p.half+2&&Math.abs(p.y-y)<=12)?.unit??null;
}
function hudLine(path,color=hudGold,weight=2,dash=[8,5]){
  const coords=path.map(p=>point(p[0],p[1]));
  stroke(ctx,coords,'#141610b0',weight+2);
  stroke(ctx,coords,color,weight,dash);
}
function hudRing(v,radius,color,progress=1,solid=false){
  // Sampling in world space follows the terrain slope and camera tilt.
  const pts=[];
  for(let j=0;j<=32;j++){
    const a=(progress*j/16-.5)*Math.PI;
    pts.push(point(v.x+radius*Math.cos(a),v.z+radius*Math.sin(a)));
  }
  stroke(ctx,pts,'#10140e90',solid?5:3.5);
  stroke(ctx,pts,color,solid?3:1.7,solid?[]:[8,4]);
}
function hudRoutes(units,chosen){
  const seen=new Set();
  for(const u of units){
    if(show||u.faction!=='orelia')continue;
    const route=ghost.get(u.id)||u.waypoints;
    if(!route?.length)continue;
    const selected=chosen.has(u),end=route.at(-1);
    const w=game.wings.find(wing=>wing.ids.includes(u.id));
    const key=(w?.name||u.id)+':'+Math.round(end.x/40)+','+Math.round(end.z/40);
    if(zoom<1.35&&!team&&seen.has(key))continue;
    seen.add(key);
    const path=[point(u.x,u.z),...route.map(p=>point(p.x,p.z))];
    stroke(ctx,path,hudInk,selected?4:2.5);
    stroke(ctx,path,selected?'#ccffac':'#a3d38abd',selected?2.2:1.6,[7,4]);
    if(!selected)continue;
    for(let j=1;j<path.length;j++){
      const [x,y]=path[j-1],[nx,ny]=path[j];
      if(Math.hypot(ny-y,nx-x)<30)continue;
      ctx.save();ctx.translate(x+.6*(nx-x),y+.6*(ny-y));ctx.rotate(Math.atan2(ny-y,nx-x));
      stroke(ctx,[[-6,-4],[0,0],[-6,4]],hudInk,4);
      stroke(ctx,[[-6,-4],[0,0],[-6,4]],'#e3ffd8',2);ctx.restore();
    }
    dot(ctx,...path.at(-1),4,hudFriendly,hudInk,1.5);
  }
}
function hudMission(){
  const g=game;
  if(g.light){
    drawLessonMarker();
    if((g.phase===1||g.phase===2)&&!g.manual){
      const v=g.sites[g.phase===1?'M':'S'],q=g.sites.B;
      hudLine([[v.x,v.z],g.phase===1?[-54,30]:[q.x,q.z]],g.safeTicks?'#9ceed3':hudRed);
    }
    if(g.through&&g.phase>=3)for(const [key,path] of Object.entries(engine.fuelLanes)){
      if(!g.exit||g.exit===key)hudLine(path,g.posted(key)?hudFriendly:hudGold);
    }
  }
  if(g.last){
    if(g.ada)trafficLabels();
    else{
      for(const k of ['J','R','approach']){
        const focus=k==='approach'||k===g.lane;
        hudLine(engine.lines[k],focus?hudGold:'#ddd4ba99',focus?2.4:1.4);
      }
      for(const car of g.cars)if(car.stage==='shelter'){
        const [x,y]=point(car.x,car.z);label(x,y+18,'Waiting',hudGold,hudInk);
      }
    }
  }
  if(g.right){
    hudLine(engine.mailPath);hudLine(engine.trunkPath,hudFriendly);
    if(g.clearAt)label(...point(-275,-60),'Trunk →',hudFriendly,hudInk);
    else if(g.cars.every(c=>c.x>100))label(...point(335,185),'West →',hudGold,hudInk);
  }
  if(g.fuel){
    for(const [name,road] of Object.entries(g.roads)){
      const active=g.trucks.some(t=>t.alive&&(pending(t)||t.route)===name&&!t.immobilized);
      hudLine(road.slice(2).map(p=>[p.x,p.z]),active?hudFriendly:'#f4e0a8aa',active?2.5:1.5);
    }
    if(!g.call&&!g.intercepted)hudLine([[g.bearing.x,g.bearing.z],[g.sites.E.x,g.sites.E.z]],hudRed);
    pumpBanners();
  }
  if(g.longPlain&&g.card&&g.blocked)hudRing(g.sites.F,g.sites.F.radius+6,hudRed,g.blocked/1350,true);
  if(g.estate){
    if(g.signal&&!g.recall)hudRing(g.sites.D,g.sites.D.radius-10,hudFriendly,g.signal/450,true);
    for(const a of g.column){
      if(a.end||a.state==='Moving'&&!a.u.spottedByOrelia&&!show?.both)continue;
      if(zoom<1.75&&scale<=.72&&a.state==='Parked')continue;
      const v=a.state==='Parked'?a:a.u;
      const [x,y]=point(v.x,v.z);
      label(x,y-17,String(a.i+1),hudGold,hudInk);
    }
  }
  for(const q of [...g.queued,...(g.s.pendingStrikes||[])]){
    if(!q.strikeKind||q.faction!=='orelia'||q.shellsLeft===0)continue;
    const [x,y]=point(q.x,q.z);
    hudRing(q,24,q.strikeKind==='he'?hudRed:'#f5f1de');
    stroke(ctx,[[x-7,y],[x+7,y]],hudGold,2);stroke(ctx,[[x,y-7],[x,y+7]],hudGold,2);
  }
  if(g.visit){
    const gate=[[-128,79],g.latch?[-128,99]:[-102,79]];
    hudLine(gate,g.latch?'#b9f7cd':hudRed,3,[]);
    if(g.night){
      // Intersect the searchlight with the same parcel yard as inLight().
      // Project both edges at ground height. A screen-space wedge would
      // drift off the steps on the tilted camera, especially after zoom.
      const tick=g.s.tick+30*lampAhead;
      const beam=engine.wedge(lowMotion.matches&&!lampAhead?Math.floor(tick/30)*30:tick);
      const left=[],right=[];
      for(let z=-70;z<=100;z+=5){
        const x=i=>beam.x-(z-beam.z)*Math.tan(beam.angle+i*beam.spread);
        if(x(-1)<-166||x(1)>-26)continue;
        left.push(point(Math.max(-166,x(1)),z));right.push(point(Math.min(-26,x(-1)),z));
      }
      ctx.beginPath();
      for(const [x,y] of left.concat(right.reverse()))ctx.lineTo(x,y);
      ctx.closePath();ctx.fillStyle='#ffe28761';ctx.fill();
      ctx.strokeStyle=hudGold;ctx.lineWidth=1.5;ctx.stroke();
      const [stopX,stopY]=point(-56,133);
      for(let n=0;n<6;n++)dot(ctx,stopX+(n-2.5)*7,stopY,2.6,g.atStop[n]?'#fff3b0':'#111511','#c2d5df',.9);
      hudLine(g.latch?[[-115,56],[-115,95],[-56,118]]:[[-193,-98],[-189,102],[-56,118]],'#b8f6d0bc');
    }
  }
  if(g.river)riverDust();
  if(g.plain)countryLabels();
  if(g.passAssault)passLabels();
}
function drawBattleHud(){
  ctx.save();
  ctx.lineJoin='round';
  const chosen=new Set(frontage?frontage.groups.flatMap(game.frontReady):picked());
  const alive=game.s.units.filter(u=>u.alive&&!u.auxiliary&&!u.isConvoy&&
    (u.faction==='orelia'||u.spottedByOrelia||show?.both));
  siteLabels=[];hudPlates.length=0;
  if(show?.route)drawManeuver();
  hudMission();
  hudRoutes(alive,chosen);
  truckMarkers=game.fuel?driverLabels():[];
  // Destination labels are actual buttons on this surface. Reserve the zoom
  // and mission bars, then resolve nearby text before exposing hit boxes.
  const claimed=[[85,17,85],[width-88,height-24,88],...truckMarkers.map(p=>[p.x,p.y,13])];
  if(id==='estate')claimed.push([75,height-30,80]);
  if(game.night)claimed.push([width-85,17,85],[...point(-56,133),22]);
  if(game.fuel&&!game.call&&!game.intercepted&&game.bearing.x<172){
    const [x,y]=point(game.bearing.x,game.bearing.z);
    claimed.push([x,y-16,32]);
  }
  const font=width<500?12:13;
  const face='600 '+font+'px "IBM Plex Sans",system-ui,sans-serif';
  function position(x,y,text,d,under=false){
    ctx.font=face;
    const half=Math.ceil(ctx.measureText(text).width/2)+8;
    if(half>width/2-3)return;
    for(const shift of [0,half+16,-half-16])for(const offset of [d,-d,d+28,-d-28]){
      const nx=Math.max(half+3,Math.min(width-half-3,x+shift));
      const ny=y+(under?offset:-offset);
      if(ny<14||ny>height-14||claimed.some(([a,b,w])=>Math.abs(nx-a)<half+w+6&&Math.abs(ny-b)<27))continue;
      claimed.push([nx,ny,half]);
      return {x:nx,y:ny,half,font,title:text};
    }
  }
  function paint(box,color,selected=false){
    const {x,y,half,title}=box;
    rect(ctx,x-half,y-11,half*2,22,selected?'#fff6de':'#101410eb');
    rect(ctx,x-half,y-11,3,22,color);
    ctx.font=face;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=selected?hudInk:color;ctx.fillText(title,x+1,y);
  }
  const visible=(x,y)=>x>=0&&x<=width&&y>=0&&y<=height;
  const entries=Object.values(game.sites).filter(v=>showPoint(v)&&
    !(game.plain&&v.waypoint&&(deploying||scale<1.22))&&
    !(game.river&&'NH'.includes(v.id)&&scale<1.15)&&
    !(id==='orchard'&&!game.markers.includes(v.id)));
  const primary=v=>game.markers.includes(v.id);
  entries.sort((a,b)=>Number(primary(b))-Number(primary(a)));
  // Reserve the selected formation before secondary destinations crowd
  // it out at campaign scale. Give primary objective names first choice.
  let focusTag;
  const reserveFocus=()=>{
    if(frontage||!chosen.size||focusTag)return;
    const lead=[...chosen].find(u=>visible(...point(u.x,u.z)));
    if(!lead)return;
    const [x,y]=point(lead.x,lead.z);
    const text=team?'Detail':roleName(game.wings[selection].name);
    const box=position(x,y,text,Math.max(28,Math.min(44,scale*7+15)),true)||position(x,y,text,72,true);
    if(box)focusTag={lead,box};
  };
  for(const v of entries){
    if(!primary(v))reserveFocus();
    const [x,y]=point(v.x,v.z),r=Math.max(7,scale*v.radius);
    if(x< -r||x>width+r||y< -r||y>height+r)continue;
    const color=v.contested?hudRed:game.held(v.id)?hudFriendly:primary(v)?hudGold:'#fff5da';
    hudRing(v,v.radius,color);
    if(!visible(x,y))continue;
    const compact=!primary(v)&&(scale<.7||width<500);
    const title=compact?v.id:v.id+'   '+v.name;
    const d=Math.min(height*.24,r+16);
    const box=position(x,y,title,d,game.last&&v.id==='P')||position(x,y,v.id,20);
    if(!box)continue;
    if(Math.abs(box.x-x)>8||Math.abs(box.y-y)>r+24)
      stroke(ctx,[[x,y],[box.x,box.y]],color,1.2);
    siteLabels.push({...box,v,color});
  }
  reserveFocus();
  for(const u of alive){
    const [x,y]=point(u.x,u.z);
    if(!visible(x,y))continue;
    const focus=chosen.has(u);
    const color=focus?hudGold:u.faction==='orelia'?hudFriendly:hudRed;
    // A pair of ground brackets leaves the model and gun silhouette visible.
    const r=Math.min(22,Math.max(7,scale*(u.isVehicle?5:6)));
    if(focus&&scale<3&&(chosen.size===1||scale>1.1))for(const side of [-1,1]){
      const path=[[x+side*r*.6,y-r*.6],[x+side*r,y-r*.6],[x+side*r,y+r*.6],[x+side*r*.6,y+r*.6]];
      stroke(ctx,path,hudInk,4);stroke(ctx,path,color,2);
    }else if(scale<1.4||u.faction!=='orelia'){
      const p=[[x-4,y-r-3],[x,y-r],[x+4,y-r-3]];
      stroke(ctx,p,hudInk,4.5);stroke(ctx,p,color,2.5);
    }
    if(u.moraleState==='Pinned'||u.moraleState==='Routed')label(x,y+r+6,'!','#fff','#af3317',12);
  }
  for(const a of siteLabels)paint(a,a.color);
  if(game.longPlain&&game.card)farmTeams(claimed);
  function wingTag(u,text,selected,enemy=false,reserved=null){
    const [x,y]=point(u.x,u.z);
    if(!visible(x,y))return;
    const box=reserved||position(x,y,text,Math.max(26,Math.min(40,scale*6+15)),!enemy);
    if(!box)return;
    const color=enemy?hudRed:chosen.has(u)?hudGold:hudFriendly;
    const padding=Math.min(.55,Math.max(6,scale*3)/Math.hypot(box.x-x,box.y-y));
    const leader=[[x+(box.x-x)*padding,y+(box.y-y)*padding],[box.x,box.y]];
    stroke(ctx,leader,'#111511cc',2.5);
    stroke(ctx,leader,color,1);
    paint(box,color,selected);
    if(!enemy)hudPlates.push({...box,unit:u});
  }
  if(focusTag)wingTag(focusTag.lead,focusTag.box.title,true,false,focusTag.box);
  for(const [i,w] of game.wings.entries()){
    if(!w.friendly||!frontage&&i===selection)continue;
    const unit=game.inPlay(i).find(u=>visible(...point(u.x,u.z)));
    if(unit)wingTag(unit,roleName(w.name),!!frontage?.groups.includes(i));
  }
  if(show?.both)labelPursuit(claimed);
  else for(const w of game.wings){
    if(w.friendly)continue;
    // Anne's patrol is already identified by its live bearing report.
    if(game.fuel&&w.name==='Patrol'&&!game.call&&!game.intercepted&&game.bearing.x<172)continue;
    const spotted=alive.find(u=>w.ids.includes(u.id)&&u.spottedByOrelia&&visible(...point(u.x,u.z)));
    if(spotted)wingTag(spotted,'EN  '+w.name,false,true);
  }
  if(!playing&&game.align)frontQueue();
  if(frontage)frontMarks();
  if(!frontage&&mark&&mark.mode!=='STOP'&&game.s.tick-mark.t<95)
    dot(ctx,...point(mark.x,mark.z),10,'#ffffff20','#ffffff',2);
  ctx.restore();
}
