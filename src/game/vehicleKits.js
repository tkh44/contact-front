// Local metres, +Z forward. These tuples are baked into the existing single
// stores draw per vehicle. Turret fittings use the turret's own pivot.
const steel=0x393d34, iron=0x222722, rim=0x79786a, cross=Math.PI/2;

export function sensorParts(faction) {
  const south=faction==='orelia', paint=south?0x73724f:0x455341;
  const stripe=south?0xe9b544:0xc85342;
  // Keep the mast outside the cannon's swept circle, including at full traverse.
  const x=south?.55:-.55, z=-3.08, y=south?3.59:3.42;
  const parts=[
    ['box',steel,x,1.99,z,.67,.19,.68],
    ['box',paint,x,2.10,z,.58,.11,.59],
    ['tube',iron,x,2.19,z,.42,.12,.42],
    ['tube',paint,x,2.50,z,.23,.60,.23],
    ['tube',steel,x,2.77,z,.29,.09,.29],
    ['tube',rim,x,(2.8+y)/2,z,.128,y-2.8,.128],
    ['tube',iron,x,y-.26,z,.23,.08,.23],
    ['tube',paint,x,y-.215,z,.36,.08,.36],
    ['box',steel,x,y-.16,z,.71,.07,.195],
    // Exposed return cable held in two saddles on the back of the mast.
    ['tube',iron,x,y/2+1.04,z-.168,.036,y-2.4,.036],
    ['box',steel,x,2.77,z-.109,.065,.061,.186],
    ['box',steel,x,y-.20,z-.115,.062,.051,.193],
  ];
  for (const s of [-1,1]) {
    parts.push(['box',paint,x+s*.32,y+.015,z,.055,.35,.185],
      ['tube',iron,x+s*.35,y+.05,z,.143,.032,.143,0,0,cross],
      ['tube',rim,x+s*.37,y+.05,z,.081,.018,.081,0,0,cross],
      ['box',steel,x+s*.20,2.30,z,.06,.419,.13,0,0,s*.46]);
  }
  // A gimbal drum with a hooded primary optic and a recessed auxiliary eye.
  parts.push(['tube',paint,x,y+.05,z,.40,.604,.40,0,0,cross],
    ['box',iron,x,y+.068,z+.135,.53,.245,.138],
    ['box',paint,x,y+.218,z+.116,.594,.046,.38],
    ['box',stripe,x,y+.245,z+.021,.55,.018,.102]);
  for(const s of [-1,1]){
    const r=s<0?.196:.127;
    parts.push(['tube',steel,x+s*.124,y+.067,z+.212,r,.077,r,cross],
      ['tube',iron,x+s*.124,y+.067,z+.254,r*.87,.024,r*.87,cross],
      ['tube',south?0x497b83:0x60465b,x+s*.124,y+.067,z+.269,r*.66,.012,r*.66,cross],
      ['tube',0xbad9d3,x+s*.124-.018,y+.085,z+.277,.029,.006,.029,cross]);
  }
  // Shallow louvred processing case with grab handles and a shock-mounted whip.
  const cx=-x;
  parts.push(['box',iron,cx,1.994,-2.24,.71,.09,1.08],
    ['box',paint,cx,2.055,-2.24,.64,.125,1.02],
    ['box',steel,cx,2.131,-2.24,.68,.045,1.05],
    ['box',paint,cx,2.162,-2.24,.625,.028,.974],
    ['tube',steel,cx,2.26,-2.67,.105,.19,.105],
    ['tube',iron,cx,2.90,-2.67,.021,1.14,.021]);
  for(let i=0;i<6;i++)parts.push(['box',iron,cx,2.182,-2.36+i*.082,.44,.018,.037]);
  for(const s of [-1,1])parts.push(['box',rim,cx+s*.24,2.178,-2.24,.025,.026,.89]);
  return parts;
}

export function chassisParts(type,faction,recon) {
  const south=faction==='orelia', olive=south?0x716e4c:0x404e3e;
  const parts=[];
  if(type==='cavalry'){
    // Light truck roll-cage windbreak vs open patrol frame with recovery boards.
    if(!south){
      parts.push(['box',0x565d42,0,1.991,.382,1.76,.046,.93],
        ['box',iron,0,1.975,.849,1.81,.066,.051]);
      for(const s of [-1,1])parts.push(['box',steel,s*.87,1.942,.39,.061,.125,.96],
        ['box',0x787557,s*.65,2.021,.382,.052,.023,.92]);
    } else for(const s of [-1,1]){
      parts.push(['box',steel,s*1.108,.833,-.23,.072,.207,1.14],
        ['box',0x9a7442,s*1.15,.842,-.23,.033,.168,1.10]);
      for(let i=0;i<7;i++)parts.push(['box',iron,s*1.17,.842,-.65+.14*i,.017,.096,.048]);
    }
  } else if(!south && (type==='ifv'||type==='tank')) {
    // Severian stand-off panels alternate hard faces with recessed joints.
    const heavy=type==='tank', n=heavy?7:6, dx=heavy?1.923:1.616, y=heavy?1.056:.966;
    for(const s of [-1,1])for(let i=0;i<n;i++){
      const z=(i-(n-1)/2)*.823, h=(i===0||i===n-1)?.53:.71;
      parts.push(['box',iron,s*(dx-.103),y,z,.207,h-.09,.802],
        ['box',i%3?olive:0x4c5948,s*dx,y,z,.109,h,.776,0,0,-s*.104],
        ['box',steel,s*dx,y+h*.5,z,.156,.045,.79],
        ['box',0x2b312c,s*(dx-.039),y-h*.5,z,.039,.101,.74]);
      for(const end of [-1,1])parts.push(['box',rim,s*(dx+.084),y+h*.32,z+end*.244,.043,.055,.076]);
    }
  } else if(type==='btr' && recon){
    // Paired stowage cages above the rear wheel arches leave the doors free.
    for(const s of [-1,1]){
      parts.push(['box',steel,1.431*s,1.283,-2.294,.44,.078,1.652]);
      for(let i=0;i<3;i++){
        const z=-2.816+.512*i;
        parts.push(['box',i===1?0x646143:olive,1.453*s,1.453,z,.292,.293,.46],
          ['box',iron,1.453*s,1.461,z,.31,.303,.058]);
      }
      for(const y of [1.37,1.554])parts.push(['box',steel,1.642*s,y,-2.294,.04,.04,1.64]);
      for(const z of [-3.094,-2.294,-1.494])parts.push(['box',rim,1.642*s,1.42,z,.044,.34,.039],
        ['box',steel,1.432*s,1.551,z,.44,.044,.039]);
    }
  }
  return parts;
}

export function bustleParts() {
  const parts=[];
  for(const s of [-1,1]){
    // Two banks of spare links, lashed to the outside of the turret basket.
    parts.push(['box',steel,.79*s,.52,-2.283,.836,.385,.106]);
    for (const dir of [-1,1]) {
      parts.push(['box',iron,.79*s,.52+dir*.166,-2.218,.85,.033,.039],
        ['box',rim,.79*s+dir*.334,.52,-2.213,.047,.39,.034]);
    }
    for(let i=0;i<5;i++){
      const x=s*(.457+i*.166);
      parts.push(['box',0x484c40,x,.52,-2.224,.14,.268,.03],
        ['box',iron,x,.52,-2.204,.049,.193,.018],
        ['box',rim,x,.622,-2.204,.093,.024,.019],
        ['box',0x515144,x,.545,-2.363,.143,.342,.077],
        ['box',iron,x,.542,-2.41,.083,.211,.04],
        ['box',rim,x,.683,-2.416,.148,.033,.024]);
    }
  }
  return parts;
}
