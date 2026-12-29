// One unit of small-arms ammunition is the burst already counted by the HUD.
// Rockets, shells and missiles remain crew-served. Gun crews carry personal
// ammunition for their guard separately from the weapon's magazine.
export function issueBursts(u) {
  if (u.isVehicle || !u.soldiers.length) return;
  u.burstStore=u.guardAmmo!=null ? 'guardAmmo' : 'ammo';
  u.burstsShared=0;
  redistribute(u);
}

export function redistribute(u) {
  if (!u.burstStore) return;
  let left=u[u.burstStore];
  let hands=u.soldiers.reduce((n,s)=>n+Number(s.alive),0);
  for (const s of u.soldiers) {
    s.bursts=s.alive ? Math.ceil(left/hands--) : 0;
    left-=s.bursts;
  }
}

// Prioritize the designated gunner. A spotter or rifleman passes up to
// four bursts from the largest remaining pouch, including the last one.
export function spendBurst(u,shooter) {
  if (!shooter.bursts) {
    const donor=u.soldiers.reduce((best,s)=>s.alive && s.bursts>(best?.bursts||0) ? s : best,null);
    if (!donor) return false;
    const transfer=Math.min(4,Math.ceil(donor.bursts/2));
    donor.bursts-=transfer;
    shooter.bursts+=transfer;
    u.burstsShared+=transfer;
  }
  shooter.bursts--;
  u[u.burstStore]--;
  return true;
}

export function burstBreakdown(u) {
  return u.soldiers.filter(s=>s.alive).map(s=>s.role+' '+s.bursts).join(' · ')+
    (u.burstsShared ? ' · '+u.burstsShared+' passed to teammates' : '');
}
