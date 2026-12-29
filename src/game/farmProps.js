import { addWorkshop } from './neighborhoods.js';
import { nearEarthwork } from './earthworks.js';
import { parcels } from './farmland.js';
import { isOrchard, isAxle, mapId } from './scenario.js';
import { hedgeAt } from './hedges.js';
import { nearRoad, weatheredPaint, yards } from './yardArt.js';

const sides = [-1,1];
const steel = 0x45443e, soot = 0x292a27, rim = 0xb3a78c, rust = 0x875337;

// The courtyard kit can instance only pipes and boxes. In the fields we
// bake the same assembly with rolled sidewalls and directional tread.
function wheel(beam, s, z, r, offset, width, hub, profile = null, drive = false) {
  const x = s*offset, y = r+.024, lip = offset+width*.46;
  const disc = (at, diameter, depth, color) => {
    if (profile) profile.rim(s*at,y,z,diameter,depth,color,-s*Math.PI/2);
    else beam(s*at,y,z,diameter,depth,diameter,color,0,Math.PI/2,true);
  };
  if (profile) profile.tire(x,y,z,r,width);
  else disc(offset,1.88*r,width,soot);
  const steps = drive ? 17 : 12;
  for (let i=0; i<steps; i++) {
    const a = i*2*Math.PI/steps;
    if (drive && profile) {
      for (const half of sides) profile.lug(x+half*width*.244,y,z,r,width,a,half);
    } else {
      beam(x,y+r*.951*Math.cos(a),z+r*.951*Math.sin(a),width*.89,r*.097,r*.21,
        i%3 ? 0x393630 : 0x484135,a);
    }
  }
  if (drive) disc(lip-.043,1.12*r,.087,0x786a52);
  disc(lip,1.01*r,.065,rim);
  if (drive) disc(lip+.024,.84*r,.032,0x706556);
  disc(lip+.048,.64*r,.052,hub);
  disc(lip+.095,.29*r,.09,steel);
  if (drive) for (let i=0; i<6; i++) {
    const a = Math.PI*i/3;
    beam(s*(lip+.079),y+.221*Math.cos(a),z+.221*Math.sin(a),.04,.048,.048,rim,a);
  }
}

export function farmTractor(beam, paint, profile = null) {
  const trim = 0xc0aa7e, edge = 0x794633;
  beam(0,.78,.1,.69,.38,3.88,steel);
  beam(0,.91,-1.17,.34,2.1,.34,steel,0,Math.PI/2,true);
  beam(0,.56,1.53,2.02,.16,.22,steel);
  beam(0,.81,-1.4,.78,.67,.97,0x575046);
  beam(0,.52,-2,.27,.16,.69,steel);
  beam(0,.56,-2.2,.11,.3,.11,0x958369,0,0,true);

  // Cast block under a folded hood, with a recessed radiator and grille.
  beam(0,1.12,1.01,.99,.59,2.22,0x51473c);
  beam(0,1.59,1.04,1.18,.49,2.3,paint);
  beam(0,1.854,1.04,.93,.099,2.29,paint);
  beam(0,1.912,.95,.059,.024,2.06,edge);
  beam(-.24,1.93,.31,.164,.068,.164,steel,0,0,true);
  beam(0,1.38,2.146,1.14,.88,.14,edge);
  beam(0,1.39,2.229,.95,.74,.046,soot);
  for (let i=-5;i<=5;i++) beam(i*.081,1.4,2.256,.029,.69,.031,0x877e69);
  beam(0,1.61,2.278,.137,.115,.043,trim);
  beam(0,.8,2.303,1.65,.153,.198,steel);
  for (let j=-2;j<=2;j++) beam(.147*j,.787,2.43,.128,.361,.31,0x514c42,-.12);
  // Soot-dark stack, mushroom intake, control pedestal, wheel and seat.
  for (const [y,d,h,color] of [[2.32,.097,1.21,steel],[2.39,.183,.68,0x524c43],[2.927,.114,.11,soot]])
    beam(.41,y,.63,d,h,d,color,0,0,true);
  beam(.41,3,.675,.12,.24,.12,soot,.85,0,true);
  beam(-.4,2.109,1.11,.13,.48,.13,steel,0,0,true);
  beam(-.4,2.356,1.11,.228,.1,.228,0x786953,0,0,true);
  beam(0,1.163,-.84,1.45,.11,1.58,steel);
  beam(0,1.47,-.15,.68,.66,.219,steel,-.15);
  beam(0,1.775,-.336,.065,.56,.065,steel,-.66,0,true);
  if (profile) profile.steering();
  else beam(0,1.984,-.505,.47,.05,.47,soot,-.65,0,true);
  beam(0,1.333,-1.126,.29,.335,.29,steel,0,0,true);
  beam(0,1.5,-1.115,.655,.119,.6,0x614632);
  beam(0,1.747,-1.39,.668,.506,.117,0x49372e,-.169);
  for (const s of sides) {
    wheel(beam,s,-1.17,.93,1.085,.524,paint,profile,true);
    wheel(beam,s,1.53,.56,.976,.345,paint,profile);
    beam(.539*s,1.846,1.039,.173,.063,2.296,paint,0,-s*.502);
    beam(.593*s,1.695,1.11,.02,.058,2.095,trim);
    for (let i=0; i<7; i++) beam(.599*s,1.51,1.451+.084*i,.023,.213,.039,steel,.11);
    for (let i=0; i<4; i++) beam(.52*s,1.123,.319+.216*i,.098,.321,.108,steel,.16);
    beam(.621*s,1.39,2.049,.298,.255,.298,steel,Math.PI/2,0,true);
    beam(.621*s,1.39,2.181,.218,.041,.218,0xd3bf95,Math.PI/2,0,true);
    beam(.706*s,.852,-.066,.075,.577,.31,steel);
    for (let j=0;j<2;j++) beam((.87+.077*j)*s,.93-.266*j,-.065,.493,.053,.425,0x73624f);
    beam(.66*s,.711,-1.837,.086,.139,.748,steel,.568);
    beam(.438*s,1.418,-.883,.039,.548,.039,steel,.32,0,true);
    beam(.438*s,1.684,-.795,.078,.084,.078,soot);
    // Arched wheel guards, folded down at each lip.
    for (let i=-3;i<=3;i++) {
      const a=i*.255;
      beam(1.064*s,.954+1.055*Math.cos(a),-1.17+1.055*Math.sin(a),.655,.068,.282,paint,a);
    }
    beam(.744*s,1.627,-1.151,.063,.745,1.261,edge);
    beam(s*1.104,1.691,-1.984,.213,.12,.091,0x9e3e26);
    beam(s*.667,2.095,-1.549,.085,1.916,.096,steel);
    beam(s*.667,2.102,-.142,.057,1.89,.065,steel);
    beam(s*.859,2.688,-.14,.437,.037,.046,steel);
    beam(s*1.069,2.612,-.143,.119,.232,.061,0x595647);
    beam(s*.782,3.047,-.844,.223,.057,1.891,rim,0,-s*.26);
    beam(s*.893,2.994,-.844,.041,.09,1.906,rust);
  }
  beam(0,3.081,-.844,1.389,.067,1.891,rim);
  for (let i=-2;i<=2;i++) beam(i*.276,3.12,-.845,.045,.039,1.707,0x9d9278);
  beam(0,2.994,-1.55,1.438,.114,.121,steel);
  beam(0,2.994,-.142,1.438,.114,.115,steel);
}

// Rural set dressing only. Each implement is a single reusable, vertex-painted
// mesh. Placement follows the field rows and never enters the navigation data.
export function addFarmProps(THREE, worldGroup, map) {
  if (isOrchard) addWorkshop(worldGroup,'mill',map.getGroundElevationAt);
  const { sin, cos, PI } = Math;
  const ground = map.getGroundElevationAt;
  let seed = 122172;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const cube = new THREE.BoxGeometry();
  const tube = new THREE.CylinderGeometry(.5, .5, 1, 12);
  const paint = new THREE.Color();
  const transform = new THREE.Object3D();
  const point = new THREE.Vector3();
  const models = new Map();
  const iron = 0x413d34, rubber = 0x252825, straw = 0xc09a58, linen = 0xe0bd77;

  function model(name, build) {
    const positions = [], colors = [], indices = [];
    const uvs = name === 'tractor' || name === 'grain-trailer' ? [] : null;
    function part(shape, color, x, y, z, w, h, d, pitch = 0, yaw = 0, roll = 0, order = 'YXZ') {
      transform.position.set(x, y, z);
      transform.rotation.set(pitch, yaw, roll, order);
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      paint.setHex(color);
      const offset = positions.length / 3;
      const xyz = shape.attributes.position;
      for (let i = 0; i < xyz.count; i++) {
        point.fromBufferAttribute(xyz, i).applyMatrix4(transform.matrix);
        positions.push(point.x, point.y, point.z);
        colors.push(paint.r, paint.g, paint.b);
        if (uvs) uvs.push(shape.attributes.uv.getX(i), shape.attributes.uv.getY(i));
      }
      for (const index of shape.index.array) indices.push(index + offset);
    }
    build(part, positions, colors, indices);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    if (uvs) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    models.set(name, { geometry, instances: [] });
  }

  // Rolls have compressed dark edges, concentric cores, two lines of baling
  // twine and the occasional tuft catching the sun above the cylinder.
  function roll(part, x, y, z, tone) {
    part(tube, tone, x, y, z, 1.52, 1.7, 1.52, PI / 2);
    for (const side of [-1, 1]) {
      part(tube, 0x816339, x, y, z + side * .47, 1.555, .044, 1.555, PI / 2);
      part(tube, 0xa37c47, x, y, z + side * .853, 1.32, .022, 1.32, PI / 2);
      part(tube, linen, x, y, z + side * .87, .98, .02, .98, PI / 2);
      part(tube, 0x8f6b36, x, y, z + side * .88, .42, .018, .42, PI / 2);
    }
    for (let i = 0; i < 10; i++) {
      const a = (random() - .5) * 2.65;
      part(cube, i % 2 ? linen : 0x937348, x + .755 * sin(a), y + .755 * cos(a),
        z + (random() - .5) * 1.56, .24 + random() * .32, .027, .04, .03, .12, -a);
    }
  }
  model('hay-roll', p => roll(p, 0, .73, 0, straw));
  model('stacked-hay', p => {
    roll(p, -.8, .73, 0, straw);
    roll(p, .8, .73, 0, 0xb99356);
    roll(p, 0, 2.06, .07, linen);
    // Oilcloth draped over the highest roll, lashed down at both ends.
    for (let i = -5; i <= 5; i++) {
      const a = i * .17;
      p(cube, i % 3 === 0 ? 0x596258 : 0x646d5e, .82 * sin(a), 2.06 + .82 * cos(a),
        .06, .16, .075, 2.05, 0, 0, -a);
    }
    for (const s of [-1, 1]) {
      p(cube, 0x535c51, s * 1.03, 2.22, .06, 1.22, .065, 2.05, 0, 0, -s * .69);
      for (const j of [-1, 1]) p(cube, 0x72654d, s * 1.71, .92, j * .88, .038, 2, .034, 0, 0, s * .21);
    }
  });
  // Loose hay is piled in courses around a stake. The 27 sectors each
  // consume one draw from the layout stream, independent of straw detail.
  model('hayrick', (p, positions, colors, indices) => {
    p(cube, 0x584131, .07, 2.58, -.02, .116, 1.01, .127, .04, 0, -.09);
    const profile = [
      // height, radius, color
      [-.14,1.39,0x664523], [.22,1.56,0x877042], [.69,1.53,0xb59960],
      [.93,1.45,0x866937], [1.06,1.59,0xc6a363], [1.44,1.40,0xa57d42],
      [1.83,1.17,0xc5a465], [2.21,.89,0xae8749], [2.56,.59,0xc5a865],
      [2.76,.28,0xb69354], [2.80,0,0x8d673a]
    ];
    const phases = Array.from({length:27}, () => random()*2*PI);
    const n = phases.length;
    const origin = positions.length/3;
    function vertex(j,k,f,offset,fall,tone,light) {
      const phase = phases[j%n], a = (j+f)*2*PI/n;
      const [y,r] = profile[k];
      const radius = r*(1 + .052*sin(3*a+.36*y) + .036*cos(phase+k)) + offset;
      const lift = (.114*sin(2*a+y)+.057*sin(phase+k))*Math.min(1,r);
      positions.push(radius*sin(a)+.035*y, y+lift-fall, .87*radius*cos(a)-.025*y);
      paint.setHex(tone).multiplyScalar(light);
      colors.push(paint.r,paint.g,paint.b);
    }
    for (let k=0; k<profile.length; k++) {
      for (let j=0; j<n; j++) {
        vertex(j,k,0,0,0,profile[k][2],.92+.19*sin(phases[j]+k*2));
        if (!k) continue;
        const a = origin+k*n+j, b = origin+k*n+(j+1)%n;
        indices.push(a-n,b-n,a);
        if (k<profile.length-1) indices.push(a,b-n,b);
      }
    }
    // Short tufts hang over the darker, compressed layers below each course.
    const strands = [0x896534,0xd5b46c,0xae8c4e,0xc8a358,0x7a6237];
    for (let k=1; k<profile.length-1; k++) {
      for (let j=0; j<n; j++) {
        for (let strand=0; strand<4; strand++) {
          const seed = phases[j]+strand*1.91+k*7.3;
          const f = strand/4 + .16*sin(seed);
          const tone = strands[(strand+j*7+k)%strands.length];
          const base = positions.length/3;
          vertex(j,k,f,.023,.09*cos(seed),tone,.76);
          vertex(j,k-1,f+.46*sin(seed),.11+.083*cos(seed),.16+.19*sin(seed),tone,1.09);
          vertex(j,k,f+.17+.073*cos(seed),.044,.055*cos(seed),tone,.92);
          indices.push(base,base+1,base+2);
        }
      }
    }
  });
  // One continuous ridge per run. Ten uneven cross sections keep the
  // placement seed stable, with the same three random draws per section.
  {
    const positions = [], colors = [], indices = [];
    const ribs = 8;
    for (let i=0; i<=11; i++) {
      const t = i/11, taper = Math.min(1, t*8, (1-t)*8);
      const height = taper ? .24+.15*random() : 0;
      const drift = taper ? .2*(random()-.5) : 0;
      const width = taper ? .64+.29*random() : .49;
      for (let j=0; j<=ribs; j++) {
        const u = 2*j/ribs-1, edge = Math.abs(u);
        const straw = sin(i*6.84+j*15.33);
        const x = drift + u*width*(.84+.16*taper) + .052*straw;
        const y = (taper ? height*taper : .12)*(1-edge**2.3)*(.92+.13*straw) - .069*edge;
        positions.push(x,y,(t-.5)*9.17+.09*sin(5*i+j*1.7));
        paint.setHex(j%3 ? 0xaf8b52 : 0xc8a363).multiplyScalar(.99-.46*edge+.13*straw);
        colors.push(paint.r,paint.g,paint.b);
        if (i && j) {
          const a = i*(ribs+1)+j;
          indices.push(a-ribs-2,a-1,a,a-ribs-2,a,a-ribs-1);
        }
      }
    }
    // Short wisps follow the slope of each facet. Stagger their roots so
    // highlights break across the ridge instead of tracing the entire seam.
    const faces = indices.length;
    for (let k=0;k<faces;k+=3) {
      const a = indices[k]*3, b = indices[k+1]*3, c = indices[k+2]*3;
      const n = positions.length/3;
      const f = .23+.11*sin(k*14.2);
      for (const [u,v] of [[f,.07],[f,.29],[.82,.11]]) {
        for (let axis=0;axis<3;axis++) {
          const h = axis===1 ? .015+.04*u : 0;
          positions.push((1-u-v)*positions[a+axis]+u*positions[b+axis]+v*positions[c+axis]+h);
        }
        paint.setHex(k%5<2 ? 0x896436 : 0xc7a668);
        colors.push(paint.r,paint.g,paint.b);
      }
      indices.push(n,n+2,n+1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    models.set('windrow',{geometry,instances:[]});
  }

  function wheels(p, z, spacing, color) {
    p(cube, iron, 0, .48, z, spacing * 2, .16, .14);
    for (const s of [-1, 1]) {
      p(tube, rubber, s * spacing, .48, z, .99, .33, .99, 0, 0, PI / 2);
      p(tube, color, s * (spacing + .17), .48, z, .58, .045, .58, 0, 0, PI / 2);
      p(tube, iron, s * (spacing + .22), .48, z, .19, .09, .19, 0, 0, PI / 2);
    }
  }
  // One revolved shoulder per wheel, then all parts are baked down to a
  // single indexed mesh per implement. No per-lug or per-plank draw calls.
  const tire = new THREE.LatheGeometry([
    [0,-.4],[.79,-.5],[.94,-.365],[.94,.365],[.79,.5],[0,.4]
  ].map(([x,y]) => new THREE.Vector2(x,y)), 18);
  // Only the outward cap is exposed once a rim is seated in the wheel.
  const cap = new THREE.CylinderGeometry(.5,.5,1,11);
  cap.setIndex(Array.from(cap.index.array.subarray(0, cap.groups[2].start)));
  function runningGear(p) {
    return {
      rim(x,y,z,d,w,color,angle) { p(cap,color,x,y,z,d,w,d,0,0,angle); },
      tire(x,y,z,r,w) { p(tire,soot,x,y,z,r,w,r,0,0,PI/2); },
      lug(x,y,z,r,w,a,half) {
        p(cube,0x423e36,x,y+.95*r*cos(a),z+.95*r*sin(a),w*.537,.1*r,.138*r,
          a,half*.503,0,'XYZ');
      },
      steering() {
        const ring = new THREE.TorusGeometry(.225,.023,5,16);
        p(ring,soot,0,1.984,-.505,1,1,1,PI/2-.65);
        p(cube,steel,0,1.984,-.505,.446,.035,.047);
      }
    };
  }
  const beams = p => (x,y,z,w,h,d,color,pitch=0,roll=0,round=false) =>
    p(round ? tube : cube,color,x,y,z,w,h,d,pitch,0,roll);
  model('grain-trailer', p => {
    const boards = [0x687566,0x5f695c,0x7b8170,0x506657], brace = 0x4d554b;
    const gear = runningGear(p), beam = beams(p);
    // Suspended bolster, leaf springs and triangulated tow bar.
    for (const z of [-1.21,1.21]) {
      p(cube,iron,0,.51,z,2.103,.15,.15);
      for (const s of sides) {
        wheel(beam,s,z,.49,1.05,.32,0x816049,gear);
        p(cube,iron,s*.759,.648,z,.142,.111,1.274);
        p(cube,rust,s*.759,.59,z,.132,.041,.777);
      }
    }
    for (const s of sides) {
      p(cube,steel,s*.748,.826,0,.148,.236,4.54);
      p(cube,steel,s*.373,.682,2.981,.121,.134,2.319,.139,-s*.349);
    }
    p(cube,rust,0,.533,3.968,.183,.103,.39,.12);
    p(tube,rim,0,.567,4.08,.199,.061,.199);
    for (let j=-2;j<=2;j++) p(cube,iron,0,.957,1.127*j,2.438,.122,.132);
    p(cube,soot,0,1.015,0,2.32,.061,4.531);
    for (let j=-5;j<=5;j++) {
      p(cube,[0x867252,0x9d8664,0x846e56,0xb4986d][(j+5)%4],j*.208,1.074,0,.199,.079,4.524);
      p(cube,j%2 ? 0x5e4d37 : 0xbd9e74,j*.208+.043,1.115,sin(j)*1.128,.018,.006,1.337+.805*cos(j));
    }
    for (const s of sides) {
      // Reclaimed timber slats, exposed ends, worn top rails and zinc straps.
      for (let i=0;i<4;i++) {
        const y=1.205+.205*i;
        p(cube,boards[i],1.184*s,y,0,.081,.19,4.67);
        p(cube,boards[3-i],0,y,2.291*s,2.284,.19,.081);
        p(cube,0xb29870,1.226*s,y+.064,cos(i*3)*1.32,.009,.017,.813+.53*sin(i));
      }
      p(cube,brace,s*1.177,1.044,0,.127,.135,4.698);
      p(cube,0xa58d6d,s*1.183,1.935,0,.103,.048,4.716);
      p(cube,0x88765c,0,1.935,s*2.294,2.28,.048,.093);
      for (let j=-2; j<=2; j++) {
        p(cube,brace,s*1.242,1.48,j*1.126,.052,.934,.096);
        for (const h of [1.206,1.819]) p(cube,0xa99c85,s*1.273,h,j*1.126,.019,.04,.04);
      }
      for (const t of sides) {
        p(cube,brace,.873*t,1.482,s*2.346,.102,.911,.044);
        p(cube,rust,.873*t,1.129,s*2.374,.278,.083,.061);
      }
      p(cube,steel,s*.975,.892,-2.326,.336,.193,.089);
      p(cube,0xac432a,s*.975,.894,-2.384,.233,.11,.048);
    }
    // Spare lengths of salvaged timber left on the deck.
    p(cube,0x6a5845,.647,1.158,.12,.19,.082,3.497,0,.104);
    p(cube,0xb69b6c,.858,1.16,.11,.172,.087,3.98,0,.074);
    p(cube,0x92724f,.736,1.231,.48,.131,.065,2.676,0,-.039);
  });
  model('disc-harrow', p => {
    const rust = 0x91482e;
    wheels(p, -.75, 2.22, 0xb99969);
    p(cube, rust, 0, .68, 1.64, .2, .18, 3.41, .145);
    for (const s of [-1, 1]) {
      p(cube, rust, .95 * s, .82, 1.15, .17, .19, 2.55, .1, -s * .83);
      p(cube, rust, s * 1.62, .75, 0, .22, .2, 2.46);
      p(cube, rust, 0, .77, s * .88, 4.7, .19, .2);
      for (let i = -5; i <= 5; i++) p(tube, i % 3 ? iron : 0x59483a, i * .41, .32, s * .84, .7, .076, .7, 0, s * .39, PI / 2);
    }
  });
  model('oil-drums', p => {
    for (let i = 0; i < 3; i++) {
      const x = i === 2 ? 0 : i ? -.38 : .38, z = i === 2 ? -.4 : .29;
      p(tube, [0x815039,0x535e59,0x786f57][i], x, .46, z, .64, .93, .64);
      for (const y of [.24, .66, .93]) p(tube, iron, x, y, z, .674, .032, .674);
      p(tube, 0x87785c, x + .16, .964, z, .09, .024, .09);
    }
  });
  // A low tool chest and a single oil drum beside the disc harrow.
  // Keep the same one-metre footprint and placement random stream.
  model('service-tools', p => {
    p(tube, 0x40564c, -.42,.46,.04,.63,.93,.63);
    for (const y of [.22,.64,.93]) p(tube,iron,-.42,y,.04,.653,.034,.653);
    p(cube,0x865038,.33,.26,0,.73,.51,1.04);
    p(cube,0x58392c,.33,.535,0,.77,.061,1.08);
    for (const z of [-.34,.34]) p(cube,iron,.33,.57,z,.78,.034,.06);
    p(cube,0x998771,.711,.446,0,.044,.11,.18);
  });
  model('post-box', p => {
    p(cube, 0x6c5540, 0, .67, 0, .15, 1.48, .16);
    p(cube, 0x486376, 0, 1.36, 0, .58, .44, .29);
    p(cube, 0x373b36, 0, 1.61, 0, .66, .07, .41, .14);
    p(cube, 0xddc498, 0, 1.38, .156, .29, .099, .025);
  });

  const siversk = mapId === 'siversk';
  if (siversk) model('tractor', p => {
    farmTractor(beams(p),0xa3573b,runningGear(p));
  });

  const buildings = map.INITIAL_BUILDINGS.map(b => {
    const angle = siversk ? b.rotY || 0 : 0;
    const c = Math.abs(cos(angle)), s = Math.abs(sin(angle));
    return {x:b.x,z:b.z,rx:(b.width*c+b.depth*s)/2,rz:(b.depth*c+b.width*s)/2};
  });
  const placed = [];
  const stagingWidth = isAxle || isOrchard ? 137 : 76;
  function place(name, x, z, angle, radius, scale = 1, hitch = null) {
    const r = radius * scale;
    if (hedgeAt(x,z,r)) return;
    if (siversk && (yards.some(([l,h,n,s]) => x>l-r && x<h+r && z>n-r && z<s+r) ||
        (z>154-r && z<235+r && Math.abs(x+143+Math.max(0,z-199)*10/36)<4+r) ||
        nearRoad(map,x,z,r,r,1))) return;
    if (nearEarthwork(x,z,r) || Math.abs(x) + r > 476 || Math.abs(z) + r > 316 ||
        (Math.abs(x) < stagingWidth + r && Math.abs(z) > map.SETUP_ZONES.orelia.minZ - r) || ground(x,z) < 1.7) return;
    if (buildings.some(b => Math.abs(b.x-x)<b.rx+r+2 && Math.abs(b.z-z)<b.rz+r+2) ||
        map.INITIAL_PROPS.some(p => (p.x-x)**2 + (p.z-z)**2 < (p.radius+r+2)**2) ||
        placed.some(p => p!==hitch && (p.x-x)**2 + (p.z-z)**2 < (p.r+r+.33)**2)) return;
    for (const [dx,dz] of [[0,0],[r,0],[-r,0],[0,r],[0,-r]]) {
      if (map.getTerrainTypeAt(x+dx, z+dz) !== 'field') return;
    }
    const c = cos(angle), s = sin(angle);
    const dx = (ground(x+c, z+s) - ground(x-c, z-s)) / 2;
    const dz = (ground(x-s, z+c) - ground(x+s, z-c)) / 2;
    transform.rotation.set(-Math.atan(dz), -angle, Math.atan(dx), 'YXZ');
    transform.position.set(x, ground(x,z) - .045, z);
    transform.scale.setScalar(scale);
    if (name === 'hayrick') {
      // The smaller stack in each pair has settled, with a broader skirt.
      transform.scale.y *= scale < .9 ? .76 : 1.04;
      transform.scale.z *= .94+.06*sin(x+z);
    }
    transform.updateMatrix();
    models.get(name).instances.push({ matrix: transform.matrix.clone(), tint: .76 + random() * .35 });
    const footprint = {x,z,r};
    placed.push(footprint);
    return footprint;
  }
  // Leave a pair of working implements at the field headlands, out of the
  // turning court. Place these before hay so the drawbars have a clear run.
  if (siversk) {
    for (const [x,z,a] of [[-129,197,-.09],[168,178,.06],[-102,113,1.48],[395,210,-1.61]]) {
      const tractor = place('tractor',x,z,a,2.94);
      // Only the tow vehicle may overlap the drawbar clearance circle.
      if (tractor) place('grain-trailer',x+sin(a)*6.28,z-cos(a)*6.28,a,4.13,1,tractor);
    }
  }
  for (const [i, [cx,cz,w,d,angle,crop]] of parcels.entries()) {
    const c = cos(angle), s = sin(angle);
    const at = (name, u, v, radius, extra = 0, scale = 1) => {
      const x = cx + u*c - v*s, z = cz + u*s + v*c;
      // An adjacent plot can plant its hedge across this headland. Slide
      // equipment inward without changing the authored field or hedge cover.
      if (!siversk && hedgeAt(x,z,radius*scale)) {
        for (const [du,dv] of [[7,0],[0,7],[7,7],[12,0],[0,12]]) {
          const a = u - Math.sign(u)*du, b = v - Math.sign(v)*dv;
          if (place(name,cx+a*c-b*s,cz+a*s+b*c,angle+extra,radius,scale)) break;
        }
        return;
      }
      place(name,x,z,angle+extra,radius,scale);
    };
    const edge = (i % 2 ? 1 : -1) * (w/2 - 8);
    const end = (i % 3 ? 1 : -1) * (d/2 - 8);
    if (crop === 0) {
      // Partially baled fields: broken windrows alternate with offset runs.
      for (let x = -w/2 + 11; x < w/2 - 8; x += 15 + random() * 3) {
        const loose = random() < .36;
        for (let z = -d/2 + 9 + random() * 5; z < d/2 - 6; z += loose ? 10.3 : 22 + random()*9) {
          if (random() < .16) continue;
          if (loose) at('windrow', x, z, 4.6, 0, .8 + random() * .22);
          else at('hay-roll', x + random() - .5, z, 1.4, PI/2 + (random()-.5)*.38, .84 + random()*.31);
        }
      }
      for (let j = 0; j < (i % 3 ? 2 : 3); j++) at('stacked-hay', edge, end - Math.sign(end)*j*4.4, 2);
    } else if (crop === 2) {
      at('hayrick', edge, end, 1.87, random(), .95 + random()*.24);
      at('hayrick', edge, end - Math.sign(end)*5.5, 1.87, random(), .81);
    }
    if (i % 3 !== 0) {
      at(crop === 1 ? 'disc-harrow' : 'grain-trailer', -edge, end, 4.35, random()*.63 + (end > 0 ? PI : 0));
      at(crop === 1 ? 'service-tools' : 'oil-drums', -edge, end - Math.sign(end)*6, 1, random());
    }
  }
  // Old metal post boxes at farm entrances. Keep the highway verges clear.
  const entrances = isAxle
    ? [[-54,226],[69,152],[-171,94],[121,123],[-198,-54],[-243,-107],[177,-63],[258,-143]]
    : isOrchard
    ? [[-54,-10],[-127,57],[-127,127],[127,-127],[127,-57],[189,-11],[-202,12],[312,-12]]
    : [[-93,224],[-126,246],[151,211],[196,222],[-204,-223],[109,-248],[175,151],[-302,211]];
  for (const [x,z] of entrances) {
    place('post-box', x, z, (Math.abs(z) > 235 ? PI : 0) + .08, .75);
  }

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  let patina;
  for (const [name, { geometry, instances }] of models) {
    if (!instances.length) continue;
    if (geometry.attributes.uv && !patina) {
      patina = weatheredPaint(THREE);
      patina.vertexColors = true;
    }
    const mesh = new THREE.InstancedMesh(geometry, geometry.attributes.uv ? patina : material, instances.length);
    mesh.name = 'farm-' + name;
    mesh.castShadow = mesh.receiveShadow = true;
    instances.forEach(({matrix, tint}, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, paint.setScalar(tint));
    });
    worldGroup.add(mesh);
  }
}
