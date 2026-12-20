// Harvested plots measured in map metres. A winding verge and headland separate
// each field from its neighbours. Rows run along local Z, shared with farm props.
// Center X, center Z, width, depth, yaw, crop (straw, ploughed earth, fallow).
export const parcels = [
  [-107, 97, 90, 60, -.058, 1], [-198, 79, 75, 55, -.115, 0],
  [-100, 175, 106, 80, -.05, 0], [-178, 164, 37, 105, .03, 2],
  [-28, 154, 22, 128, .026, 2], [62, 98, 76, 57, -.068, 0],
  [66, 191, 89, 61, -.035, 1], [183, 196, 58, 55, .02, 0],
  [276, 200, 104, 45, .035, 2], [406, 108, 103, 70, .073, 0],
  [397, 218, 112, 70, .09, 1], [396, 290, 136, 57, .05, 2],
  [-421, 182, 83, 144, -.14, 0], [-404, 282, 134, 45, -.033, 1],
  [-266, 276, 65, 58, -.06, 0], [-162, 278, 122, 60, .022, 1],
  [-67, 281, 51, 68, -.046, 0], [81, 282, 87, 67, .04, 2],
  [179, 287, 94, 68, -.027, 0], [277, 271, 78, 91, .071, 1],
  [-415,-166, 100, 99, .088, 1], [-390,-269, 124, 78, .046, 0],
  [-244,-278, 104, 61, .053, 1], [-151,-277, 62, 64, -.06, 0],
  [-58,-282, 73, 64, .04, 2], [88,-282, 103, 62, -.038, 1],
  [181,-272, 60, 46, .02, 0], [-234,-196, 57, 49, .03, 2],
  [-272,-125, 51, 39, -.17, 0], [139,-169, 72, 52, .135, 2],
  [282,-281, 111, 59, -.067, 2], [407,-264, 95, 84, -.06, 0]
];

// Red stores signed distance to the nearest rounded headland. The remaining
// channels carry planting direction and crop. Evaluate once, not per pixel.
export function fieldMap(THREE, bounds) {
  const {width,depth,minX,minZ} = bounds;
  const data = new Uint8Array(width * depth * 4);
  for (const [cx,cz,w,h,angle,kind] of parcels) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const r = Math.ceil(Math.hypot(w,h)/2) + 8;
    for (let z=Math.max(minZ,cz-r);z<Math.min(minZ+depth,cz+r);z++) {
      for (let x=Math.max(minX,cx-r);x<Math.min(minX+width,cx+r);x++) {
        const u = (x+.5-cx)*c+(z+.5-cz)*s, v = (z+.5-cz)*c-(x+.5-cx)*s;
        const dx = Math.abs(u) - w/2 + 6, dz = Math.abs(v) - h/2 + 6;
        const distance = 6 - (Math.sqrt(Math.max(0,dx)**2 + Math.max(0,dz)**2) + Math.min(0, Math.max(dx,dz)));
        const i = ((z-minZ)*width + (x-minX))*4;
        const value = Math.min(255,Math.round(128 + 14*distance));
        if (value <= data[i]) continue;
        data[i] = value;
        data[i+1] = Math.round(128 + s*510);
        data[i+2] = kind * 100;
        data[i+3] = Math.round((cx + 2*cz + 1200) % 127) * 2;
      }
    }
  }
  const tex = new THREE.DataTexture(data,width,depth,THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Keep tractor tracks in metres. The furrows resolve to a tonal wash as
// the camera rises so that distant terrain does not flicker or form moiré.
export const harvestShader = `
  vec4 plot = texture2D(uFieldMap, (wp - uMapMin) / uMapSize);
  float edge = (plot.r - 0.502)*18.2 + wear * 1.65 + (macroN - .5) * 4.8;
  float sine = (plot.g - .502)*.5;
  vec2 across = vec2(sqrt(1.-sine*sine),sine);
  float crossRow = dot(wp,across) + .35*sin(wp.y*.11+plot.a*6.) + .13*midN;
  float run = dot(wp,vec2(-across.y,across.x));
  float plowed = step(.19,plot.b)*(1.-step(.59,plot.b));
  float fallow = step(.59,plot.b);
  float row = crossRow*(.89+plot.a*.20);
  float rowAA = 1. - smoothstep(.16,.75,fwidth(row));
  float furrow = sin(row*6.28318)*rowAA;
  float wheel = abs(abs(mod(crossRow, 10.4)-5.2)-1.03);
  float pair = 1.-smoothstep(.095,.31+fwidth(crossRow)*.55, wheel);
  float swath = vnoise(vec2(crossRow*.36,run*.026));
  float scrape = 1. - smoothstep(.18,.55+fwidth(edge)*.38, abs(edge-1.15));
  vec3 stubble = mix(vec3(.258,.171,.072),vec3(.126,.082,.05),plowed);
  stubble = mix(stubble,vec3(.122,.139,.061),fallow);
  stubble *= .65 + .51*macroN + .20*plot.a + .46*(swath-.5) + .25*wear;
  stubble *= 1. + (.12 + .07*plowed)*furrow - .30*pair - .28*scrape;
  float openGround = smoothstep(1.,1.84,min(roadDist.r,min(roadDist.g,roadDist.b)))
        * smoothstep(.15,.7,network.a) * (1.-smoothstep(.0,.8,vBiomeB.x));
  float tilled = smoothstep(-.55,1.35,edge)*openGround;
  tilled *= .75+.25*smoothstep(.15,.54,midN + macroN*.21);
  float vergeBand = (1.-smoothstep(1.,4.,abs(edge+1.7)))*openGround;
  colField = mix(colField, colField*vec3(.44,.57,.37), vergeBand*(.75+.45*wear));
  colField = mix(colField,stubble*(.79+.19*grain),tilled);
`;
