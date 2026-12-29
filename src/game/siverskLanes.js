// Market gardens back onto a dirt lane between the railway depot and
// the old brewery. Keep these out of the route graph. They're yard surfaces,
// like the loading apron and the gravel between the two sets of wheel ruts.
export const yardLanes = `
  if (wp.y < -82. && wp.y > -230. && wp.x > -224. && wp.x < 153.) {
    float verge = smoothstep(.96,1.23,min(roadDist.x,roadDist.y));
    float waviness = .8*(macroN-.5)+.24*wear;
    float path = 99.;
    if (wp.y < -149.) {
      // Western service drive, with side gates behind the clinic.
      float feeder = abs(wp.y+210.+1.4*waviness);
      float west = abs(wp.x+186.+1.35*sin(wp.y*.092)+waviness);
      path = min(west,max(feeder,abs(wp.x+139.)-53.));
      path = min(path,max(abs(wp.x+135.+waviness),-wp.y-209.));
      // The brewery yard has a long paved apron and parallel unloading bays.
      vec2 brewery = wp-vec2(74.,-203.);
      float apron = max(abs(brewery.x)-21.,abs(brewery.y)-9.5);
      float panel = max(abs(fract(brewery.x*.24)-.5),abs(fract(brewery.y*.21)-.5));
      vec3 paving = mix(texCobble*.86,texAsphalt*1.91,.54);
      paving *= 1.-.38*smoothstep(.459,.495,panel+.02*wear);
      float stripe = 1.-smoothstep(.016,.036,abs(mod(brewery.x+1.,4.9)-2.45));
      paving = mix(paving,vec3(.47,.35,.17)*grain,stripe*step(-7.,brewery.y)*step(brewery.y,-1.)*(.46+.31*wear));
      base=mix(base,paving,(1.-smoothstep(-1.,2.1,apron+2.4*wear))*.86*verge);
      path = min(path,max(abs(wp.x-52.+waviness),-wp.y-204.));
      path = min(path,max(abs(wp.x-87.+waviness),wp.y+201.));
    } else {
      // A garden lane to the ends of the clothes lines. A narrow mossy
      // continuation follows the gate to the path behind the laundrette.
      float lane = max(abs(wp.y+112.+waviness),abs(wp.x-111.)-17.);
      path = min(lane,abs(wp.x-96.+1.3*waviness));
    }
    float ruts = 1.-smoothstep(.14,.57,abs(path-.98+.12*wear));
    float crumbs = smoothstep(.42,.65,midN+.2*wear);
    vec3 gravel = mix(texMud*1.14,texCobble*.93,crumbs*.68);
    gravel *= (.87+.4*macroN-.41*ruts-.22*wear)*vec3(1.14,1.,.86);
    base=mix(base,gravel,verge*(1.-smoothstep(1.52,3.63,path+1.48*wear))*(.51+.44*ruts+.1*crumbs));
  }
`;

// Reuse the settlement's instancing, road and doorway filters, slope frames,
// roof fading and canopy fades. All new furniture is non-garrison decoration.
export function rearGardens(furnish,plant) {
  for(const x of [-168,-154,-122]) furnish('nursery',x,-220,0);
  for(const x of [-173,-165,-157,-149,-127,-119,-111,-103]) furnish('garden',x,-203,0);
  for(const x of [-111,-104,-98]) furnish('frame',x,-219,0);
  furnish('works',-196,-203,1);
  furnish('rack',-195,-212,1);
  furnish('lumber',-194,-219,1);
  furnish('burnt',-141,-220,0);
  furnish('station',-176,-218,0);

  // Cooling tanks, cooperage and a small hop garden along the east road.
  for(const x of [59,66,73]) furnish('vat',x,-218,0);
  for (const [x,z,turn] of [[59,-208,0],[63.4,-208,2],[69,-207,1],[77,-208,0],[76,-204.6,2]]) {
    furnish('casks',x,z,turn);
  }
  furnish('works',96,-216,0);
  furnish('burnt',101,-200,3);
  for(const x of [40,111,118]) {
    for(const z of [-213,-205,-197]) furnish('garden',x,z,0);
  }
  furnish('nursery',31,-195,2);
  furnish('lumber',66,-196,0);
  furnish('rack',73,-196,0);
  furnish('drums',80,-196,0);

  // Stops along the river and the north road. Leave the carriageway
  // open and send the sheet metal to the same fading group as the awnings.
  furnish('stop',-155,-67,2);
  furnish('stop',71,-66,2);
  furnish('stop',-109,-223,2);
  furnish('stop',-37,-206,1);
  for(const [x,z,turn] of [[-135,-99,0],[-121,-100,3],[-105,-116,0],
      [-148,-114,1],[-132,-131,0],[-111,-129,0],[-39,-101,1],[118,-117,3]]) {
    furnish('barrow',x,z,turn);
  }

  // Short, discontinuous windbreaks flank each yard. Avoid the approaches
  // to the centre checkpoint and allow vehicles to use both service gates.
  for(const [x,z,n,vertical] of [
    [-198,-225,8],[-176,-226,21],[-132,-225,17],[-174,-215,12],[-163,-207,14],
    [-203,-215,19,true],[-178,-222,17,true],[-95,-220,14,true],[-147,-206,8,true],
    [37,-225,23],[93,-224,9],[54,-222,12,true],[104,-219,16,true],
    [44,-214,17,true],[108,-197,14,true],[129,-135,11],[137,-131,13,true],
    [-227,-126,8,true],[-202,-115,9,true],[-180,-134,15,true],
    [-165,-66,16],[-123,-67,10],[-88,-67,17],[-51,-67,18],[27,-66,20],[81,-67,12],
    [-63,-224,12],[-37,-224,7,true],[19,-199,8,true],[47,-182,9,true],
    [-174,-134,16,true],[-99,-113,15,true],[-146,-125,8],[-197,-186,14,true],
    [-142,-87,12],[-166,-157,13],[-68,-140,12],[-73,-88,7],[22,-139,17],
    [35,-88,10],[61,-137,8],[86,-136,6],[110,-134,9,true]
  ]){
    for(let i=0;i<n;i++) {
      const offset=Math.sin(i*2.37+x)*.61;
      const a=x+(vertical?offset:i*1.55),b=z+(vertical?i*1.55:offset);
      if(i%5===1) plant(a,b,.86+.14*Math.sin(i*3.81+z),1.03);
      else if(i%9!==7) plant(a,b,.17,.53+.1*offset);
    }
  }
}

const iron=0x433e35,oak=0x926744;
export function brewery(beam,tall) {
  function cask(x,z,y,r,t) {
    beam(x,y+t*.5,z,1.94*r,t,1.94*r,tall?0x71674d:oak,0,0,true);
    for(const ring of [.11,.87]) beam(x,y+t*ring,z,r*2.04,.066,r*2.04,iron,0,0,true);
    beam(x,y+t,z,1.8*r,.059,1.8*r,tall?0x989382:0xb58a57,0,0,true);
    beam(x+r*.47,y+t+.044,z,.21*r,.077,.21*r,iron,0,0,true);
  }
  if(tall) {
    for(const s of [-1,1]) {
      beam(0,.08,s*1.05,3.3,.41,.46,0x827969);
      beam(s*1.25,1.16,1.44,.096,2.84,.1,iron);
      beam(s*1.25,2.54,1.59,.096,.12,.44,iron);
    }
    cask(0,0,.28,1.55,2.73);
    beam(0,3.15,0,.79,.26,.79,iron,0,0,true);
    beam(0,3.33,0,.87,.1,.87,0xb16b37,0,0,true);
    beam(0,2.54,1.77,2.62,.14,.16,0x875439);
  } else {
    for(const s of [-1,1]) beam(0,.02,s*.49,3.18,.18,.17,iron);
    for(let i=-3;i<=3;i++) beam(i*.427,.13,0,.388,.13,2.23,0x74593c);
    for(let i=-1;i<2;i++) for(const z of [-.52,.52]) cask(i,z,.19,.463,1.06);
  }
}

export function nursery(beam,roof,random) {
  // Low brick cold frames inside a timber glasshouse. Leave the ends open.
  // Alternate dirty panes, missing glazing and old green primer on the ribs.
  const frame=0x636250, pitch=Math.atan(.4),slope=Math.hypot(2.4,.96);
  for(const s of [-1,1]) {
    beam(0,.17,s*2.34,11.82,.59,.24,0x885f47);
    beam(0,1.84,s*2.34,12,.144,.16,frame);
    beam(0,.28,s*1.46,11.42,.56,1.31,0x433728);
    for(let i=0;i<=10;i++) {
      const x=i*1.18-5.9;
      beam(x,1.11,s*2.34,.099,1.45,.11,frame);
      roof(x,2.36,s*1.2,.1,.11,slope,frame,s*pitch);
      if(i===10) continue;
      if(random()>.21) {
        const glass=random()>.46?0x677f78:0x869692;
        roof(x+.59,2.36,s*1.2,1.125,.056,slope,glass,s*pitch);
        roof(x+.59,2.71,s*.35,1.14,.063,.06,0xb1b7a5,s*pitch);
      }
      beam(x+.59,.66,s*1.45,1.12,.25,1.19,random()>.5?0x627036:0x475c28);
    }
  }
  roof(0,2.85,0,12,.131,.17,frame);
}

// A wheeled produce stand with individual trays left at different heights.
export function barrow(beam) {
  for(const sign of [-1,1]) {
    beam(0,.38,sign*.64,.76,.185,.76,0x292824,Math.PI/2,0,true);
    beam(0,.38,sign*.74,.47,.053,.47,0x8f836c,Math.PI/2,0,true);
    beam(0,.38,sign*.77,.18,.068,.18,iron,Math.PI/2,0,true);
    beam(.27,.65,sign*.44,2.84,.091,.099,oak,0,.085);
    beam(.93,.32,sign*.44,.085,.86,.11,iron);
    beam(0,.96,sign*.6,2.36,.28,.061,oak);
  }
  beam(0,.78,0,2.4,.19,1.21,0x654832);
  for(const x of [-1.15,-.37,.37,1.15]) beam(x,.99,0,.071,.31,1.21,oak);
  for(const x of [-.76,0,.76]) {
    beam(x,.99,0,.656,.21,1.14,x<0?0x8c4a1d:x===0?0x694421:0x595d29);
    for(let i=-1;i<=1;i++) {
      beam(x+i*.16,1.14,-i*.255,.29,.21,.33,x<0?0xc38327:x===0?0x902c1b:0x828639,0,.26*i);
    }
  }
}

export function busStop(beam,roof) {
  const enamel=0x365257;
  for (const x of [-2.8,0,2.8]) {
    beam(x,1.19,-.94,.14,2.83,.14,enamel);
    beam(x,2.42,0,.13,.13,2.32,iron,-.11);
    beam(x,.21,-.12,.12,.74,.48,enamel);
  }
  for(const x of [-1.4,1.4]) {
    beam(x,.54,-.94,2.7,1.08,.098,enamel);
    beam(x,1.68,-.94,2.7,1.1,.069,0x717e78);
  }
  for(const y of [1.12,2.25]) beam(0,y,-.94,5.68,.11,.14,enamel);
  for(let i=-4;i<=4;i++) {
    const paint=i===-3?0x794835:0x627774;
    roof(i*.67,2.54,0,.674,.079,2.46,paint,-.11);
    roof(i*.67-.32,2.59,0,.045,.079,2.46,enamel,-.11);
  }
  roof(0,2.54,1.21,6.06,.256,.088,0xc6ad7e);
  for(let i=0;i<3;i++) beam(0,.55,-.28+.21*i,5.61,.1,.19,oak);
  beam(0,.98,-.47,5.61,.23,.099,oak,-.18);
  beam(-3.72,1.22,.83,.115,2.67,.115,iron);
  beam(-3.72,2.58,.83,.83,.83,.088,0x2e5467);
  beam(-3.72,2.58,.88,.66,.66,.036,0xe1cfab);
  beam(-3.72,2.47,.91,.49,.29,.036,enamel);
}
