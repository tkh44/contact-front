// Canvas tactical chart for machines without WebGL. Retain the live camera
// projection so camera controls, hit tests and the normal HUD remain aligned.
import {
  MAP_BOUNDS, SETUP_ZONES, ROAD_SEGMENTS, INITIAL_BUILDINGS, INITIAL_FORESTS,
  INITIAL_PROPS, getElevationAt, getRiverZCenter, getRiverHalfWidth
} from './mapData.js';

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
  for (const f of state?.forests || INITIAL_FORESTS) {
    if (!visible(f.x,f.z,f.radius+4)) continue;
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

  function bank(side, pad) {
    const points = [];
    for (let x=-480; x<=480; x+=12) points.push([x,getRiverZCenter(x) + side*(getRiverHalfWidth(x)+pad),0]);
    return points;
  }
  for (const [pad, fill] of [[6,'#867d64'],[2,'#b1a184'],[0,'#527171'],[-4,'#395863'],[-10,'#304e5a']]) {
    path([...bank(1,pad), ...bank(-1,pad).reverse()], fill, '#dce1bb36');
  }
  box(-312,0,19,88,'#77847d',0,'#b3b297',.2);
  for (let z=-32; z<=32; z+=16) box(-312,z,15,3,'#494e48',0,'#aeaa93',1);

  for (const outer of [true, false]) for (const road of ROAD_SEGMENTS) {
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
  for (const b of state?.buildings || INITIAL_BUILDINGS) {
    if (b.passable || !visible(b.x,b.z,45)) continue;
    const {x,z,width:w,depth:d,rotY:a} = b;
    if (b.state === 'rubbled') { box(x,z,w,d,'#554c43',a,'#b19479'); continue; }
    const floor = getElevationAt(x,z), h = Math.min(5,b.height*.36);
    box(x+h*.68,z+h*.72,w+1,d+1,'#2527197d',a, null,floor);
    box(x,z,w,d,'#433e35',a,'#352e29',floor);
    box(x,z,w,d,b.kind==='house'?'#875f4d':'#aba48f',a,'#ddd3b4',floor+h);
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
    const zone = SETUP_ZONES[owner.playerFaction];
    const tint = colorOf(owner.playerFaction);
    path([[zone.minX,zone.minZ],[zone.maxX,zone.minZ],[zone.maxX,zone.maxZ],[zone.minX,zone.maxZ]],tint+'1a');
    ctx.setLineDash([12,6]);
    for (const z of [zone.minZ,zone.maxZ]) path([[zone.minX,z],[zone.maxX,z]],null,tint,2);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// Both sizes of the order map use the same terrain and exact setup limits as
// the battlefield. Only cache static ground, never contacts or smoke.
const orderCharts = new WeakMap();
export function drawOrderTerrain(ctx, state, playerFaction) {
  const {width, height} = ctx.canvas;
  const key = [width, height, state.phase, playerFaction, ...state.buildings.map(b => b.state)].join('|');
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
  dst.restore();
  if (canvas) {
    ctx.drawImage(canvas, 0, 0, width, height);
    orderCharts.set(ctx, {key, canvas});
  } else orderCharts.set(ctx, {key, image:ctx.getImageData(0, 0, width, height)});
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
    if (u.isVehicle) {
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
    owner.camHeight.toFixed(2),owner.renderStyle,owner.playerFaction,st?.phase,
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
