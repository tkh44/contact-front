// Canvas tactical chart for machines without WebGL. Retain the live camera
// projection so camera controls, hit tests and the normal HUD remain aligned.
import { structureImpact } from './buildingDamage.js';
import { hudPath } from './hudClip.js';
import { friendlyBlastRisk } from './blastRisk.js';
import {
  MAP_BOUNDS, setupZoneFor, ROAD_SEGMENTS, INITIAL_BUILDINGS, INITIAL_FORESTS,
  INITIAL_PROPS, PONTOON_BOUNDS, BRIDGE_BOUNDS, FORD_BOUNDS, CROSSINGS, RIVER_POLYLINE, LANDMARKS,
  getElevationAt, getRiverZCenter, getRiverHalfWidth
} from './mapData.js';

import { armorArc, assaultSeconds, canAssaultVehicle, hasContact as visibleEnemy } from './armor.js';
import { getUnitDefinition, occupiedSeats, screenedVehicle, AREA_FIRE_SECONDS, RELAY_FIRE_SECONDS, fireSolution, SIM_TICK_RATE, shotBlockPoint } from './simCore.js';
import { fireProblem, fireDelay } from './fireFeedback.js';
import { unitLabel } from './unitPlates.js';
import { mortarSupport } from './fireSupport.js';
import { isOrchard, isAxle, isLaurelGate, mapId } from './scenario.js';
import { EARTHWORKS, earthworkPoint, traverse } from './earthworks.js';
import { westRoute,eastRoute } from './axleData.js';
import { trails as laurelTrails } from './laurelGateData.js';
import { parcels, orchardRows } from './farmland.js';

// Keep service tracks visible without adding infantry trails to the vehicle network.
const chartRoads = isLaurelGate
  ? [...ROAD_SEGMENTS, ...laurelTrails.filter(t => t.kind === 'mud_road')]
  : ROAD_SEGMENTS;
const charts = new WeakMap();
const tau = Math.PI * 2;
let paper;
function chartTexture() {
  if (paper) return paper;
  paper = new OffscreenCanvas(192,192);
  const ink = paper.getContext('2d');
  const image = ink.createImageData(192,192);
  let seed = 441;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    const shade = seed < 0 ? 246 : 14;
    image.data[i] = image.data[i+1] = image.data[i+2] = shade;
    image.data[i+3] = (seed >>> 15) & 23;
  }
  ink.putImageData(image,0,0);
  return paper;
}
const colorOf = faction => faction === 'orelia' ? '#ffd568' : '#ff7966';

function drawTerrain(ctx, owner, project, W, H) {
  const state = owner._latestState;
  const focus = owner.camTarget;
  const scratch = [];
  const visible = (x, z, radius) => Math.hypot(x - focus.x, z - focus.z) <
    radius + owner.camHeight * (1.4 + W / H * .55);
  // Project long paths in short segments. If an endpoint falls behind
  // the camera, extrapolate toward the edge instead of closing across the view.
  function vertex(x, z, y = getElevationAt(x, z), move = false) {
    if (!project(x, y, z, scratch)) {
      const k = 4 / Math.max(4, Math.hypot(x - focus.x, z - focus.z));
      project(focus.x + (x - focus.x) * k, focus.y, focus.z + (z - focus.z) * k, scratch);
      scratch[0] = W / 2 + (scratch[0] - W / 2) * 4000;
      scratch[1] = H / 2 + (scratch[1] - H / 2) * 4000;
    }
    if (move) ctx.moveTo(scratch[0], scratch[1]);
    else ctx.lineTo(scratch[0], scratch[1]);
  }
  function path(points, fill, stroke, width = 1) {
    ctx.beginPath();
    for (const p of points) vertex(...p);
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function box(x, z, w, d, fill, angle = 0, stroke, y) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const point = (a, b) => [x + a * c - b * s, z + a * s + b * c, y];
    path([point(-w/2,-d/2), point(w/2,-d/2), point(w/2,d/2), point(-w/2,d/2)], fill, stroke);
  }
  function ring(x, z, rx, rz, fill, stroke, wobble = 0) {
    ctx.beginPath();
    for (let i = 0; i < 36; i++) {
      const a = i * tau / 36;
      const f = 1 + wobble * (Math.cos(7 * a + x) + Math.sin(5 * a + z));
      vertex(x + rx * Math.cos(a) * f, z + rz * Math.sin(a) * f);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  ctx.save();
  ctx.fillStyle = '#293432';
  ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const [x,z] of [[-480,-320],[480,-320],[480,320],[-480,320]]) vertex(x,z,2);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#797858';
  ctx.fillRect(0, 0, W, H);

  // Cultivated parcels, contour lines and tree crowns. All variation is
  // tied to the map, never the frame or simulation's random stream.
  if (isOrchard || isAxle) {
    ctx.fillStyle = '#737f51';
    ctx.fillRect(0, 0, W, H);
    for (const [x,z,w,d,a,kind] of parcels) {
      if (!visible(x,z,Math.hypot(w,d)*.5)) continue;
      box(x,z,w,d,['#b09a60','#896f51','#869059','#c9a442'][kind],a,'#536340');
      const c = Math.cos(a), s = Math.sin(a);
      ctx.beginPath();
      for (let u=-w/2+3; u<w/2; u+=4.5) {
        vertex(x+u*c+d*.49*s,z+u*s-d*.49*c,undefined,true);
        vertex(x+u*c-d*.49*s,z+u*s+d*.49*c);
      }
      ctx.strokeStyle = '#43381b33';
      ctx.stroke();
    }
  } else if (isLaurelGate) {
    // Appalachian gorge floor, north/south canyon rim walls, town/citadel plazas and ridge contours.
    ctx.fillStyle = '#697653';
    ctx.fillRect(0, 0, W, H);
    box(0, -289, 960, 62, '#586053', 0, '#444b41');
    box(0, 283, 960, 74, '#586053', 0, '#444b41');
    box(-288, 0, 280, 224, '#7d7a69', 0, '#5c5c4c');
    box(-28, -15, 28, 22, '#8b8471', 0, '#5f5a4d');
    box(379, -24, 94, 68, '#938a76', 0, '#625c4f');
    for (const [x,z,rx,rz,n] of [
      [-185, -168, 110, 36, 6],
      [35, -192, 92, 30, 6],
      [118, 104, 68, 56, 6],
      [376, -20, 64, 42, 3]
    ]) {
      if (!visible(x,z,rx)) continue;
      for (let i = n; i > 0; i--) ring(x,z,rx*i/n,rz*i/n,'#fff8cb08','#453e2e56',.033);
    }
  } else {
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) {
      const x = (i + .5) * 120, z = (j + .5) * 80;
      if (!visible(x,z,86)) continue;
      const tint = ['#8d815f','#777c59','#8b865e','#7e805c','#707754'][Math.abs(i * 17 + j * 7) % 5];
      box(x, z, 119, 79, tint, 0, '#555d49');
      if (owner.camHeight < 210) {
        ctx.beginPath();
        for (let k = -36; k < 40; k += 4) {
          vertex(x-58,z+k-1);
          vertex(x+58,z+k+1);
        }
        ctx.strokeStyle = '#2b392815';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    box(-49,-133,262,130,'#817c6d');
    box(154,117,96,62,'#948a73');
    for (const [x,z,rx,rz,n] of [[320,-165,153,110,10],[140,115,85,70,4]]) {
      if (!visible(x,z,rx)) continue;
      for (let i = n; i > 0; i--) ring(x,z,rx*i/n,rz*i/n,'#fff8cb08','#453e2e56',.033);
    }
  }
  for (const f of state?.forests || INITIAL_FORESTS) {
    if (!visible(f.x,f.z,f.radius+4)) continue;
    if (f.kind === 'orchard') {
      ring(f.x,f.z,f.radius,f.radius,'#556e42','#394e32',.022);
      for (const {x,z} of orchardRows(f)) {
        ring(x,z,2.36,2.36,'#8c9a51','#354d32');
      }
      continue;
    }
    ring(f.x,f.z,f.radius,f.radius,'#40543d','#364938',.05);
    for (let i = 0; i < 25; i++) {
      const r = f.radius * Math.sqrt(i / 27), a = i * 2.4 + f.x;
      const x = f.x + r * Math.sin(a), z = f.z + r * Math.cos(a);
      if (!project(x, getElevationAt(x,z), z, scratch)) continue;
      const [u,v] = scratch;
      if (u < -60 || u > W+60 || v < -60 || v > H+60) continue;
      const size = Math.max(2, Math.min(66, H * (5 + (i % 4)) / owner.camHeight));
      ctx.fillStyle = ['#354e3e','#53613e','#676c40','#41543d','#927749'][i%5];
      ctx.beginPath();
      ctx.arc(u,v,size,0,tau);
      ctx.fill();
      ctx.strokeStyle = '#283a2db5';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  if (isLaurelGate && RIVER_POLYLINE) {
    // Sample the downhill West Prong mountain river along its actual polyline
    // with perpendicular offsets so narrow gorge bends never pinch or invert.
    const samples = [];
    for (let i = 1; i < RIVER_POLYLINE.length; i++) {
      const a = RIVER_POLYLINE[i - 1], b = RIVER_POLYLINE[i];
      const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 24));
      for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
        const t = s / steps;
        samples.push({
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          y: a.bedY + (b.bedY - a.bedY) * t + 0.85,
          hw: a.halfWidth + (b.halfWidth - a.halfWidth) * t
        });
      }
    }
    const normals = samples.map((pt, i) => {
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(samples.length - 1, i + 1)];
      const tx = next.x - prev.x, tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      return [-tz / len, tx / len];
    });
    const bank = (side, pad) => samples.map((pt, i) => {
      const r = Math.max(1.2, pt.hw + pad);
      return [pt.x + side * normals[i][0] * r, pt.z + side * normals[i][1] * r, pt.y];
    });
    for (const [pad, fill] of [[4.5,'#7f7a66'],[1.8,'#a99f86'],[0,'#4c7378'],[-3,'#375d68'],[-5.5,'#2d505b']]) {
      path([...bank(1,pad), ...bank(-1,pad).reverse()], fill, '#dce1bb36');
    }
  } else if (!isOrchard && !isAxle) {
    function bank(side, pad) {
      const points = [];
      for (let x=-480; x<=480; x+=12) points.push([x,getRiverZCenter(x) + side*(getRiverHalfWidth(x)+pad),0]);
      return points;
    }
    for (const [pad, fill] of [[6,'#867d64'],[2,'#b1a184'],[0,'#527171'],[-4,'#395863'],[-10,'#304e5a']]) {
      path([...bank(1,pad), ...bank(-1,pad).reverse()], fill, '#dce1bb36');
    }
    box(-312,0,19,88,'#77847d',0,'#b3b297',.2);
    for (let z=-32; z<=32; z+=16) box(-326,z,9,3,'#494e48',0,'#aeaa93',1);
  }
  for (const outer of [true, false]) for (const road of chartRoads) {
    const {x1,z1,x2,z2,halfWidth,kind} = road;
    const length = Math.hypot(x2-x1,z2-z1);
    const angle = Math.atan2(z2-z1,x2-x1);
    const color = outer ? '#a2997b' : kind === 'asphalt' ? '#494f4c' : kind === 'mud_road' ? '#978366' : '#68695f';
    const n = Math.ceil(length / 45);
    const r = halfWidth + (outer ? 1.25 : 0);
    const dx = Math.sin(angle) * r, dz = -Math.cos(angle) * r;
    const edge = sign => Array.from({ length:n+1 }, (_,i) => [
      x1+(x2-x1)*i/n+sign*dx, z1+(z2-z1)*i/n+sign*dz
    ]);
    path([...edge(1), ...edge(-1).reverse()],color);
  }
  if (isOrchard) {
    for (let z=-315; z<320; z+=10) {
      if (visible(0,z,10) && Math.abs(z)>13 && Math.abs(Math.abs(z)-205)>9) box(0,z,.32,4.8,'#e3d3a7bf');
    }
  } else if (isAxle || isLaurelGate) {
    for (const {x1,z1,x2,z2,kind} of ROAD_SEGMENTS) {
      if (kind!=='asphalt') continue;
      ctx.setLineDash([6,6]);
      path([[x1,z1],[x2,z2]],null,'#f7d18b99',1.5);
      ctx.setLineDash([]);
    }
  }
  if (isLaurelGate) {
    // Unpaved ridge switchbacks and Mynatt Ravine infantry trail.
    for (const {x1,z1,x2,z2,kind} of laurelTrails) {
      if (kind === 'mud_road') continue;
      ctx.setLineDash([7,5]);
      path([[x1,z1],[x2,z2]], null, '#cbb98bcc', 2.4);
      ctx.setLineDash([]);
    }
    // Laurel Gate's five oriented crossings over the West Prong river.
    for (const c of CROSSINGS) {
      if (!visible(c.x, c.z, c.length + 10)) continue;
      if (c.kind === 'bridge') {
        box(c.x + 2, c.z + 2, c.length + 1, c.width + 1, '#1e333b7a', c.yaw, null, Math.max(0, c.deckY - 2));
        box(c.x, c.z, c.length, c.width, '#565954', c.yaw, '#d8ceb2', c.deckY);
        const wallColor = c.id === 'c1_ccc_bridge' ? '#a69d86' : '#73766e';
        for (const side of [-1, 1]) {
          const off = side * (c.width * 0.5 - 0.85);
          box(c.x - c.sin * off, c.z + c.cos * off, c.length, 1.5, wallColor, c.yaw, '#dfd8c0', c.deckY + 0.6);
        }
      } else if (c.footOnly) {
        box(c.x + 1.5, c.z + 1.5, c.length, c.width + 0.8, '#1e333b66', c.yaw, null, Math.max(0, c.deckY - 1.5));
        box(c.x, c.z, c.length, c.width, '#5d7372', c.yaw, '#c9e3dc', c.deckY);
        for (let along = -c.halfLength + 5; along < c.halfLength; along += 6) {
          box(c.x + c.cos * along, c.z + c.sin * along, 0.9, c.width, '#cfe6df', c.yaw, null, c.deckY + 0.2);
        }
      } else {
        box(c.x, c.z, c.length, c.width, '#778579', c.yaw, '#c3d5c3', c.deckY);
        for (let along = -c.halfLength + 5; along <= c.halfLength - 5; along += 7) {
          box(c.x + c.cos * along, c.z + c.sin * along, 2.2, c.width * 0.72, '#99a39588', c.yaw, null, c.deckY + 0.1);
        }
      }
    }
    // Laurel Gate Stone Arch landmark straddling US-441 at (-28, 6).
    const arch = LANDMARKS?.gatewayArch;
    if (arch && visible(arch.x, arch.z, 26)) {
      const baseY = getElevationAt(arch.x, arch.z);
      box(arch.x + 2, arch.z + 2, 5.5, 24, '#1b241d66', 0, null, baseY);
      for (const side of [-1, 1]) {
        box(arch.x, arch.z + side * 9.8, 6.2, 4.6, '#8f8776', 0, '#dcd4bd', baseY + 3.2);
      }
      box(arch.x, arch.z, 4.6, 23.6, '#a59c87', 0, '#e8e0c9', baseY + 6.5);
    }
  } else if (mapId === 'siversk') {
    const {centerX, minX, maxX, minZ, maxZ, deckY} = PONTOON_BOUNDS;
    box(centerX,(minZ+maxZ)/2,maxX-minX,maxZ-minZ,'#787964',0,'#f4db9e',deckY);
    for (let z=minZ+4; z<maxZ; z+=8) box(centerX,z,maxX-minX,.72,'#3a413d',0,null,deckY);
    // Deck, girders and their cast shadows.
    box(3,3,21,92,'#1e333b90',0,null,0);
    box(0,0,20,92,'#4d5657',0,'#d1c9aa',4.5);
    for (const side of [-1,1]) {
      box(side*9,0,1.7,92,'#293b40',0,'#b3b5a6',4.7);
      const x = side*9;
      for (let z=-44; z<=44; z+=11) {
        box(x,z,2.7,2.5,'#171f22',0,'#a8aa9d',5);
        if (z < 44) path([[x,z,5],[x,z,11],[x,z+11,5]],null,'#27383a',2);
      }
      path([[x,-44,11],[x,44,11]],null,'#a3b3ac',2);
      for (let z=-300; z<=300; z+=20) {
        if (visible(0,z,16) && Math.abs(Math.abs(z)-235)>14) {
          path([[side*7.3,z],[side*7.3,z+20]],null,'#e8dfbe70',1.2);
        }
      }
    }
    for (let z=-315; z<320; z+=10) {
      if (visible(0,z,10) && Math.abs(Math.abs(z)-235)>9) box(0,z,.28,4.8,'#d5cab1ac');
    }
  }
  // Surveyed earthworks are public, unlike the troops occupying them.
  for (const w of EARTHWORKS) {
    if (!visible(w.x,w.z,w.rx+5)) continue;
    if (w.kind==='crater') {
      ring(w.x,w.z,w.rx*1.22,w.rz*1.22,'#927653','#d9b882');
      ring(w.x,w.z,w.rx*.82,w.rz*.82,'#433929');
    } else {
      const edge=side=>Array.from({length:15},(_,i)=>{
        const x=(i/7-1)*w.rx;
        const p=earthworkPoint(w,x,traverse(w,x)+side*w.rz);
        return [p.x,p.z];
      });
      const ditch=w.kind==='ditch';
      path([...edge(-1),...edge(1).reverse()],ditch?'#25372e':'#342d24',ditch?'#9ec7aa':'#f4ce8d',1.5);
    }
  }
  for (const b of state?.buildings || INITIAL_BUILDINGS) {
    if (b.passable || !visible(b.x,b.z,45)) continue;
    const {x,z,width:w,depth:d,rotY:a} = b;
    if (b.state === 'rubbled') { box(x,z,w,d,'#554c43',a,'#b19479'); continue; }
    if (b.kind === 'windmill') {
      ring(x+2,z+3,5.3,5.3,'#24291975');
      ring(x,z,5.2,5.2,'#a3472b','#e6d7ac');
      for (const a of [.68, .68 + Math.PI/2]) {
        box(x,z,17,1.34,'#f4e6c4',a,'#59422d',getElevationAt(x,z)+7);
      }
      continue;
    }
    const floor = getElevationAt(x,z), h = Math.min(5,b.height*.36);
    box(x+h*.68,z+h*.72,w+1,d+1,'#2527197d',a, null,floor);
    box(x,z,w,d,'#433e35',a,'#352e29',floor);
    box(x,z,w,d,b.kind==='house'?'#875f4d':b.kind==='bunker'?'#8d8d81':'#aba48f',a,'#ddd3b4',floor+h);
    box(x,z,w-1.5,.6,'#443c36a0',a,null,floor+h+.04);
    if (b.kind === 'silo') for (const dx of [-9,0,9]) for (const dz of [-5,5]) {
      ring(x+dx,z+dz,4,4,'#c3bcab','#5e594e');
    }
  }
  for (const p of state?.props || INITIAL_PROPS) {
    if (!visible(p.x,p.z,8)) continue;
    const truck = p.kind === 'wreck_truck', crate = p.kind === 'crates';
    box(p.x,p.z,truck ? 2.7 : crate ? 3 : 4.3,truck ? 6 : crate ? 2.5 : 1,
      truck ? '#382e29' : crate ? '#62543d' : '#aa9d7d',p.rotY,'#312e24');
    if (crate || truck) box(p.x,p.z,2,1.5,truck ? '#766154' : '#b5a570',p.rotY);
  }

  ctx.beginPath();
  for (let x=-450; x<=450; x+=50) for (let z=-320; z<=320; z+=40) {
    vertex(x,z,undefined,z === -320);
  }
  for (let z=-300; z<=300; z+=50) for (let x=-480; x<=480; x+=40) {
    vertex(x,z,undefined,x === -480);
  }
  ctx.strokeStyle = '#edebce2b';
  ctx.lineWidth = .8;
  ctx.stroke();
  if (typeof OffscreenCanvas === 'function') {
    ctx.fillStyle = ctx.createPattern(chartTexture(),'repeat');
    ctx.fillRect(0,0,W,H);
  }
  const shade = ctx.createRadialGradient(W*.5,H*.46,H*.14,W*.5,H*.46,Math.hypot(W,H)*.56);
  shade.addColorStop(0,'#202c2000');
  shade.addColorStop(1,'#10212455');
  ctx.fillStyle = shade;
  ctx.fillRect(0,0,W,H);
  if (state?.phase === 'deploy') {
    const zone = setupZoneFor(owner.playerFaction,state.campaign?.chapter);
    if (zone) {
      const tint = colorOf(owner.playerFaction);
      const forward = owner.playerFaction === 'orelia' && state.campaign?.chapter !== 4;
      const vertical = isLaurelGate;
      const front = vertical ? (forward ? zone.maxX : zone.minX) : (forward ? zone.minZ : zone.maxZ);
      path([[zone.minX,zone.minZ],[zone.maxX,zone.minZ],[zone.maxX,zone.maxZ],[zone.minX,zone.maxZ]],tint+'22');
      ctx.setLineDash([12,6]);
      path([[zone.minX,zone.minZ],[zone.maxX,zone.minZ],[zone.maxX,zone.maxZ],[zone.minX,zone.maxZ],[zone.minX,zone.minZ]],null,tint+'aa',1.8);
      ctx.setLineDash([]);
      path(vertical ? [[front,zone.minZ],[front,zone.maxZ]] : [[zone.minX,front],[zone.maxX,front]],null,tint,3);
    }
  }
  ctx.restore();
}

// Overprint the three surveyed lanes after the terrain wash, underneath
// contacts and orders. Pier caps remain visible at 260px. A broken line
// denotes the shallows, paired kerbs a road deck, crosspieces a pontoon.
function drawSiverskCrossings(ctx) {
  ctx.save();
  const { minX, minZ } = MAP_BOUNDS;
  for (const lane of [FORD_BOUNDS,BRIDGE_BOUNDS,PONTOON_BOUNDS]) {
    const x = lane.minX-minX, y = lane.minZ-minZ;
    const w = lane.maxX-lane.minX, h = lane.maxZ-lane.minZ;
    const ford = lane === FORD_BOUNDS, pontoon = lane === PONTOON_BOUNDS;
    const ink = ford ? '#c1d9cf' : pontoon ? '#a4dacd' : '#d9d1ac';
    ctx.fillStyle = ford ? '#435c5c' : pontoon ? '#41605a' : '#505450';
    ctx.fillRect(x,y,w,h);
    ctx.fillStyle = ink;
    if (pontoon) {
      for (let dz=7; dz<h-3; dz+=8) ctx.fillRect(x,y+dz,w,1.4);
    }
    if (ford) ctx.setLineDash([5,5]);
    ctx.strokeStyle = ink;
    ctx.lineWidth = ford ? 3 : 2.5;
    ctx.beginPath();
    for (const edge of [x,x+w]) {
      ctx.moveTo(edge,y);
      ctx.lineTo(edge,y+h);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    for (const end of [y,y+h]) {
      ctx.fillRect(x-4,end-1.8,w+8,3.6);
    }
  }
  ctx.restore();
}

// Overprint Laurel Gate's five oriented West Prong crossings and stone arch
// after the dark operations wash so routes remain legible at minimap scale.
function drawLaurelCrossings(ctx) {
  ctx.save();
  const { minX, minZ } = MAP_BOUNDS;
  for (const c of CROSSINGS) {
    ctx.save();
    ctx.translate(c.x - minX, c.z - minZ);
    ctx.rotate(c.yaw);
    const hl = c.halfLength, hw = c.halfWidth;
    const ford = c.kind === 'ford' && !c.footOnly;
    const foot = Boolean(c.footOnly);
    const ink = foot ? '#a4dacd' : ford ? '#c1d9cf' : '#d9d1ac';
    ctx.fillStyle = foot ? '#41605a' : ford ? '#435c5c' : '#505450';
    ctx.fillRect(-hl, -hw, c.length, c.width);
    ctx.fillStyle = ink;
    if (foot) {
      for (let dx = -hl + 5; dx < hl - 2; dx += 6) ctx.fillRect(dx, -hw, 1.4, c.width);
    }
    if (ford) ctx.setLineDash([5, 5]);
    ctx.strokeStyle = ink;
    ctx.lineWidth = ford ? 3 : foot ? 2 : 2.5;
    ctx.beginPath();
    for (const edge of [-hw, hw]) {
      ctx.moveTo(-hl, edge);
      ctx.lineTo(hl, edge);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    for (const end of [-hl, hl]) {
      ctx.fillRect(end - 1.8, -hw - 3.5, 3.6, c.width + 7);
    }
    ctx.restore();
  }
  const arch = LANDMARKS?.gatewayArch;
  if (arch) {
    const ax = arch.x - minX, az = arch.z - minZ;
    ctx.fillStyle = '#ddd3b4';
    ctx.fillRect(ax - 2.5, az - 12, 5, 24);
    ctx.fillStyle = '#5a5549';
    ctx.fillRect(ax - 1.4, az - 7.5, 2.8, 15);
  }
  ctx.restore();
}

// Both sizes of the order map use the same terrain and exact setup limits as
// the battlefield. Only cache static ground, never contacts or smoke.
const orderCharts = new WeakMap();
export function drawOrderTerrain(ctx, state, playerFaction) {
  const {width, height} = ctx.canvas;
  const key = [width, height, state.phase, state.campaign?.chapter, playerFaction, ...state.buildings.map(b => b.state)].join('|');
  const cached = orderCharts.get(ctx);
  if (cached?.key === key) {
    if (cached.canvas) ctx.drawImage(cached.canvas, 0, 0, width, height);
    else ctx.putImageData(cached.image, 0, 0);
    return;
  }
  const {width:w, depth:h, minX, minZ} = MAP_BOUNDS;
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : null;
  const dst = canvas?.getContext('2d') || ctx;
  dst.save();
  if (!canvas) dst.scale(width / w, height / h);
  drawTerrain(dst, { _latestState: state, playerFaction, camTarget:{x:0,z:0}, camHeight:h },
    (x, y, z, out) => {
      out[0] = x - minX;
      out[1] = z - minZ;
      return true;
    }, w, h);
  dst.fillStyle = '#101c19a1';
  dst.fillRect(0, 0, w, h);
  if (mapId === 'siversk') drawSiverskCrossings(dst);
  else if (isLaurelGate) drawLaurelCrossings(dst);
  if (state?.phase === 'deploy') {
    const zone = setupZoneFor(playerFaction,state.campaign?.chapter);
    if (zone) {
      const tint = colorOf(playerFaction);
      const zx = zone.minX - minX, zy = zone.minZ - minZ;
      const zw = zone.maxX - zone.minX, zh = zone.maxZ - zone.minZ;
      const forward = playerFaction === 'orelia' && state.campaign?.chapter !== 4;
      const vertical = isLaurelGate;
      const frontX = (forward ? zone.maxX : zone.minX) - minX;
      const frontY = (playerFaction === 'orelia' ? zone.minZ : zone.maxZ) - minZ;
      dst.fillStyle = tint + '26';
      dst.fillRect(zx, zy, zw, zh);
      dst.setLineDash([14, 7]);
      dst.lineWidth = 2.4;
      dst.strokeStyle = tint + 'cc';
      dst.strokeRect(zx + 1, zy + 1, zw - 2, zh - 2);
      dst.setLineDash([]);
      dst.lineWidth = 4.2;
      dst.strokeStyle = tint;
      dst.beginPath();
      if (vertical) {
        dst.moveTo(frontX, zy);
        dst.lineTo(frontX, zy + zh);
      } else {
        dst.moveTo(zx, frontY);
        dst.lineTo(zx + zw, frontY);
      }
      dst.stroke();
      dst.font = '700 20px system-ui, sans-serif';
      dst.fillStyle = tint + 'dd';
      dst.textBaseline = 'top';
      dst.fillText('SETUP ZONE', zx + 14, zy + 10);
    }
  }
  if (isAxle) {
    dst.setLineDash([13,7]);
    dst.lineWidth = 4.8;
    dst.lineJoin = 'round';
    dst.strokeStyle = '#9af4cfdf';
    for (const route of [westRoute,eastRoute.slice(2)]) {
      dst.beginPath();
      for (const p of route) dst.lineTo(p.x-minX,p.z-minZ);
      dst.stroke();
    }
  }
  dst.restore();
  if (canvas) {
    ctx.drawImage(canvas, 0, 0, width, height);
    orderCharts.set(ctx, {key, canvas});
  } else orderCharts.set(ctx, {key, image:ctx.getImageData(0, 0, width, height)});
}

// Shared sight lines for the WebGL HUD, canvas battlefield and operations
// map. Never follow a contact through fog, even for an order queued on pause.
export { visibleEnemy };

// Share one contact filter between Follow, the 3D HUD and the operations
// chart. An order to attack a unit does not prove it is currently firing.
export function combatContacts(state, own) {
  const links = [];
  if (!own.alive || !state || state.done) return links;
  for (const foe of state.units) {
    if (!visibleEnemy(own.faction,foe)) continue;
    const outgoing = !own.holdFire && (own.autoTargetId === foe.id || own.fireOrder?.targetUnitId === foe.id);
    const incoming = !foe.holdFire && foe.firingRevealTicks > 0 && foe.autoTargetId === own.id;
    if (!incoming && !outgoing) continue;
    links.push({own,foe,incoming,outgoing,distance:Math.hypot(foe.x-own.x,foe.z-own.z)});
  }
  return links.sort((a,b) => Number(b.outgoing)-Number(a.outgoing) || a.distance-b.distance);
}

// Two short marks read as an exchange even when both units share the same
// line. Leave the middle of a long sightline free for movement and fire orders.
export function drawEngagements(ctx,state,selection,project,tag,width,height,chart = false) {
  const links = [];
  for (const unit of selection) {
    const contacts = combatContacts(state,unit);
    for (const contact of contacts.slice(0,3)) {
      // The hull warning already marks this particular inbound shot. Keep
      // other engagements, return fire and the operations chart unchanged.
      if (!chart && contact.incoming && state.projectiles?.some(p=>p.kind==='atgm' && p.warned &&
          p.targetUnitId===unit.id && p.attackerId===contact.foe.id)) {
        if (!contact.outgoing) continue;
        contact.incoming=false;
      }
      links.push(contact);
    }
    if (links.length >= 6) break;
  }
  if (!links.length) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  const labeled = new Set();
  const stroke = (color, weight) => {
    ctx.lineWidth = weight+2.6;
    ctx.strokeStyle = '#101410dd';
    ctx.stroke();
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  for (const {own,foe,incoming,outgoing,distance} of links.slice(0,6)) {
    const a = project(own), b = project(foe);
    const dx = b.x-a.x, dy = b.y-a.y, len = Math.hypot(dx,dy);
    if (!a.visible || !b.visible || len < 23) continue;
    const off = p => p.obscured || p.x < 0 || p.x > width || p.y < 0 || p.y > height;
    if (off(a) && off(b)) continue;
    const alert = '#ff886c', friendly = '#fff1a7';
    ctx.save();
    ctx.translate(a.x,a.y);
    ctx.rotate(Math.atan2(dy,dx));
    const arrow = (at,dir,color) => {
      const size = chart ? 5 : 6;
      ctx.beginPath();
      ctx.moveTo(at-dir*size,size*.74);
      ctx.lineTo(at,0);
      ctx.lineTo(at-dir*size,-size*.74);
      ctx.moveTo(at,0);
      ctx.lineTo(at-dir*Math.min(24,len*.23),0);
      stroke(color,2);
    };
    const inset = Math.min(.29*len,chart ? 20 : 39);
    if (incoming) arrow(inset,-1,alert);
    if (outgoing) arrow(off(b) ? Math.min(len-inset,inset+38) : len-inset,1,friendly);
    if (!off(b)) {
      // Bracket the source of fire at the far end, even in a mutual duel.
      if (incoming) {
        ctx.beginPath();
        ctx.arc(len,0,chart ? 8 : 15,Math.PI*.62,Math.PI*1.38);
        stroke(alert,2.2);
      }
      if (len > 85 && !own.fireOrder) {
        ctx.beginPath();
        ctx.moveTo(inset,0);
        ctx.lineTo(len-inset,0);
        ctx.setLineDash([2,8]);
        stroke(incoming ? '#ff9a82a8' : '#fff1a7aa',1);
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
    if (labeled.has(foe.id) || labeled.size >= 2 || selection.length > 2) continue;
    if (chart || off(b)) {
      const color = incoming ? alert : friendly;
      const type = incoming && outgoing ? 'DUEL' : incoming ? 'INCOMING' : 'TARGET';
      const caption = type + '  ·  ' + unitLabel(foe) + '  ' + Math.round(distance) + ' m';
      // An off-screen contact still has a direction, not a screen position.
      // Anchor its label along that bearing near the selected unit.
      const t = Math.min(.8,105/len);
      const pos = chart ? b : {
        x:Math.max(12,Math.min(width-12,a.x+dx*t)),
        y:Math.max(12,Math.min(height-12,a.y+dy*t))
      };
      tag(pos,caption,color,false,16);
      labeled.add(foe.id);
    }
  }
  ctx.restore();
}

// Both views use the same clock. Leaving a crew selected is optional after
// firing. Never show the other side's flight plans through the fog of war.
function drawMortarTiming(ctx, state, side, project, tag, suggestion, aim) {
  const marker = (x,z,progress,color,label,risk) => {
    const p = project(x,z);
    if (!p.visible) return;
    ctx.save();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#101b20df';
    ctx.beginPath();
    ctx.arc(p.x,p.y,13,0,tau);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x,p.y,13,-tau/4,tau*(progress-.25));
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x,p.y,3,0,tau);
    ctx.fill();
    ctx.restore();
    if (label) tag(p,label,color,risk,24);
  };
  if (suggestion) {
    const near = aim && Math.hypot(aim.x-suggestion.x,aim.z-suggestion.z)<20;
    marker(suggestion.x,suggestion.z,1,'#71cafc',near ? '' : 'SCREEN HERE',false);
  }
  // Two rounds may overlap in flight. Keep one clock per tube, but do
  // not let a safe first round hide a dangerous second one.
  let flights;
  for (const p of state.projectiles || []) {
    if (p.kind !== 'mortar' || p.faction !== side) continue;
    const risk = !p.smoke && friendlyBlastRisk(state,side,p.aimX,p.aimZ,p.radius);
    const prev = flights?.get(p.attackerId);
    if (!prev || (risk && !prev.risk) || (risk===prev.risk && p.ttl<prev.p.ttl))
      (flights ??= new Map()).set(p.attackerId,{p,risk});
  }
  if (!flights) return;
  for (const {p,risk} of flights.values()) {
    const label = (p.smoke ? 'SMOKE' : 'HE') + ' · ' + (p.ttl/SIM_TICK_RATE).toFixed(1) + 's' +
      (risk ? ' · FRIENDLIES' : '');
    marker(p.aimX,p.aimZ,1-p.ttl/p.durationTicks,risk ? '#ff907b' : p.smoke ? '#a3d8ff' : '#ffca79',label,risk);
  }
}

export function vehicleAssaultPreview(state,side,units,target) {
  const squad=units.find(canAssaultVehicle);
  if (!squad) return {label:'NO CHARGE',risk:true};
  if (['Cowering','Pinned','Panicked','Routed'].includes(squad.moraleState)) return {label:'SQUAD SUPPRESSED',risk:true};
  if (screenedVehicle(state,target,side)) return {label:'ESCORTED · PIN INFANTRY',risk:true};
  if (target.speed>.7) return {label:'MOVING · MAY ESCAPE',risk:true};
  return {label:'CLOSE ASSAULT · '+assaultSeconds(squad)+'s',risk:false};
}

// An assisted burst expires on its last firing tick, inclusively.
export function relaySeconds(order,tick) {
  return Math.max(0,Math.ceil((order.untilTick-tick+1)/SIM_TICK_RATE));
}

// Both maps preview the same fixed terrain point and the same idle tube.
// A range reference is useful even when no tube can reach the cursor, but
// it must never be treated as the crew approved for that point.
export function mortarPreview(state, side, orders, mode, point) {
  if (mode !== 'MORTAR_HE' && mode !== 'MORTAR_SMOKE') return null;
  const target = point ? {x:point.x, z:point.z} : null;
  const result = mortarSupport(state,side,orders,mode,target);
  const rangeCrew = result.crew || (result.ready ? mortarSupport(state,side,orders,mode).crew : null);
  const aim = target && {...target,mode,crewId:result.crew?.id ?? null};
  return {...result, rangeCrew, aim};
}

export function drawFireLanes(ctx, state, units, pending, aim, project, tag, side, suggestion, support) {
  if (support) {
    units = support.crew ? [support.crew] : [];
    aim = support.aim && {x:support.aim.x,z:support.aim.z,smoke:support.aim.mode==='MORTAR_SMOKE'};
  }
  drawMortarTiming(ctx, state, side, project, tag, suggestion, aim);
  if (support && !aim) return;
  if (support && !support.crew) {
    const p = project(aim.x,aim.z);
    if (p.visible) {
      ctx.save();
      ctx.strokeStyle='#ff907b';
      ctx.lineWidth=2;
      ctx.beginPath();
      for (const sign of [-1,1]) {
        ctx.moveTo(p.x-6,p.y+6*sign);
        ctx.lineTo(p.x+6,p.y-6*sign);
      }
      ctx.stroke();
      ctx.restore();
      tag(p,support.reason,'#ff907b',true,20);
    }
    return;
  }
  const lanes = [];
  for (const u of units) {
    let order = u.fireOrder;
    if (order?.untilTick && order.untilTick < state.tick) order = null;
    for (const cmd of pending) {
      if (!cmd.unitIds?.includes(u.id)) continue;
      if (cmd.cmd === 'SET_HOLD_FIRE' && cmd.holdFire) order = null;
      if (cmd.cmd !== 'ORDER_UNITS') continue;
      if (cmd.orderType === 'FIRE' || cmd.orderType === 'SMOKE_FIRE') order = cmd;
      else if (!cmd.queue) order = null;
    }
    const preview = Boolean(aim);
    if (!preview && !order) continue;
    // The accepted relay is a fixed firing point. Keep its identity for
    // link validation, even after the original contact disappears.
    const point = aim || (order.relay ? order : order.targetUnitId
      ? state.units.find(t => t.id === order.targetUnitId && visibleEnemy(u.faction,t)) : {x:order.x,z:order.z});
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) continue;
    const smoke = preview ? !!aim.smoke : order.orderType === 'SMOKE_FIRE';
    const solution = support?.solution || fireSolution(state, u, point, smoke ? 'SMOKE_FIRE' : 'FIRE');
    if (u.moraleState === 'Panicked' || u.moraleState === 'Routed') solution.reason = 'RETREATING';
    const planned = !preview && order.cmd === 'ORDER_UNITS';
    const ordnance = u.crewWeapon === 'mortar' || u.crewWeapon === 'gun';
    // Focus fire can still launch HE. Show the same maximum miss as the
    // automatic gunner allows, including on a selected infantry contact.
    const tankHE = u.modelKey === 'tank' && u.ammo > 0 && !point.isVehicle;
    const radius = tankHE ? 13.5 : solution.breachShot ? 13 : solution.radius;
    const scatter = tankHE ? 9 : solution.breachShot ? 3 : solution.scatter || 0;
    const danger = !smoke && !solution.reason && (ordnance || solution.breachShot || tankHE) &&
      friendlyBlastRisk(state,u.faction,point.x,point.z,radius+scatter);
    lanes.push({u,point,solution,planned,danger,smoke,ordnance,radius,scatter});
  }
  if (!lanes.length) return;

  ctx.save();
  const marked = new Set();
  const ready = lanes.filter(l => !l.solution.reason);
  const assisted = ready.filter(l => l.solution.relay);
  const lead = ready[0] || lanes[0];
  // Draw the successful shot first so a blocked squad cannot color a shared
  // footprint red when a different weapon actually has a clear line.
  if (lead !== lanes[0]) {
    lanes.splice(lanes.indexOf(lead),1);
    lanes.unshift(lead);
  }
  for (const lane of lanes) {
    const { u, point, solution, planned, smoke, ordnance, radius, scatter } = lane;
    const { range, reason } = solution;
    const source = project(u.x,u.z,u.y), end = project(point.x,point.z,point.y);
    const risk = lane.danger || (lane === lead && aim && ready.some(other => other.danger));
    const color = reason || risk ? '#ff967c' : smoke ? '#a3d8ff' : aim ? '#94f1c9' : planned ? '#ffbf7d' : '#ff805b';
    const stroke = (dash, width) => {
      ctx.setLineDash(dash);
      ctx.strokeStyle = '#161614cf';
      ctx.lineWidth = width+2;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const blocked = aim && ['RIDGE','WOODS','BLOCKED'].includes(reason)
      ? shotBlockPoint(state,u,solution.target) : null;
    let start = source;
    if (blocked) {
      const stop = project(blocked.x,blocked.z);
      hudPath(ctx,[source,stop]);
      ctx.strokeStyle = '#94f1c9';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(stop.x,stop.y,4.5,0,tau);
      ctx.fillStyle = '#ff967c';
      ctx.fill();
      if (lane === lead && stop.visible && Math.hypot(end.x-stop.x,end.y-stop.y)>78)
        tag(stop,'BLOCKED AT ' + Math.round(Math.hypot(blocked.x-u.x,blocked.z-u.z)) + ' m',color,true,20);
      start = stop;
    }
    // Keep ordinary mortar arcs. A point near or behind the eye can turn
    // a short shot into millions of canvas dashes, so clip that lane first.
    const safeArc = p => !p.clip || (p.visible && Math.max(Math.abs(p.x),Math.abs(p.y)) < 16384);
    if (u.crewWeapon === 'mortar' && !reason && safeArc(source) && safeArc(end)) {
      ctx.beginPath();
      ctx.moveTo(source.x,source.y);
      const arc = Math.min(94,Math.hypot(end.x-source.x,end.y-source.y)*.22);
      ctx.quadraticCurveTo((source.x+end.x)/2,(source.y+end.y)/2-arc,end.x,end.y);
    } else hudPath(ctx,[start,end]);
    stroke(reason ? [3,5] : planned ? [11,4,2,4] : u.crewWeapon === 'mortar' ? [6,4] : [], 1.8);

    // Preserve distinct rings when weapons have different effect radii.
    const key = [point.x,point.z,radius,scatter].join('/');
    if (!end.visible || marked.has(key)) continue;
    marked.add(key);
    let gap = 19;
    if (radius > 0) {
      const ring = r => {
        const points = [];
        for (let i=0; i<40; i++) {
          const a = i*tau/40;
          const p = project(point.x+r*Math.cos(a),point.z+r*Math.sin(a));
          points.push(p);
          if (!p.clip || p.visible) gap = Math.max(gap,end.y-p.y+6);
        }
        hudPath(ctx,points,true);
      };
      ring(radius);
      ctx.fillStyle = color+'1c';
      ctx.fill();
      stroke(planned ? [5,4] : [], 1.45);
      if (scatter > 0 && (!smoke || support) && !reason) {
        ring(radius + scatter);
        stroke([3,5],1);
      }
    }
    ctx.beginPath();
    for (const sign of [-1,1]) {
      ctx.moveTo(end.x+3*sign,end.y);
      ctx.lineTo(end.x+10*sign,end.y);
      ctx.moveTo(end.x,end.y+3*sign);
      ctx.lineTo(end.x,end.y+10*sign);
    }
    stroke([],1.8);
    if (lane !== lead && (aim || marked.size > 3)) continue;
    const focused = Boolean(point.id) && !solution.relay;
    const problem = fireProblem(state,u,point,solution,blocked);
    const salvo = ordnance && (!focused || u.crewWeapon === 'mortar');
    const rounds = !aim && !planned ? u.fireOrder.roundsLeft : Math.min(u.ammo,2);
    let label = smoke ? 'SMOKE' : salvo ? 'HE ×' + rounds : u.coaxAmmo && !u.ammo ? 'COAX MG' : focused ? 'FOCUS FIRE' : 'AREA FIRE';
    const siteId=solution.target?.garrisonBuildingId;
    const structure=siteId && state.buildings.find(b=>b.id===siteId && !b.passable && b.state!=='rubbled' &&
      (state.battlefieldVersion>=6 || b.kind==='bunker'));
    if (solution.breachShot) label='THERMOBARIC ×1';
    if (solution.sniperShot && units.length === 1) label = 'SNIPER';
    if (point.isVehicle && u.maxRockets) label = 'AT ×' + u.rockets + ' · ' + armorArc(point,u.x,u.z).toUpperCase();
    if (point.isVehicle && salvo && point.speed>.7) label += ' · MOVING';
    if (support) {
      const call = u.id.split('_').pop().padStart(2,'0') + ' ' + unitLabel(u);
      label = call + ' · ' + (smoke ? 'SMOKE ×1' : label) +
        ' · ' + solution.flightSeconds.toFixed(1) + 's flight · ±' + Math.ceil(solution.scatter) + ' m';
    } else if (aim && assisted.length && assisted.length < ready.length) {
      label = (ready.length-assisted.length)+' DIRECT · '+assisted.length+' SUPPRESS ONLY';
    } else if (solution.relay && !problem) {
      const seconds = aim || planned ? RELAY_FIRE_SECONDS : relaySeconds(u.fireOrder,state.tick);
      const sources = aim && assisted.some(l=>l.solution.relay!==solution.relay)
        ? 'DRONE + RECON' : solution.relay.toUpperCase();
      label = (planned ? 'PLANNED · ' : '') + sources + ' · SUPPRESS ONLY · ' + seconds + ' s';
      if (aim && units.length>1) label += ' · ' + ready.length + '/' + units.length;
      else if (aim) label += ' · ' + Math.round(Math.hypot(u.x-point.x,u.z-point.z)) + ' m';
    } else if (aim) {
      const meters = Math.round(Math.hypot(u.x-point.x,u.z-point.z));
      if (problem) label = problem;
      else if (units.length > 1) label += '  ' + ready.length + '/' + units.length;
      else if (ordnance) label += '  ·  ' + solution.flightSeconds.toFixed(1) + ' s flight';
      else if (!focused && !solution.breachShot) label += '  ' + AREA_FIRE_SECONDS + ' s';
      label += '  ·  ' + meters + ' m' + (range ? ' / ' + (solution.minRange ? solution.minRange+'–' : '') + Math.round(range) + ' m' : '');
    } else if (planned) label = 'PLANNED  ·  ' + (problem || label);
    else if (problem) label = problem;
    else if (!focused && !ordnance && !solution.breachShot) label += '  ·  ' + Math.ceil((u.fireOrder.untilTick-state.tick)/SIM_TICK_RATE) + ' s';
    const delay = !problem && !solution.relay && lanes.length===1 && fireDelay(u);
    if (delay) label += '  ·  ' + delay;
    if (structure && !smoke && !problem && !solution.relay) {
      label += '  ·  STRUCTURE '+Math.max(1,Math.round(100*structure.hp/structure.maxHp))+'%';
      if (state.battlefieldVersion>=5 && units.length===1) {
        const kind=solution.breachShot ? 'thermobaric' : u.modelKey==='tank' && u.ammo>0 ? 'tank_he' :
          u.crewWeapon==='mortar' ? 'mortar_he' : u.crewWeapon==='gun' ? 'gun_he' : '';
        const damage=structureImpact(structure,kind,getUnitDefinition(u.typeId)?.caliberMm,state.battlefieldVersion);
        if (damage) label+=' · '+Math.ceil(structure.hp/damage)+(structure.hp<=damage ? ' DIRECT HIT' : ' DIRECT HITS');
      }
    }
    if (risk) label += '  ·  FRIENDLIES';
    tag(end,label,color,Boolean(risk),gap > 112 ? 19 : gap);
  }
  ctx.restore();
}

function drawForces(ctx, owner, project, W, H) {
  const state = owner._latestState;
  if (!state) return;
  const p = [], ahead = [];
  const circle = (x,y,r,color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);
    ctx.fill();
  };
  const angle = (u,yaw) => {
    project(u.x+Math.sin(yaw),u.y,u.z+Math.cos(yaw),ahead);
    return Math.atan2(ahead[1]-p[1],ahead[0]-p[0]) - Math.PI/2;
  };
  if (!owner.inMenu) for (const vl of state.vls) {
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const x = vl.x + vl.radius * Math.sin(i*tau/48);
      const z = vl.z + vl.radius * Math.cos(i*tau/48);
      if (project(x,getElevationAt(x,z)+.2,z,p)) ctx.lineTo(p[0],p[1]);
    }
    ctx.strokeStyle = vl.contested ? '#ff9a53' : vl.owner ? colorOf(vl.owner) : '#f0efdc85';
    ctx.setLineDash([6,5]);
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const c of state.craters) {
    if (project(c.x,getElevationAt(c.x,c.z),c.z,p)) circle(p[0],p[1],c.radius * H/owner.camHeight,'#2b251e72');
  }
  for (const u of state.units) {
    if ((!u.alive && !u.isVehicle) || !owner._isUnitVisibleToPlayer(u,state)) continue;
    if (!project(u.x,u.y,u.z,p) || p[0]<-100 || p[0]>W+100 || p[1]<-100 || p[1]>H+100) continue;
    const color = !u.alive ? '#716054' : colorOf(u.faction);
    const yaw = angle(u,u.hullYaw), turret = angle(u,u.turretYaw);
    const scale = Math.max(3.6, Math.min(22, Math.hypot(ahead[0]-p[0],ahead[1]-p[1]) * 1.18));
    ctx.save();
    ctx.translate(p[0],p[1]);
    if (owner.selectedUnitIds.has(u.id) && u.alive) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0,0,5.4*scale,4.4*scale,0,0,tau);
      ctx.stroke();
    }
    if (u.isConvoy) {
      ctx.scale(scale,scale);
      ctx.rotate(yaw);
      ctx.fillStyle = '#191f18';
      ctx.fillRect(-1.45,-4,2.9,8);
      ctx.fillStyle = u.alive ? '#a6ad8e' : '#4d4037';
      ctx.fillRect(-1.22,-3.83,2.44,5.24);
      ctx.fillStyle = u.alive ? '#63775b' : '#504036';
      ctx.fillRect(-1.23,1.68,2.46,2.1);
      ctx.fillStyle = u.alive ? '#ffca54' : '#232122';
      for (const z of [-3.26,.65]) ctx.fillRect(-1.24,z,2.48,.34);
    } else if (u.isVehicle) {
      ctx.scale(scale,scale);
      ctx.rotate(yaw);
      ctx.fillStyle = '#181d1ac4';
      ctx.fillRect(-1.75,-3.2,4.1,7.4);
      ctx.fillStyle = '#202824';
      ctx.fillRect(-1.9,-3.4,3.8,6.8);
      ctx.fillStyle = '#474a3c';
      for (let i=-3; i<3; i++) {
        ctx.fillRect(-1.84,i,.52,.58);
        ctx.fillRect(1.32,i,.52,.58);
      }
      ctx.fillStyle = u.alive ? '#626b4c' : '#473731';
      ctx.fillRect(-1.35,-3.18,2.7,6.36);
      ctx.fillStyle = '#3e4835';
      for (let i=0; i<3; i++) ctx.fillRect(-1,-2+i*.27,2,.12);
      ctx.fillStyle = color;
      ctx.fillRect(-1.28,-2.7,2.56,.5);
      ctx.rotate(turret-yaw);
      ctx.fillStyle = '#212820';
      ctx.fillRect(-.19,0,.38,u.modelKey==='tank'?5.7:4);
      circle(0,0,1.28,'#222b21');
      circle(0,-.15,1.03,u.alive?'#89916b':'#5a4a41');
      circle(-.21,-.36,.38,color);
    } else {
      const r = Math.min(12,Math.max(3.5,scale*.66));
      ctx.fillStyle = '#181f19';
      for (const s of u.soldiers) {
        if (!s.alive || !project(s.worldX,u.y+.65,s.worldZ,ahead)) continue;
        const x = ahead[0]-p[0], y = ahead[1]-p[1];
        circle(x+r*.4,y+r*.55,r*1.24,'#161c1a8c');
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(yaw);
        ctx.fillStyle = '#1e241d';
        ctx.fillRect(-r*.86,-r,r*1.72,r*2);
        ctx.fillRect(r*.32,0,r*.38,r*2.16);
        circle(0,-r*.17,r*.79,color);
        circle(0,r*.08,r*.55,'#5b6245');
        ctx.restore();
      }
    }
    ctx.restore();
    if (u.alive && u.seats > 0 && u.faction === owner.playerFaction) {
      const occupied = occupiedSeats(state,u);
      const badge = `${occupied}/${u.seats}`;
      ctx.save();
      ctx.font = '700 10px ui-monospace, monospace';
      const tw = ctx.measureText(badge).width;
      const bw = tw + 8, bh = 14;
      const bx = p[0] - bw / 2;
      const by = p[1] - Math.max(14, scale * 3.6) - bh;
      ctx.fillStyle = occupied > 0 ? '#11251de8' : '#141b1ce0';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = occupied > 0 ? '#8ef5c2' : '#d2d6c488';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + .5, by + .5, bw - 1, bh - 1);
      ctx.fillStyle = occupied > 0 ? '#a8ffd3' : '#d8d9c8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, p[0], by + bh / 2 + .5);
      ctx.restore();
    }
  }
  for (const fx of owner.vfxItems || []) {
    if (fx.kind !== 'tracer' && fx.kind !== 'fireball') continue;
    const {x,y,z} = fx.mesh.position;
    if (!project(x,y,z,p)) continue;
    if (fx.kind === 'tracer') {
      const {x:dx,y:dy,z:dz} = fx.dir;
      if (!project(x-dx*6,y-dy*6,z-dz*6,ahead)) continue;
      ctx.beginPath();
      ctx.moveTo(p[0],p[1]);
      ctx.lineTo(ahead[0],ahead[1]);
      ctx.strokeStyle = '#ffdb85';
      ctx.lineWidth = fx.isMetal ? 2.5 : 1.25;
      ctx.stroke();
    } else {
      const size = Math.max(2,(1-fx.age/fx.maxAge)*H/owner.camHeight*3);
      circle(p[0],p[1],size,'#ff7138b8');
      circle(p[0],p[1],size*.52,'#ffe6a8');
    }
  }
  for (const sm of state.smokes) {
    if (!project(sm.x,getElevationAt(sm.x,sm.z)+1,sm.z,p)) continue;
    const r = sm.radius * H / owner.camHeight * 1.4;
    const mist = ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],r);
    mist.addColorStop(0,'#e1e3d6c0');
    mist.addColorStop(1,'#c8cec400');
    circle(p[0],p[1],r,mist);
  }
}

export function drawFieldMap(ctx, owner, project, W, H) {
  if (!owner) return;
  const st = owner._latestState;
  const { x,y,z } = owner.camTarget;
  // Reuse the projected terrain while the camera is still. Never cache
  // contacts or smoke, which may change visibility on every simulation tick.
  const key = [W,H,x.toFixed(2),y.toFixed(2),z.toFixed(2),owner.camYaw.toFixed(4),
    owner.camHeight.toFixed(2),owner.renderStyle,owner.playerFaction,st?.phase,st?.campaign?.chapter,
    st?.buildings.map(b => b.state[0]).join('')].join('/');
  if (typeof OffscreenCanvas === 'function') {
    let chart = charts.get(owner);
    if (!chart || chart.canvas.width !== W || chart.canvas.height !== H) {
      chart = { canvas:new OffscreenCanvas(W,H) };
      charts.set(owner,chart);
    }
    if (chart.key !== key) {
      drawTerrain(chart.canvas.getContext('2d'), owner,project,W,H);
      chart.key = key;
    }
    ctx.drawImage(chart.canvas,0,0);
  } else drawTerrain(ctx,owner,project,W,H);
  ctx.save();
  drawForces(ctx,owner,project,W,H);
  ctx.restore();
}
