// Assembled on the existing bone sockets, one shared draw per occupied
// socket. A narrow folded leaf catches light on both sides of the midrib.
const halfPi = Math.PI / 2;
const graphite = 0x191e1c;
const tones = east => east
  ? [0x364633,0x66704b,0x4d583c,0x82805a,0x444a28,0x535637]
  : [0x5c633b,0x81754b,0xa89464,0x545232,0x73764a,0x414934];

// +Z is downrange. The same barrel extension also fits the fallback
// combined body/rifle model, whose original muzzle is the anchor.
export function scopedBarrel(east, x, y, z) {
  const olive = east ? 0x586047 : 0x8a7b52;
  const wrap = tones(east);
  const parts = [];
  function tube(tint,dy,dz,diameter,length) {
    parts.push(['tube',tint,x,y+dy,z+dz,diameter,length,diameter,halfPi]);
  }
  tube(0x303431,0,.024,.033,.32);
  tube(olive,0,.285,.058,.256);
  for (const [dz,length] of [[.151,.035],[.189,.014],[.365,.014],[.412,.030]]) {
    tube(graphite,0,dz,.062,length);
  }
  tube(0x080b0a,0,.428,.031,.003);
  // Taped fore-end, folded bipod and scope rings.
  for (let i=0;i<9;i++) {
    const dy = i%2 ? .001 : 0;
    parts.push(['tube',wrap[i%6],x,y+dy,z-.26+i*.037,.071,.053,.071,halfPi+.10,0,.08*i]);
  }
  for (const side of [-1,1]) {
    parts.push(['tube',graphite,x+side*.026,y-.035,z-.051,.019,.255,.019,halfPi],
      ['tube',olive,x+side*.026,y-.035,z-.123,.027,.118,.027,halfPi],
      ['tube',graphite,x+side*.026,y-.035,z+.083,.031,.031,.031,halfPi]);
  }
  parts.push(['box',graphite,x,y+.047,z-.417,.048,.036,.221]);
  tube(graphite,.108,-.415,.050,.361);
  tube(olive,.108,-.573,.066,.090);
  tube(graphite,.108,-.623,.074,.026);
  for(const dz of [-.492,-.366]) {
    parts.push(['box',graphite,x,y+.069,z+dz,.043,.060,.031]);
    tube(olive,.108,dz,.063,.032);
  }
  parts.push(['taper',graphite,x,y+.108,z-.249,.092,.088,.092,-halfPi],
    ['tube',graphite,x,y+.144,z-.425,.040,.061,.040],
    ['tube',olive,x,y+.171,z-.425,.046,.021,.046],
    ['tube',graphite,x+.03,y+.108,z-.425,.041,.054,.041,0,0,halfPi]);
  tube(olive,.108,-.179,.094,.071);
  tube(graphite,.108,-.142,.098,.019);
  tube(0x345e61,.108,-.132,.074,.004);
  return {parts,muzzleTip:[x,y,z+.4295]};
}

export function precisionRifle(p) {
  const {parts,muzzleTip} = scopedBarrel(p.east,0,.032,.56);
  const stock = p.east ? p.wood : p.webbing;
  parts.push(
    ['box',stock,0,.021,-.185,.054,.062,.226],
    ['box',p.packTrim,0,-.008,-.295,.068,.135,.032],
    ['box',p.packTrim,0,.057,-.188,.067,.036,.145],
    ['box',p.gunMetal,0,.024,.041,.061,.084,.262],
    ['box',stock,0,-.055,-.034,.036,.111,.052,-.21],
    ['box',p.packTrim,0,-.056,.095,.041,.114,.078,.13],
    ['box',stock,0,.028,.225,.063,.070,.191],
    ['tube',graphite,-.039,.045,-.008,.015,.076,.015,0,0,halfPi],
    ['scrim',p.gunSteel,-.079,.045,-.008,.038,.038,.038]);
  return {parts,muzzleTip};
}

export function patrolKit(p, role, rand) {
  const head=[], chest=[], back=[];
  const sniper = role==='sniper', observer = role==='spotter';
  const palette = tones(p.east);
  const glass = p.east ? 0x264546 : 0x35555b;
  const leaf = (target,x,y,z,length,angle) => {
    const tint = palette[Math.floor(rand()*palette.length)];
    target.push(['leaf',tint,x,y,z,.032+rand()*.027,length,.021,
      .26+rand()*.59,angle,(rand()-.5)*.88]);
  };
  // Open front. The face remains visible and the crown moves with the head.
  const n = sniper ? 34 : observer ? 16 : 8;
  for (let i=0;i<n;i++) {
    const a = (i+.5)/n*4.6-2.3;
    const r = .112+.021*rand();
    const x = Math.sin(a)*r, z = -Math.cos(a)*r;
    head.push(['scrim',palette[i%6],x,.056+rand()*.034,z,.069,.042,.057,0,-a]);
    if (sniper) {
      // Lay the loose ends across the crown with a shallow slope.
      head.push(['leaf',palette[i%6],x*.63,.107+rand()*.021,z*.63,
        .043+rand()*.029,.098+rand()*.04,.028,1.15+rand()*.32,-a,0]);
    }
    leaf(head,x,.036+rand()*.062,z,(sniper ? .109 : .068)+rand()*.055,-a);
  }
  head.push(['box',p.packTrim,0,.078,.118,.084,.042,.033],
    ['box',p.webbing,0,.078,.135,.064,.033,.015],
    ['box',graphite,0,.08,.144,.041,.018,.009],
    ['box',p.tape,0,.067,-.113,.078,.026,.039]);
  if (!sniper) {
    // Shoulder webbing and stitched loops connect each packed load to the vest.
    for (const side of [-1,1]) {
      back.push(['box',p.packTrim,side*.085,-.064,-.123,.045,.22,.127,-.44],
        ['box',p.webbing,side*.084,-.148,-.257,.028,.263,.037]);
      chest.push(['box',p.packTrim,side*.088,-.047,.135,.034,.171,.029,0,0,side*-.31]);
    }
  }
  if (sniper) {
    // Dense overlapping shoulder net and ragged fringe over the upper back.
    // Split from the hood so looking around cannot rotate the whole mantle.
    back.push(['scrim',p.pack,0,-.096,-.142,.402,.39,.197]);
    for (let i=0;i<62;i++) {
      const a = -.5+4.14*(i+.5)/62;
      const x = .213*Math.cos(a), z = -.158*Math.sin(a)-.022;
      const y = .039+rand()*.048;
      back.push(['scrim',palette[i%6],x,y,z,.092,.081,.103,a,0,rand()]);
      leaf(back,x*1.1,y-.066,z*1.17,.097+rand()*.113,a-halfPi);
      leaf(back,x*1.02,y-.01,z,.097+rand()*.072,a-halfPi);
    }
    for (let i=0;i<33;i++) {
      leaf(back,(rand()-.5)*.344,-.03-rand()*.22,-.219,.094+rand()*.113,0);
    }
    for (const side of [-1,1]) chest.push(['box',p.webbing,side*.068,-.148,.143,.116,.157,.071],
      ['box',p.packTrim,side*.068,-.116,.182,.12,.027,.016]);
  } else if (observer) {
    // Hard-case scope and folded stand ride either side of the radio pack.
    back.push(['box',p.pack,0,-.131,-.192,.24,.326,.175],
      ['box',p.packTrim,0,.001,-.205,.244,.061,.173],
      ['box',p.tape,0,-.065,-.284,.13,.028,.015],
      ['box',p.webbing,0,-.171,-.284,.184,.13,.048],
      ['box',p.packTrim,0,-.132,-.313,.184,.034,.015],
      ['box',p.pack,0,-.155,-.317,.037,.045,.012],
      ['tube',graphite,.073,.295,-.219,.012,.590,.012,-.052],
      ['tube',p.gunSteel,.073,.044,-.205,.032,.089,.032]);
    for (const [y,d,h,tint] of [[-.125,.102,.409,p.webbing],[.068,.112,.049,graphite],
      [-.245,.109,.036,p.packTrim],[-.343,.079,.073,graphite],[.095,.071,.008,glass]]) {
      back.push(['tube',tint,-.151,y,-.21,d,h,d]);
    }
    for (const y of [-.048,-.24]) back.push(['box',p.packTrim,-.122,y,-.212,.088,.024,.103]);
    for (const dx of [-.027,0,.027]) back.push(
      ['tube',p.gunSteel,.146+dx,-.124,-.212,.024,.472,.024],
      ['tube',p.webbing,.146+dx,-.025,-.212,.029,.186,.029]);
    for (const y of [.019,-.207]) back.push(['box',p.packTrim,.142,y,-.212,.094,.033,.055]);
    chest.push(['box',p.packTrim,0,-.136,.167,.16,.093,.068]);
    for (const x of [-.052,.052]) chest.push(
      ['tube',graphite,x,-.148,.194,.081,.164,.081,.19],
      ['tube',p.webbing,x,-.142,.195,.086,.079,.086,.19],
      ['tube',graphite,x,-.074,.209,.086,.022,.086,.19],
      ['tube',glass,x,-.062,.212,.058,.008,.058,.19]);
  } else {
    // Security carries a short patrol pack with paired smoke canisters.
    back.push(['box',p.pack,0,-.138,-.169,.262,.287,.154],
      ['box',p.webbing,0,-.079,-.23,.276,.104,.077],
      ['box',p.tape,0,-.073,-.273,.148,.029,.013]);
    for (const side of [-1,1]) {
      back.push(['tube',p.packTrim,side*.072,-.198,-.251,.089,.149,.089],
        ['tube',0xc7bf9a,side*.072,-.183,-.251,.091,.024,.091],
        ['tube',graphite,side*.072,-.118,-.251,.061,.032,.061],
        ['box',p.webbing,side*.072,-.223,-.25,.094,.039,.101],
        ['box',p.packTrim,side*.072,-.223,-.301,.027,.034,.008]);
      chest.push(['box',p.webbing,side*.064,-.119,.139,.112,.164,.076]);
    }
  }
  return {head,chest,back};
}
