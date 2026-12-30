// Three unarmed recovery vehicles are additional to the fighting strength.
// A vehicle leaves the simulation at the mouth of the covered ramp. Nobody
// moves through a wall, and a disabled vehicle never counts as a guard.
export const engines=[
  ['Tug 1',486,-423],['Tug 2',247,-530],['Tug 3',122,-532]
];
export const ramp=[[407,-412],[490,-404],[553,-385],[580,-246]];
export function recovery(game,{all,op,announce}){
  const {s,queued}=game;
  const column=all.slice(-engines.length).map((u,i)=>{
    const [call,x,z]=engines[i];
    Object.assign(u,{holdFire:true,ammo:0,rockets:0,smokeCharges:0,sightRange:60,name:call,call,auxiliary:true});
    return {call,x,z,u,i,state:'Parked'};
  });
  Object.assign(s.factions.orelia.offmap,{he:2,smoke:4});
  Object.assign(game,{column,ramp,estate:true,roll,watch:step,plan,countermarch});
  const period=45*30;
  const distance=(u,x,z)=>Math.hypot(u.x-x,u.z-z);
  function send(i,route){
    const units=game.inPlay(i);
    if(!game.wings[i]?.friendly||!units.length)return false;
    return [...route].every((k,j)=>{
      const v=game.sites[k];
      return game.command(units.map(u=>u.id),v.x,v.z,'MOVE',j!==0);
    });
  }
  function plan(which){
    if(s.tick||game.orders.length||game.result||!['stand','guard','wheel'].includes(which))return false;
    const stand=which==='stand';
    send(0,stand?'A':'B');send(1,stand?'D':'BCD');send(3,'CD');
    send(5,'CD');send(4,which==='guard'?'B':'CD');
    game.opening=which;return true;
  }
  function countermarch(withReserve){
    if(!game.recall||game.result||game.backAt===s.tick&&game.orders.length>=game.backOrders)return false;
    let moved=send(0,'A');
    if(send(5,'A'))moved=true;
    if(withReserve&&send(4,'A'))moved=true;
    if(moved){game.backAt=s.tick;game.backOrders=game.orders.length}
    return moved;
  }
  function roll(){
    if(column.some(a=>!a.end))throw Error('Unsettled recovery column');
    const tractors=column.map(({call,u,state,sent=0,end})=>({call,state,sent,end,hp:u.hp,maxHp:u.maxHp,type:u.typeId}));
    const disabled=tractors.filter(r=>r.state!=='Clear').length;
    return {tractors,disabled};
  }
  function end(a,state){
    a.state=state;a.end=s.tick;
    if(state==='Clear'||state==='Taken')s.units=s.units.filter(u=>u!==a.u);
    announce(a.call+' · '+({Clear:'under the ramp. It can reach the pass.',Taken:'captured by the switchboard crew.',
      Hit:'broken down. The driver has left it.'})[state]);
  }
  function launch(a){
    a.state='Moving';a.sent=s.tick;
    const path=a.i===0?ramp.slice(2):ramp;
    for(const [j,[x,z]] of path.entries())queued.push({...op([a.u.id],{x,z},'MOVE','severia'),queue:!!j});
    announce(a.call+' running for the service ramp.');
  }
  function step(){
    // The east watch raises the alarm when someone enters its ground, or
    // when the first bomb lands among the sheds. Fire in A is too far away.
    if(!game.alarm&&(
      game.blue().some(u=>distance(u,406,-413)<305)||
      s.events.some(e=>e.type==='EXPLOSION'&&distance(e,406,-413)<330)||
      column.some(a=>a.u.hp<a.u.maxHp||a.u.immobilized||!a.u.alive)
    ))game.alarm=s.tick;
    for(const a of column){
      if(a.end)continue;
      const {u}=a;
      if(!u.alive||u.crewOut||u.immobilized||u.moraleState==='Routed'){end(a,'Hit');continue}
      if(a.sent&&distance(u,...ramp.at(-1))<=12){end(a,'Clear');continue}
      if(!a.sent&&game.recall){end(a,'Taken');continue}
      if(!a.sent&&game.alarm&&s.tick>=game.alarm+period*a.i)launch(a);
    }
    const next=column.find(a=>!a.end&&!a.sent);
    game.nextTruck=game.alarm&&next?game.alarm+period*next.i:0;
    game.openRoad=column.some(a=>!a.end);
  }
}

// Validate the three serials before choosing a surviving tow vehicle for 07.
export function receive(game,entry,tractor){
  if(!entry.tractors)return;
  const rows=entry.tractors;
  if(rows.length!==3||rows.some((r,i)=>r.call!==engines[i][0]||!['Hit','Taken','Clear'].includes(r.state)||
      r.type!==tractor.typeId||r.maxHp!==tractor.maxHp||r.hp>r.maxHp||!Number.isFinite(r.hp)||
      (r.state==='Clear'&&!(r.hp>0&&r.sent>0&&r.end>r.sent))))throw Error('Invalid Veyra return');
  const teams=rows.filter(r=>r.state==='Clear');
  if(3-teams.length!==game.disabled)throw Error('Veyra count disagrees with station');
  game.tractors=structuredClone(rows);
  if(teams.length>=2){
    const r=teams[0];
    tractor.hp=r.hp;tractor.call=r.call;tractor.name=r.call+' · Recovery tractor';
  }
}
