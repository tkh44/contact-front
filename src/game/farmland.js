import { INITIAL_FORESTS, getTerrainTypeAt } from './mapData.js';
import { isOrchard, isAxle, isLaurelGate } from './scenario.js';

// Harvested plots measured in map metres. A winding verge and headland separate
// each field from its neighbours. Rows run along local Z, shared with farm props.
// Center X, center Z, width, depth, yaw, crop (straw, ploughed earth, fallow, sunflowers).
const siverskParcels = [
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

// Larger strips on the valley floor leave the three road junctions open.
// The fruit groves are real cover volumes and use their own planting grid.
const orchardParcels = [
  [-72,-37,65,47,.039,0], [-62,-94,86,51,-.078,2],
  [-67,-153,83,54,.033,0], [56,-146,76,71,-.098,1],
  [49,-85,52,33,.061,0], [85,-29,41,35,.096,2],
  [-66,146,76,74,-.048,2], [-52,82,47,38,.05,0],
  [-87,29,36,32,.040,1], [65,52,83,61,-.065,0],
  [56,120,74,51,.086,1], [70,171,64,32,-.05,2],
  [-183,-43,88,60,.061,2], [-184,-127,85,88,-.108,1],
  [174,52,73,76,.048,2], [174,141,75,91,-.063,0],
  [-285,51,131,72,-.047,0], [-268,142,119,89,.017,2],
  [255,-48,91,67,.048,0], [278,-133,123,79,-.09,1],
  [-283,-116,72,140,-.013,0], [297,114,131,124,.046,2],
  [-394,-69,112,93,.061,1], [-390,-157,103,61,-.035,2],
  [-418,106,93,142,-.12,1], [404,-105,101,139,-.086,2],
  [409,68,88,97,.065,0], [409,161,77,58,.069,1],
  [-395,268,123,72,.066,0], [-263,265,116,79,.08,1],
  [-152,273,80,73,-.026,2], [-49,272,91,72,.039,0],
  [75,261,95,73,-.031,2], [200,267,109,81,.054,1],
  [326,257,118,66,-.038,0], [436,266,68,76,.072,2],
  [-387,-269,148,76,-.07,2], [-234,-263,130,65,-.096,0],
  [-95,-267,108,73,.036,1], [61,-262,83,71,-.092,2],
  [167,-270,96,71,.04,0], [285,-271,99,84,-.032,1],
  [404,-266,116,71,.081,0]
];
// Broken Axle. The bright fields on the approaches make the dark church
// village and burned hedgerows readable from the distant command camera.
const axleParcels = [
  [-414,263,126,86,-.08,1],[-292,261,92,94,.1,2],
  [-179,262,111,82,-.12,3],[-70,283,80,60,-.06,0],
  [109,277,113,72,-.17,3],[214,273,81,78,-.07,0],
  [405,271,99,78,-.05,1],
  [-398,168,132,59,-.04,0],[-279,155,76,64,.12,2],
  [-147,176,91,52,.19,0],[-56,170,66,73,.16,1],
  [87,194,108,68,-.15,0],[170,173,45,53,.09,2],
  [255,191,91,69,.15,1],[388,132,85,70,.21,3],
  [-443,13,66,73,-.18,3],[-150,67,73,63,-.21,2],
  [-49,96,70,41,.06,3],[85,78,91,83,-.18,3],
  [207,77,74,74,.13,0],[317,117,70,53,.09,2],
  [-440,-80,64,77,.13,1],[-285,-61,73,51,.02,0],
  [-162,-44,75,64,.19,0],[-70,-45,70,49,-.14,2],
  [23,-82,84,64,.12,1],[140,-30,83,67,.21,2],
  [296,-111,121,56,-.12,3],[422,-17,90,120,.1,0],
  [-446,-235,68,91,.15,2],[-383,-151,67,94,.13,3],
  [-278,-142,67,76,-.13,2],[-172,-212,89,53,-.17,0],
  [-79,-185,74,85,-.1,3],[4,-178,75,63,.06,0],
  [149,-176,111,81,.17,2],[235,-196,58,68,.23,1],
  [430,-235,79,84,-.12,0],
  [-353,-294,114,37,.07,0],[-231,-289,93,44,-.03,2],
  [-125,-283,97,50,.04,1],[-20,-281,86,65,-.07,0],
  [130,-287,99,48,-.12,3],[275,-295,78,32,.14,0],
  [404,-296,109,35,.03,2]
];
export const parcels = isLaurelGate ? [] : isAxle ? axleParcels : isOrchard ? orchardParcels : siverskParcels;

// Use a common planting grid across adjacent circular cover volumes. Assign
// each tree to a single grove where the volumes overlap, for canopy cutaway.
export function orchardRows(grove) {
  const trees = [];
  const radius = grove.radius - 1.6;
  for (let x = Math.ceil((grove.x - radius)/7)*7; x <= grove.x + radius; x += 7) {
    for (let z = Math.ceil((grove.z - radius)/6)*6; z <= grove.z + radius; z += 6) {
      if ((x-grove.x)**2 + (z-grove.z)**2 > radius**2 || getTerrainTypeAt(x,z) !== 'forest') continue;
      const first = INITIAL_FORESTS.find(f => f.kind === 'orchard' &&
        (x-f.x)**2 + (z-f.z)**2 <= (f.radius-1.6)**2);
      if (first?.id === grove.id) trees.push({x,z});
    }
  }
  return trees;
}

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
        data[i+2] = Math.min(255, kind * 100);
        data[i+3] = Math.round((cx + 2*cz + 1200) % 127) * 2;
      }
    }
  }
  const tex = new THREE.DataTexture(data,width,depth,THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  if (parcels.length) clearTreeMargins(tex,bounds,[{trees:INITIAL_FORESTS}]);
  else tex.needsUpdate = true;
  return tex;
}

export function clearTreeMargins(tex, bounds, screens) {
  const {width,depth,minX,minZ} = bounds;
  const {data} = tex.image;
  // Subtract the woodland footprint from the cultivation mask. Leave a
  // grass headland beyond the last trunks, with a meandering plough line.
  for (const {trees} of screens) for (const {x:cx,z:cz,radius=0} of trees) {
    const r = Math.ceil(radius+18);
    for (let z=Math.max(minZ,Math.floor(cz-r)); z<Math.min(minZ+depth,cz+r); z++) {
      for (let x=Math.max(minX,Math.floor(cx-r)); x<Math.min(minX+width,cx+r); x++) {
        const i = ((z-minZ)*width + x-minX)*4;
        if (!data[i]) continue;
        const margin = 5.5 + 1.45*Math.sin(.21*x+.13*z) + .84*Math.cos(.28*z-.08*x);
        const distance = Math.hypot(x+.5-cx,z+.5-cz) - radius - margin;
        data[i] = Math.min(data[i],Math.max(0,Math.round(128+14*distance)));
      }
    }
  }
  tex.needsUpdate = true;
}

// Keep tractor tracks in metres. The furrows resolve to a tonal wash as
// the camera rises so that distant terrain does not flicker or form moiré.
export const harvestShader = `
  vec4 plot = texture2D(uFieldMap, (wp - uMapMin) / uMapSize);
  float edge = (plot.r - 0.502)*18.2 + wear * 1.65 + (macroN - .5) * 4.8;
  ${isOrchard ? `
  // Keep a turning apron through the existing breaks in the orchard hedge.
  vec2 gate = wp.x>0. ? vec2(266.,177.) : vec2(-284.,-187.);
  vec2 gateOffset = wp-gate;
  float gateDepth = -sign(gate.y)*gateOffset.y - abs(gateOffset.x)*.35;
  float gateYard = length(gateOffset*vec2(.81,.63));
  edge = min(edge,gateYard-7.7+1.7*wear);
  ` : ''}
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
  float rowFootprint = fwidth(crossRow);
  float pair = (1.-smoothstep(.095,.31+rowFootprint*.46, wheel)) *
               (1.-smoothstep(.18,.78,rowFootprint));
  float swath = vnoise(vec2(crossRow*.36,run*.026));
  float scrape = 1. - smoothstep(.18,.55+fwidth(edge)*.38, abs(edge-1.15));
  vec3 stubble = mix(vec3(.258,.171,.072),vec3(.126,.082,.05),plowed);
  stubble = mix(stubble,vec3(.122,.139,.061),fallow);
  ${isOrchard ? 'stubble *= mix(vec3(1.28,1.33,.97),vec3(.94,1.42,.92),fallow);' : ''}
  ${isAxle ? `
  // The final crop code has a warm, broken canopy over darker wheel lanes.
  float flower = smoothstep(.86,.98,plot.b);
  // Gaps in the seed heads reveal olive foliage and earth. Keep the
  // individual rows soft enough to read yellow team rings over the crop.
  float blooms = smoothstep(.26,.79,.52*midN+.30*swath+.18*microN+.14*wear);
  vec3 sunflower = mix(vec3(.111,.108,.041),vec3(.326,.225,.066),blooms);
  sunflower *= .86+.24*grain;
  furrow *= 1.-flower*(.73-.45*blooms);
  pair *= 1.-flower*.55;
  stubble = mix(stubble, sunflower, flower);
  ` : ''}
  stubble *= .65 + .51*macroN + .20*plot.a + .46*(swath-.5) + .25*wear;
  ${!isOrchard && !isAxle && !isLaurelGate ? `
  // Drainage and harvesting vary by parcel. Wide passes leave a darker
  // heel at each turn, with a few weedy, uncut strips against the hedge.
  float damp = smoothstep(.32,.72,macroN + .27*wear + .24*(plot.a-.5));
  vec3 cropTint = mix(vec3(1.17,1.02,.81),vec3(.66,.80,.62),damp);
  stubble *= mix(cropTint,vec3(.73,.66,.60)+.46*plot.a,plowed*.74);
  float headland = 1.-smoothstep(2.1,5.7,edge + .82*wear);
  float skips = smoothstep(.49,.81,swath + wear*.27 + plot.a*.11);
  float passes = smoothstep(.1,.26,abs(fract(crossRow/10.4)-.5));
  stubble *= 1. + (.16*passes-.07)*(1.-headland) - .14*headland;
  stubble = mix(stubble,meadow*grain,headland*skips*.67);
  pair *= (.49+.51*smoothstep(.2,.67,midN + .22*swath))*(1.-headland);
  furrow *= (1.-.84*headland)*(1.-.58*skips);
  ` : ''}
  stubble *= 1. + (.12 + .07*plowed)*furrow - .30*pair - .28*scrape;
  float openGround = smoothstep(1.,1.84,min(roadDist.r,min(roadDist.g,roadDist.b)))
        * smoothstep(.39,.94,network.a+.14*wear) * (1.-smoothstep(.0,.8,vBiomeB.x));
  ${!isOrchard && !isAxle && !isLaurelGate ? `
  // End the furrows at the Birch Lane gate and workshop fence.
  vec2 farmYard = abs(wp - vec2(-138.5,157.5)) - vec2(25.5,21.5);
  openGround *= smoothstep(-1.4,1.9,max(farmYard.x,farmYard.y)+wear);
  ` : ''}
  float tilled = smoothstep(-.55,1.35,edge)*openGround;
  tilled *= .75+.25*smoothstep(.15,.54,midN + macroN*.21);
  float vergeBand = (1.-smoothstep(1.,4.,abs(edge+1.7)))*openGround;
  colField = mix(colField, colField*vec3(.44,.57,.37), vergeBand*(.75+.45*wear));
  colField = mix(colField,stubble*(.79+.19*grain),tilled);
`;
