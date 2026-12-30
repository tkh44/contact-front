// First 18 names also occupy the trunk road home in Last Post. The two
// specialist attachments are released to district command after this attack.
export const march=[
  ['Gate','tank rifle rifle support',-236,12],
  ['Highline','rifle rifle ifv engineer',-234,-228],
  ['Mynatt','breach support ifv rifle',-244,221],
  ['Reserve','scout rifle engineer tank rifle command',-332,12],
  ['Attached','atgm mortar_medium',-369,51],
  ['Town','scout cavalry'],['Arch','support rifle at_gun'],
  ['Ridges','atgm support'],['Citadel','rifle command mortar_medium'],
  ['Second gun','at_gun',331,23],['Tractor','recon',349,24],
  ['Relief','ifv rifle rifle',412,60]
];
const calls='Bison Reed Wren Kiln Sable Tern Otter Ash Fox Martin Badger Flint Pipit Swift Elm Ox Dove Heath Post Crane'.split(' ');
export function pass(game,{entry,all,move,op,place,announce,set,finish,free}){
  const {s,sites,wings,queued}=game;
  for(const [id,name,x,z] of [['Y','Y bridge',281,-63],['M','Mynatt',222,176],['G','Gun line',169,-10]]){
    sites[id]={id,name,x,z,radius:24};
  }
  for(const [i,name] of ['River Inn','Highline','Arch','Shoulder','Citadel'].entries())s.vls[i].name=name;
  const by=i=>wings[i].ids.map(id=>all.find(u=>u.id===id));
  const gun=by(9)[0],tractor=by(10)[0];
  const lodge=s.buildings.find(b=>b.id==='visitor_lodge_hq');
  const disabled=entry.disabled??1;
  const support=entry.support??'mortar';
  if(![0,1,2,3].includes(disabled)||!['breach','mortar'].includes(support))throw Error('Unknown field order');
  const force=game.blue();
  force.forEach((u,i)=>{u.call=calls[i];u.name=u.call+' · '+u.shortName});
  for(const u of s.units.filter(u=>u.faction==='severia')){u.holdFire=false;u.isReserve=false}
  Object.assign(tractor,{holdFire:true,ammo:0,rockets:0,name:'Recovery tractor'});
  place(s,by(7)[0],155,-170);
  const tow=disabled>=2?'static':'waiting';
  if(tow==='static'){
    s.units=s.units.filter(u=>u!==tractor);
    place(s,gun,412,-57);
  }
  Object.assign(game,{passAssault:true,disabled,support,lodge,tow,gun,tractor,damage});
  Object.assign(s.factions.orelia.offmap,{he:2,smoke:4});
  set(0,'Guard Arch and Citadel together for 45s','AC','“Keep the masonry.” The arch is our way home at dawn. The lodge will take the wounded.');
  game.plot=axis=>{
    if(!['road','wings'].includes(axis)||s.tick||queued.length)return false;
    const routes=axis==='road'?['A','A','SC','AGC','B']:['A','HYC','MC','AGC','B'];
    for(const [i,route] of routes.entries()){
      if(i===4&&support==='breach'){
        const [post,crane]=by(i);
        if(!game.command([post.id],sites.B.x,sites.B.z)||
           !game.command([crane.id],sites.A.x,sites.A.z))throw Error('Attachment cannot deploy');
        continue;
      }
      for(const [j,k] of [...route].entries()){
        const v=sites[k];
        if(!game.command(wings[i].ids,v.x,v.z,'MOVE',j!==0))throw Error('Impassable order '+k);
      }
    }
    return game.command(force.map(u=>u.id),169,-10,'BOMB')&&
      game.command(force.map(u=>u.id),-40,6,'SMOKE');
  };
  function damage(){
    const roll=force.slice(0,18).map(u=>({
      call:u.call,type:u.typeId,alive:u.alive&&!u.crewOut&&u.moraleState!=='Routed',
      hp:u.hp,maxHp:u.maxHp,count:u.aliveCount,ammo:u.ammo,rockets:u.rockets,
      members:u.soldiers.map(m=>({alive:m.alive,hp:m.hp}))
    }));
    return structuredClone({roll,posts:s.fieldPosts,buildings:s.buildings,craters:s.craters,
      lodge:lodge.hp>=lodge.maxHp*.5,shortfall:all.filter(u=>u.faction==='severia'&&!u.isVehicle&&!u.alive).length});
  }
  function towStep(){
    if(game.tow==='static'||game.tow==='in place'||game.tow==='lost')return;
    if(!gun.alive||gun.abandoned||gun.moraleState==='Routed'){
      game.tow='lost';announce('The second crew has left the gun.');return;
    }
    if(game.tow==='waiting'){
      if(!tractor.alive||tractor.immobilized){game.tow='static';return}
      if(!game.contact||(disabled===1&&!game.crossing))return;
      s.units=s.units.filter(u=>u!==gun);
      game.tow='moving';game.hitch=s.tick;
      announce('Engine below the lodge. A second gun is coming west on the carriage road.');
      for(const [i,[x,z]] of [[292,14],[155,12],[61,6],[26,6],[-12,6]].entries()){
        queued.push({...op([tractor.id],{x,z},'MOVE','severia'),queue:!!i});
      }
      return;
    }
    const stopped=!tractor.alive||tractor.immobilized;
    if(!stopped&&tractor.x>0&&tractor.waypoints.length){
      if(!game.convoyAt&&tractor.x<320)game.convoyAt=s.tick;
      return;
    }
    if(stopped){
      game.tow='lost';announce('The tractor is down. The second gun never unlimbered.');return;
    }
    if(!free(s,tractor.x,tractor.z,gun,1))return;
    game.tow='in place';game.unhitched=s.tick;
    place(s,gun,tractor.x,tractor.z);s.units.push(gun);
    queued.push(op([tractor.id],{x:323,z:20},'MOVE','severia'));
    announce('Wheels chocked. The second gun has opened up.');
  }
  function step(){
    const friends=game.blue();
    if(!friends.length)return finish(false,'The column has broken. The mountain road stays shut.');
    if(!game.contact&&s.events.some(e=>['TRACER','EXPLOSION','UNIT_KILLED'].includes(e.type))){
      game.contact=s.tick;announce('First shots at the pass. Watch the carriage road.');
    }
    if(!game.crossing&&friends.some(u=>Math.hypot(u.x-44,u.z-6)<36)){
      game.crossing=s.tick;announce('Stone bridge in sight. Get a guard under the arch.');
    }
    towStep();
    if(!game.response&&(game.held('A')||game.held('H')||game.held('S')||game.held('C'))){
      game.response=s.tick;move(11,game.held('C')?'Y':'G','MOVE');
      announce('The reserve is leaving camp. Watch the shoulder above the river.');
    }
    if(!game.breach&&game.held('A')){
      game.breach=s.tick;announce('The arch is clear. Leave a guard there and go east.');
    }
    if(!game.warning&&lodge.hp<lodge.maxHp*.5){
      game.warning=true;announce('The lodge has lost its roof. The waiting room under the platform is still safe.');
    }
    if(game.held('A')&&game.held('C'))game.counter++;
    else{
      if(game.counter>=90)announce('A guard has lost contact. Rally on both flags.');
      game.counter=0;
    }
    if(game.counter>=1350){
      game.dawn=damage();
      finish(true,game.dawn.lodge?'Ada turns at the flagpole. The lodge can take the wounded.':'Back the bus in by hand. The platform is still safe.');
    }
  }
  return {step,send:()=>false};
}
