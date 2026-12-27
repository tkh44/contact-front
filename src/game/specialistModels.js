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
  const parts = [
    ['tube',p.gunMetal,0,.184,-.255,.126,.304,.126,0,0,halfPi],
    ['tube',p.packTrim,0,.237,-.255,.169,.065,.169],
    ['tube',p.webbing,0,.277,-.255,.201,.026,.201],
    ['tube',p.gunMetal,0,.299,-.255,.09,.028,.09],
    ['box',p.packTrim,0,-.19,-.255,.261,.066,.116],
    ['box',p.tape,0,-.19,-.316,.161,.042,.011],
    ['box',p.gunMetal,.095,-.19,-.323,.053,.052,.024]
  ];
  for (let i=-1; i<=1; i++) {
    const x=i*.082;
    parts.push(['tube',p.gunSteel,x,-.144,-.255,.047,.68,.047],
      ['tube',p.webbing,x,-.012,-.255,.066,.315,.066],
      ['tube',p.gunMetal,x,-.105,-.255,.073,.034,.073],
      ['tube',p.packTrim,x,-.426,-.255,.063,.065,.063],
      ['box',p.gunSteel,x,-.486,-.255,.072,.034,.128,i*.25],
      ['tube',p.pack,x,.169,-.255,.108,.064,.108,0,0,halfPi]);
  }
  for (const side of [-1,1]) {
    parts.push(['tube',p.webbing,side*.149,.184,-.255,.091,.039,.091,0,0,halfPi],
      ['tube',0xb0aa92,side*.171,.184,-.255,.05,.019,.05,0,0,halfPi]);
  }
  parts.push(['tube',p.gunMetal,.14,.249,-.255,.032,.158,.032,0,0,halfPi],
    ['tube',p.packTrim,.208,.209,-.255,.047,.106,.047]);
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
    // Both web straps wrap over the lid and return around the bottom.
    for (const side of [-1,1]) parts.push(
      ['box',p.packTrim,side*.094,-.149,-.101,.027,.333,.022],
      ['box',p.webbing,side*.094,.026,-.219,.034,.033,.26],
      ['box',p.packTrim,side*.094,-.321,-.219,.03,.019,.26],
      ['box',p.brass,side*.094,-.075,-.083,.044,.051,.017],
      ['box',p.packTrim,side*.094,-.075,-.071,.026,.023,.01],
      ['tube',p.packTrim,side*.177,-.154,-.223,.084,.292,.084],
      ['tube',p.webbing,side*.177,-.019,-.223,.093,.055,.093],
      ['box',p.packTrim,side*.098,-.169,-.357,.021,.351,.016],
      ['box',p.tape,side*.098,-.075,-.369,.023,.048,.01]);
  } else if (kind==='drone') {
    parts.push(['box',p.gunMetal,0,-.126,-.291,.35,.41,.116],
      ['box',p.webbing,0,-.126,-.35,.331,.38,.013],
      ['box',p.tape,0,-.13,-.36,.255,.031,.015]);
    // Folded quadrotor on the hard case. The four exposed rotor hubs give
    // the operator a different top silhouette from a radio or rifle pack.
    for (const s of [-1,1]) {
      parts.push(['box',p.packTrim,s*.107,-.126,-.37,.026,.4,.026],
        ['box',p.gunMetal,0,-.122,-.395,.43,.037,.039,0,0,s*.79]);
      for (const end of [-1,1]) {
        const x=s*.15, y=-.122+end*.152;
        parts.push(['tube',p.packTrim,x,y,-.418,.073,.061,.073,halfPi],
          ['box',p.gunSteel,x,y,-.454,.036,.171,.013,0,0,s*.25],
          ['tube',p.tape,x,y,-.466,.032,.018,.032,halfPi]);
      }
    }
    parts.push(['box',p.webbing,0,-.122,-.431,.109,.216,.066],
      ['tube',p.gunMetal,0,-.009,-.435,.078,.068,.078],
      ['tube',p.lens,0,.03,-.435,.052,.016,.052]);
  } else {
    parts.push(['box',p.gunMetal,.019,-.061,-.254,.221,.274,.123],
      ['box',p.webbing,.019,-.099,-.32,.193,.146,.018],
      ['box',p.lens,.019,-.004,-.322,.158,.03,.013],
      ['tube',p.packTrim,.027,.084,-.251,.059,.069,.059],
      ['tube',p.gunSteel,.098,.081,-.254,.027,.085,.027],
      ['tube',0x1a1c18,.099,.438,-.257,.012,.688,.012],
      ['tube',p.gunSteel,-.074,.263,-.257,.017,.434,.017,0,0,.08]);
  }
  return parts;
}
