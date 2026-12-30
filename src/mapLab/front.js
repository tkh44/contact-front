// A front is one player decision. The simulation still gets one ordinary
// order per team and keeps control of movement, engagement and facing.
export function fronts(game,{free,projectRoutes,op}){
  const {s,wings,orders,queued}=game;
  const ready=u=>u.moraleState!=='Panicked'&&!u.immobilized;
  game.frontReady=i=>game.inPlay(i).filter(ready);
  game.frontWaiting=i=>game.inPlay(i).filter(u=>!ready(u));
  function survey(plan,route=true){
    const error=why=>({ok:false,why,slots:[]});
    if(!plan||game.result)return error('The field is closed.');
    const {groups,a,b,ranks,reverse,type,append}=plan;
    if(!Array.isArray(groups)||!groups.length||groups.some(i=>!wings[i]?.friendly)||
      new Set(groups).size!==groups.length)return error('Choose at least one wing.');
    if(![1,2].includes(ranks)||!['MOVE','ATTACK_MOVE'].includes(type))return error('Choose Move or Advance.');
    if(![a,b].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))
      return error('Mark both ends of the line.');
    const units=groups.flatMap(game.frontReady);
    if(units.length<2)return error('Choose two or more teams.');
    const files=Math.ceil(units.length/ranks);
    const width=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const least=Math.max(12,14*(files-1));
    if(width<least)return error('Draw at least '+least+(ranks===1?' m or use two ranks.':' m or select fewer teams.'));
    if(width>2400)return error('Both ends must be on the field.');
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
    const tx=(b[0]-a[0])/width,tz=(b[1]-a[1])/width;
    const pitch=width/Math.max(1,files-1);
    const anchors=units.map(u=>{
      const old=append?queued.findLast(q=>q.unitIds?.includes(u.id)&&['MOVE','ATTACK_MOVE'].includes(q.orderType))??u.waypoints.at(-1):null;
      const start=old||u;
      return {u,along:(start.x-x)*tx+(start.z-z)*tz,depth:-(start.x-x)*tz+(start.z-z)*tx};
    });
    const sign=(anchors.reduce((sum,p)=>sum+p.depth,0)>0?-1:1)*(reverse?-1:1);
    const nx=-tz*sign,nz=tx*sign,yaw=Math.atan2(nx,nz);
    // Split by distance to the front. Sort along it to keep columns from
    // swapping places. Changing facing alone never scrambles the ranks.
    const towards=reverse?-sign:sign;
    anchors.sort((a,b)=>(b.depth-a.depth)*towards);
    const slots=[];
    for(let row=0;row<ranks;row++){
      const line=anchors.slice(row*files,(row+1)*files).sort((a,b)=>a.along-b.along);
      for(const [i,{u}] of line.entries()){
        const side=(i-(line.length-1)*.5)*pitch;
        const depth=ranks===1?0:(row===0?10:-10)*towards;
        const point={x:x+side*tx-depth*tz,z:z+side*tz+depth*tx};
        const blocked=!free(s,point.x,point.z,u,4);
        slots.push({...point,id:u.id,vehicle:u.isVehicle,blocked});
      }
    }
    const draft={ok:false,why:'',slots,x,z,nx,nz,width,pitch};
    // The line itself must fit. Two good ends on opposite sides of a
    // ruined keep do not make a viable front.
    for(let j=0,m=Math.ceil(width/2);j<=m;j++){
      const px=a[0]+(b[0]-a[0])*j/m,pz=a[1]+(b[1]-a[1])*j/m;
      if(!free(s,px,pz,'infantry',1)){
        return {...draft,why:'The line crosses blocked ground.',block:[px,pz]};
      }
    }
    if(slots.some(p=>p.blocked))return {...draft,why:'A team needs more room. Move the line off the obstruction.'};
    if(!route)return {...draft,ok:true};
    const moves=slots.map(p=>{
      const command=op([p.id],p,type);
      command.facingYaw=yaw;
      if(append)command.queue=true;
      return command;
    });
    const routes=projectRoutes(s,queued.concat(moves));
    for(const p of slots){
      const end=routes.get(p.id)?.at(-1);
      if(!end||Math.hypot(end.x-p.x,end.z-p.z)>5||end.buildingId||
        !Number.isFinite(end.facingYaw)||Math.cos(end.facingYaw-yaw)<.999)
        p.blocked=true;
    }
    if(slots.some(p=>p.blocked))return {...draft,why:'A team cannot reach its place. Try a different line.'};
    return {...draft,ok:true,moves,routes};
  }
  game.frontAt=(plan,site)=>{
    // Try each axis and a small offset within the objective. The caller
    // shows the final positions before committing the order.
    const v=game.sites[site];
    if(!v)return null;
    const count=plan.groups.reduce((n,i)=>n+game.frontReady(i).length,0);
    const d=Math.max(15,(Math.ceil(count/plan.ranks)-1)*9);
    for(const step of [0,16,-16,32,-32,48,-48])for(const turn of [0,1]){
      const x=v.x+turn*step,z=v.z+(1-turn)*step;
      const a=turn?[x,z-d]:[x-d,z],b=turn?[x,z+d]:[x+d,z];
      const candidate={...plan,a,b};
      if(survey(candidate,false).ok&&survey(candidate).ok)return candidate;
    }
    return {...plan,a:[v.x-d,v.z],b:[v.x+d,v.z]};
  };
  game.surveyFront=survey;
  game.align=plan=>{
    const draft=survey(plan);
    if(!draft.ok)return false;
    const {moves,slots,x,z}=draft;
    for(const [i,m] of moves.entries())m.frontPart=i+1;
    moves[0].frontEnds=[plan.a.slice(),plan.b.slice()];
    queued.push(...moves);
    orders.push([s.tick,slots.map(p=>p.id),Math.round(x),Math.round(z),'FRONT',!!plan.append]);
    return true;
  };
}
