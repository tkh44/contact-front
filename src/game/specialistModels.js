// Primitive lists for the shared, single-draw infantry kit cache.
// Soldier-local axes are +Z forward, +Y up. The tripod sits on the root,
// independent of the breathing clip and the sight operator's shoulder.
const halfPi = Math.PI / 2;

export function missileTripod(p) {
  const x = -.31, z = .56, y = 1.08;
  const green = p.east ? 0x57674c : 0x87805b;
  const rubber = 0x202420, alloy = 0xa29779, bore = 0x0b100f;
  const parts = [
    ['tube', green,x,y,z,.228,1.39,.228,halfPi],
    ['tube', rubber,x,y,z+.729,.268,.085,.268,halfPi],
    ['tube', bore,x,y,z+.774,.202,.008,.202,halfPi],
    ['taper', rubber,x,y,z-.73,.281,.127,.281, -halfPi],
    ['tube', bore,x,y,z-.795,.21,.01,.21,halfPi],
    ['tube', p.tape,x,y,z+.526,.235,.067,.235,halfPi],
    ['tube', p.gunMetal,x,.72,z,.132,.29,.132],
    ['tube', alloy,x,.818,z,.153,.042,.153],
    ['box', p.webbing,x,.925,z,.312,.154,.32],
    ['tube', p.gunSteel,x,.93,z,.13,.414,.13,0,0,halfPi],
    ['box', p.packTrim,x+.189,1.026,z-.026,.19,.203,.373],
    ['box', green,x+.189,1.035,z-.032,.20,.153,.348],
    ['tube', rubber,x+.19,1.05,z+.178,.132,.169,.132,halfPi],
    ['tube', p.lens,x+.19,1.05,z+.265,.097,.008,.097,halfPi],
    ['tube', rubber,x+.19,1.05,z-.251,.101,.126,.101,halfPi],
    ['box', p.gunMetal,-.086,.901,.293,.056,.191,.072,-.16],
    ['box', p.gunMetal,-.012,.919,.44,.055,.18,.064,.18],
    ['box', green,-.091,.99,.414,.22,.067,.29],
    ['tube', p.webbing,x,.667,z,.25,.123,.25],
  ];
  for (const dz of [-.585,-.27,.165,.239,.615]) {
    parts.push(['tube',p.packTrim,x,y,z+dz,.251,.04,.251,halfPi],
      ['box',alloy,x-.118,y,z+dz,.024,.063,.053]);
  }
  if (p.east) {
    parts.push(['box',green,x-.156,.994,z,.145,.183,.43],
      ['tube',rubber,x-.155,1.04,z+.21,.11,.096,.11,halfPi],
      ['tube',p.lens,x-.155,1.04,z+.261,.078,.011,.078,halfPi]);
  } else {
    parts.push(['box',green,x+.189,1.16,z,.159,.092,.29],
      ['box',p.lens,x+.189,1.163,z+.146,.112,.05,.013]);
  }
  for(let i=0;i<3;i++) {
    const yaw = i * Math.PI * 2/3;
    const dx=.563*Math.sin(yaw), dz=.563*Math.cos(yaw);
    // Slightly splayed legs with sliding sleeves and broad mud shoes.
    for(const [t,span,d,paint] of [[.5,1,.052,p.gunSteel],[.29,.56,.077,green],[.59,.065,.092,rubber]]) {
      parts.push(['tube',paint,x+dx*t,.68-.642*t,z+dz*t,d,.854*span,d,-.72,yaw]);
    }
    parts.push(['box',rubber,x+dx,.033,z+dz,.149,.064,.164,0,yaw]);
  }
  return parts;
}

export function foldingStand(p) {
  const parts = [];
  for (let i=-1; i<=1; i++) {
    parts.push(['tube',p.gunSteel,i*.071,-.13,-.255,.055,.743,.055],
      ['tube',p.webbing,i*.071,.078,-.255,.068,.366,.068],
      ['box',p.packTrim,i*.071,-.508,-.255,.072,.05,.086]);
  }
  parts.push(['box',p.pack,0,.21,-.244,.248,.162,.157],
    ['box',p.tape,0,-.19,-.259,.227,.048,.084]);
  return parts;
}

export function mortarRound(p, medium) {
  const d = medium ? .098 : .079;
  const parts = [
    ['tube', p.gunSteel,0,0,-.009,d*.47,.18,d*.47,halfPi],
    ['taper', p.webbing,0,0,.095,d,.089,d,-halfPi],
    ['tube', p.pack,0,0,.202,d,.135,d,halfPi],
    ['tube', p.hazard,0,0,.231,d*1.048,.026,d*1.048,halfPi],
    ['taper', p.pack,0,0,.296,d,.075,d,halfPi],
    ['tube', 0xaea791,0,0,.344,.035,.042,.035,halfPi],
  ];
  for(let i=0;i<3;i++) parts.push(['box',p.gunSteel,0,0,-.063,.011,d,.088,0,0,i*Math.PI/3]);
  return parts;
}

// A radio or ammunition carrier still has a personal weapon. Distinguish the
// load from the leader's large command pack and the gunner's linked belt.
export function assistantPack(p, kind) {
  const parts = [
    ['box',p.pack,0,-.147,-.184,.3,.34,.155],
    ['box',p.webbing,0,.01,-.184,.316,.054,.17],
    ['box',p.packTrim,0,-.155,-.264,.312,.035,.02]
  ];
  if (kind==='ammo') {
    for (const s of [-1,1]) parts.push(['box',p.webbing,0,-.17+s*.09,-.302,.285,.141,.092],
      ['box',p.gunSteel,0,-.115+s*.09,-.306,.292,.022,.098],
      ['box',p.brass,0,-.139+s*.09,-.358,.045,.042,.011]);
  } else if (kind==='drone') {
    parts.push(['box',p.gunMetal,0,-.126,-.291,.35,.41,.116],
      ['box',p.webbing,0,-.126,-.35,.331,.38,.013],
      ['box',p.tape,0,-.13,-.36,.255,.031,.015]);
    for (const s of [-1,1]) parts.push(['box',p.packTrim,s*.107,-.126,-.37,.026,.4,.026]);
  } else {
    parts.push(['box',p.gunMetal,.019,-.061,-.254,.221,.274,.123],
      ['tube',p.gunSteel,.098,.081,-.254,.027,.085,.027],
      ['tube',0x1a1c18,.099,.438,-.257,.012,.688,.012],
      ['tube',p.gunSteel,-.074,.263,-.257,.017,.434,.017,0,0,.08]);
  }
  return parts;
}
