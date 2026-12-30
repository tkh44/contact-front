// Only named, surviving people and vehicles may return. Recreate each unit
// from its own definition before applying the prior battle's health.
export function service(u,r,{resupply=false}={}){
  if(!r||r.call!==u.call||r.type!==u.typeId||r.maxHp!==u.maxHp||
     r.members.length!==u.soldiers.length)throw Error('Incompatible service roll for '+u.call);
  if(!r.alive){u.alive=false;return}
  u.hp=r.hp;u.aliveCount=r.count;
  if(!resupply){u.ammo=r.ammo;u.rockets=r.rockets}
  u.soldiers.forEach((a,i)=>{a.alive=r.members[i].alive;a.hp=r.members[i].hp});
}
export function personnel(u){
  return {call:u.call,type:u.typeId,alive:u.alive&&!u.crewOut&&u.moraleState!=='Routed',
    hp:u.hp,maxHp:u.maxHp,count:u.aliveCount,ammo:u.ammo,rockets:u.rockets,
    members:u.soldiers.map(m=>({alive:m.alive,hp:m.hp}))};
}
