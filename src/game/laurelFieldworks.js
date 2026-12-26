// Local X follows the parapet. The gaps face different approaches so a patrol
// can get through each post without entering or storming a building.
export const fieldPosts = [
  ['Timber relay', -302, -124, -.18, 'relay'],
  ['Switchback aid post', -12, -99, .32, 'aid'],
  ['Highline battery', 182, -201, -.27, 'battery'],
  ['Mynatt supply dump', 42, 144, .48, 'depot'],
  ['Lodge picket', 355, -70, -.42, 'picket']
].map(([name, x, z, yaw, role]) => Object.freeze({name, x, z, yaw, role}));

export function postPoint(site, u, v) {
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
  return {x:site.x+c*u-s*v, z:site.z+s*u+c*v};
}

export const postCover = fieldPosts.flatMap(site => {
  const sides = [
    ['gabion', -9,-5,1], ['gabion', -9,0,1],
    ['gabion', -5.9,-8,0], ['gabion', -.9,-8,0],
    ['sandbags',-5,7,0], ['crates',3,-3,0]
  ];
  if (site.role === 'battery' || site.role === 'depot') {
    sides.push(['gabion',9,4,1],['gabion',9,-1,1],['sandbags',3,8,0]);
  } else if (site.role === 'relay') {
    sides.push(['sandbags',6,5,1],['gabion',4.1,-8,0]);
  } else {
    sides.push(['gabion',9,-4,1],['sandbags',5,6,0]);
  }
  return sides.map(([kind,u,v,vertical]) => {
    const {x,z} = postPoint(site,u,v);
    return [kind,x,z,-site.yaw-vertical*Math.PI/2];
  });
});

// Traverses divide the long runs into short bays. Leave intervals between
// positions for crossfire and for flanking through the folds of the valley.
export const fightingLines = [
  ['Timber spur', -231,-93,32,-.34],
  ['Ridge approach', -16,-179,21,.18],
  ['North shelf', 110,-213,28,-.03],
  ['Creek approach', -119,-60,24,-.92],
  ['Signal trench', 16,-91,31,1.29],
  ['West bank', -41,75,30,-.15],
  ['East abutment', 110,-105,29,-.61],
  ['Reverse slope', 183,-128,31,.18],
  ['Ford stop line', 55,94,26,-.61],
  ['Mynatt reserve', -36,156,36,-.13],
  ['Knob communications', 181,70,27,.14],
  ['Lodge apron', 234,59,23,-.16],
  ['Last traverse', 316,-61,21,1.36]
].map(([name,x,z,rx,yaw]) => ({kind:'trench',name,x,z,rx,yaw,rz:1.65,cover:.78,bays:true}));

// Shell strings are authored coordinates so routes remain stable across saves.
export const barrage = [
  // Ranging shots along the timber spur
  [-350,-145,4.3], [-342,-133,2.7], [-326,-110,2.8], [-303,-103,3.7], [-268,-105,3.7], [-251,-108,2.8], [-240,-101,2.7], [-208,-68,3.7],
  // Highline gun line
  [-115,-189,4.1], [-89,-198,3.3], [-70,-187,4.4], [-36,-168,5.4], [-1,-189,2.9],
  // Fire across the overlook
  [34,-230,3.4], [52,-213,4.1], [70,-231,5.2], [95,-229,3.3], [105,-198,4.9], [143,-199,5], [151,-217,3.5], [187,-186,2.9], [205,-192,2.8], [225,-202,3.3],
  // Under the ascent
  [-183,-70,5.3], [-174,-56,2.7], [-139,-49,3], [-130,-68,2.7], [-113,-47,2.7], [-112,-34,2.8], [-93,-45,4.9], [-69,-33,5.2], [-54,-43,2.8], [-41,-27,3.2],
  // Gatehouse approach
  [-150,32,5], [-138,47,2.7], [-108,32,3.8], [-92,32,2.8], [-83,49,2.9], [-60,47,3], [-31,63,3], [-5,64,2.7],
  // From the switchback to the near bank
  [-86,-104,4.5], [-54,-112,3.1], [-58,-95,3.3], [-25,-87,2.9], [-21,-64,4.8], [-3,-50,2.7], [26,-38,3.4],
  // River bend
  [77,-95,3.8], [93,-105,3.5], [119,-96,4.1], [135,-104,3.1], [159,-112,2.7], [175,-108,3.1], [190,-118,3.1], [207,-113,3.8],
  // South bridgehead
  [72,53,3.3], [102,61,2.7], [124,63,4.3], [134,49,4], [148,44,2.8], [181,57,3], [203,61,3], [222,37,3.2], [238,35,4.8], [269,33,3.7],
  // Mynatt crossing
  [-120,167,4], [-105,163,3.7], [-91,158,2.9], [-61,148,2.7], [-44,147,2.7], [-29,138,3.7], [-9,130,5], [11,142,3.8], [30,122,2.7], [44,112,2.7], [55,119,3.6],
  // Flank below East Knob
  [-63,174,4.8], [-39,175,2.7], [-7,176,3.6], [11,165,5.6], [41,173,2.9], [65,177,3.4], [80,154,3.4], [92,167,3.9], [180,164,4.4],
  // Ranger station
  [305,-70,2.8], [329,-81,4.4], [364,-57,2.7], [379,-64,3.3], [400,-64,3.9], [417,-33,2.7],
  // Back road
  [282,170,3.2], [314,150,4.5], [335,145,4.3], [341,119,5.5], [371,109,3.1], [393,120,3.6], [414,100,2.7],
].map(([x,z,rx],i) => ({
  kind:'crater', x,z,rx, rz:rx*(.79+i%4*.046), yaw:(i*2.4)%Math.PI, cover:.60
}));

// Open enclosures share the order/reservation system with houses but never
// enter the 32-bit solid-building mask. Every match owns its occupancy lists.
export function createFieldPosts() {
  return fieldPosts.map(site => ({
    ...site, id:'fob_'+site.role, kind:'fob', rotY:site.yaw, width:20, depth:18,
    height:3.2, stories:0, passable:true, garrisonable:true, state:'intact',
    cover:.73, garrisonIds:[]
  }));
}

// Locally authored parapet stations. Keep the central lane, guy wires, mast,
// supply fly and entrances clear. Alternate stations between two teams before
// ranking them by watch bearing so independently turning squads never overlap.
export function postSlots(site, yaw, count, unitId) {
  const posts = [
    ...[-6.35,-4.56,-2.77,-.98,.81,2.35].map(v=>[-7.55,v]),
    ...[-5.05,-3.29,-1.53,.23,1.99].map(u=>[u,-6.67]),
    [-6,5.59],[-4.15,5.59]
  ];
  if (site.role==='relay') posts.push([3.76,-6.67],[5.53,-6.67],[4.69,4.15],[4.69,5.96]);
  else if (site.role==='battery'||site.role==='depot')
    posts.push([7.52,-2.77],[7.52,-.92],[7.52,.93],[7.52,2.78],[7.52,4.63],[2,6.6],[3.86,6.6]);
  else posts.push([7.52,-5.15],[7.52,-3.43],[7.52,-1.71],[3.98,4.61],[5.91,4.61]);
  // Relief positions behind the west bank and south bags, clear of the
  // mast wires, stretcher bay, ammunition fly and central route through camp.
  posts.push([-5.73,-3.68],[-1.47,-4.56],[-5.73,1.64],[-5.03,3.67],
    [-3.21,3.67],[-1.55,5.58],[.25,5.58]);
  const row = site.garrisonIds.indexOf(unitId);
  const paired=site.garrisonIds.length>1 && row>=0;
  const a=yaw+site.yaw, dx=Math.sin(a), dz=Math.cos(a);
  const pool=posts.filter((_,i)=>!paired || i%2===row)
    .sort(([x,z],[u,v])=>(u-x)*dx+(v-z)*dz);
  return pool.slice(0,count).map(([u,v])=>({...postPoint(site,u,v),coverQuality:'high'}));
}
