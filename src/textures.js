// Procedural top-down PBR-style environment texture synthesizer for the Material Lab
// Generates crisp tileable 256x256 terrain maps so designers can inspect 1x1 detail & 3x3 tiling

export const TERRAIN_MATERIALS = [
  {
    id: 'asphalt',
    name: 'Cracked Autumn Asphalt Highway',
    category: 'Roadway',
    cover: 'None (0%)',
    concealment: 'None',
    infantrySpeed: '100%',
    wheeledSpeed: '135%',
    trackedSpeed: '115%',
    tacticalRole: 'Fastest armor & BTR corridor; completely exposed to long-range ATGM sightlines and sniper fire.',
    render(ctx, w, h) {
      // Dark wet asphalt base
      ctx.fillStyle = '#33363b';
      ctx.fillRect(0, 0, w, h);
      // Aggregate grain
      for (let i = 0; i < 6500; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * w;
        const y = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * h;
        const lum = 42 + (i % 28);
        ctx.fillStyle = `rgb(${lum},${lum + 2},${lum + 4})`;
        ctx.fillRect(x, y, 2, 2);
      }
      // Subtle tire wear lanes
      ctx.fillStyle = 'rgba(20,22,25,0.28)';
      ctx.fillRect(w * 0.18, 0, w * 0.16, h);
      ctx.fillRect(w * 0.66, 0, w * 0.16, h);
      // Wet rain sheen patch
      const g = ctx.createRadialGradient(w * 0.62, h * 0.45, 8, w * 0.62, h * 0.45, 72);
      g.addColorStop(0, 'rgba(130, 155, 175, 0.22)');
      g.addColorStop(1, 'rgba(130, 155, 175, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Faded dashed center line
      ctx.fillStyle = 'rgba(218, 206, 170, 0.55)';
      ctx.fillRect(w * 0.485, h * 0.08, w * 0.03, h * 0.34);
      ctx.fillRect(w * 0.485, h * 0.58, w * 0.03, h * 0.34);
      // Edge shoulder dirt
      ctx.fillStyle = 'rgba(92, 81, 63, 0.65)';
      ctx.fillRect(0, 0, 10, h);
      ctx.fillRect(w - 10, 0, 10, h);
      // Cracks
      ctx.strokeStyle = 'rgba(12, 13, 15, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(22, 48);
      ctx.lineTo(54, 72);
      ctx.lineTo(86, 68);
      ctx.lineTo(118, 104);
      ctx.moveTo(192, 148);
      ctx.lineTo(164, 176);
      ctx.lineTo(178, 214);
      ctx.stroke();
    }
  },
  {
    id: 'mudroad',
    name: 'Tank-Rutted Eastern Mud Road',
    category: 'Unpaved Road',
    cover: 'Low (15% in ruts)',
    concealment: 'None',
    infantrySpeed: '78%',
    wheeledSpeed: '55% (Bog Risk)',
    trackedSpeed: '85%',
    tacticalRole: 'Classic autumn rasputitsa terrain. Tracked BMPs & MBTs power through while wheeled BTRs crawl.',
    render(ctx, w, h) {
      ctx.fillStyle = '#4c3e2f';
      ctx.fillRect(0, 0, w, h);
      // Organic soil mottling
      for (let i = 0; i < 4500; i++) {
        const x = (Math.sin(i * 19.19) * 19283.1 % 1 + 1) % 1 * w;
        const y = (Math.sin(i * 41.73) * 29183.7 % 1 + 1) % 1 * h;
        const v = i % 3;
        ctx.fillStyle = v === 0 ? '#3c3024' : v === 1 ? '#5d4d3a' : '#6a5b44';
        ctx.fillRect(x, y, 3, 3);
      }
      // Deep dual track ruts
      [0.24, 0.72].forEach((rx) => {
        ctx.fillStyle = 'rgba(30, 22, 16, 0.68)';
        ctx.fillRect(w * rx - 18, 0, 36, h);
        // Track cleat marks
        ctx.fillStyle = 'rgba(20, 14, 10, 0.55)';
        for (let y = 0; y < h; y += 8) {
          ctx.fillRect(w * rx - 16, y, 32, 3);
        }
        // Muddy water puddle inside rut
        ctx.fillStyle = 'rgba(72, 86, 94, 0.45)';
        ctx.fillRect(w * rx - 9, h * 0.15, 18, h * 0.35);
        ctx.fillRect(w * rx - 8, h * 0.65, 16, h * 0.25);
      });
      // Center grass strip
      ctx.fillStyle = 'rgba(98, 96, 52, 0.55)';
      for (let y = 0; y < h; y += 6) {
        ctx.fillRect(w * 0.45 + Math.sin(y * 0.2) * 5, y, 16, 4);
      }
    }
  },
  {
    id: 'cobblestone',
    name: 'Wet Cobblestone Bridge Approach',
    category: 'Urban Street',
    cover: 'None (0%)',
    concealment: 'None',
    infantrySpeed: '100%',
    wheeledSpeed: '115%',
    trackedSpeed: '105%',
    tacticalRole: 'Signature Close Combat: A Bridge Too Far visual anchor. Connects town square flats to the steel span.',
    render(ctx, w, h) {
      ctx.fillStyle = '#2a2b2d';
      ctx.fillRect(0, 0, w, h);
      const rows = 16;
      const cols = 12;
      const rw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (rw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const seed = Math.abs(Math.sin((r * 31 + c * 17) * 12.9898) * 43758.5) % 1;
          const base = 76 + Math.floor(seed * 38);
          const warm = Math.floor(seed * 12);
          ctx.fillStyle = `rgb(${base + warm},${base + warm - 3},${base - 2})`;
          ctx.fillRect(c * rw + offset + 1.5, r * rh + 1.5, rw - 3, rh - 3);
          // Specular wet top highlight
          ctx.fillStyle = 'rgba(200, 215, 225, 0.14)';
          ctx.fillRect(c * rw + offset + 2, r * rh + 2, rw - 4, 2);
        }
      }
      // Scattered autumn birch leaves
      for (let i = 0; i < 48; i++) {
        const lx = (Math.sin(i * 91.7) * 9999 % 1 + 1) % 1 * w;
        const ly = (Math.sin(i * 37.3) * 9999 % 1 + 1) % 1 * h;
        ctx.fillStyle = i % 2 === 0 ? '#c99338' : '#a8692c';
        ctx.fillRect(lx, ly, 3.5, 2.5);
      }
    }
  },
  {
    id: 'forest',
    name: 'Autumn Birch & Pine Forest Floor',
    category: 'Woodland Cover',
    cover: 'Medium (45% vs Small Arms)',
    concealment: 'High (Breaks LOS > 35m)',
    infantrySpeed: '80%',
    wheeledSpeed: 'Impassable (Dense)',
    trackedSpeed: '45% (Crushes Brush)',
    tacticalRole: 'Prime infantry flanking & ATGM ambush terrain. Canopy fades automatically when friendly units move inside.',
    render(ctx, w, h) {
      ctx.fillStyle = '#363b26';
      ctx.fillRect(0, 0, w, h);
      // Leaf litter & mossy understory
      for (let i = 0; i < 5000; i++) {
        const x = (Math.sin(i * 23.1) * 51234.5 % 1 + 1) % 1 * w;
        const y = (Math.sin(i * 67.8) * 51234.5 % 1 + 1) % 1 * h;
        const pick = i % 5;
        ctx.fillStyle =
          pick === 0 ? '#2b331d' : pick === 1 ? '#574c2c' : pick === 2 ? '#8f7232' : pick === 3 ? '#464d2b' : '#b88934';
        ctx.fillRect(x, y, 3, 3);
      }
      // Top-down stylized canopy clusters with cast shadows
      const trees = [
        { x: 56, y: 58, r: 44, c1: '#233822', c2: '#35522d' },
        { x: 186, y: 74, r: 48, c1: '#8e6b22', c2: '#d4a63f' },
        { x: 112, y: 174, r: 52, c1: '#213621', c2: '#324f2c' },
        { x: 214, y: 196, r: 38, c1: '#9c7126', c2: '#dead43' },
        { x: 32, y: 204, r: 34, c1: '#7e5921', c2: '#c59234' }
      ];
      trees.forEach((t) => {
        // Drop shadow
        ctx.fillStyle = 'rgba(10, 14, 10, 0.45)';
        ctx.beginPath();
        ctx.arc(t.x + 10, t.y + 12, t.r, 0, Math.PI * 2);
        ctx.fill();
        // Outer crown
        ctx.fillStyle = t.c1;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
        ctx.fill();
        // Sunlit inner crown
        ctx.fillStyle = t.c2;
        ctx.beginPath();
        ctx.arc(t.x - t.r * 0.2, t.y - t.r * 0.2, t.r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  },
  {
    id: 'rubble',
    name: 'Artillery Craters & Concrete Rubble',
    category: 'Destructible Debris',
    cover: 'High (65% Hard Cover)',
    concealment: 'Medium',
    infantrySpeed: '65%',
    wheeledSpeed: 'Impassable',
    trackedSpeed: '50% (Throw Track Risk)',
    tacticalRole: 'Dynamically spawned when 120mm mortars or 125mm HE shells collapse buildings or hammer open ground.',
    render(ctx, w, h) {
      ctx.fillStyle = '#47433e';
      ctx.fillRect(0, 0, w, h);
      // Scorched crater bowl
      const cg = ctx.createRadialGradient(w * 0.46, h * 0.5, 6, w * 0.46, h * 0.5, 86);
      cg.addColorStop(0, '#1e1b18');
      cg.addColorStop(0.55, '#3b332c');
      cg.addColorStop(0.82, '#625b52');
      cg.addColorStop(1, 'rgba(71, 67, 62, 0)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, w, h);
      // Shattered concrete chunks & bricks
      for (let i = 0; i < 240; i++) {
        const x = (Math.sin(i * 15.7) * 43210.1 % 1 + 1) % 1 * w;
        const y = (Math.sin(i * 53.3) * 43210.1 % 1 + 1) % 1 * h;
        const sz = 4 + (i % 10);
        ctx.fillStyle = i % 4 === 0 ? '#7e4838' : i % 2 === 0 ? '#8c8880' : '#65625c';
        ctx.fillRect(x, y, sz, sz * 0.7);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x + 2, y + sz * 0.7, sz, 2);
      }
      // Twisted dark rebar lines
      ctx.strokeStyle = '#271e1a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(40, 190);
      ctx.lineTo(95, 165);
      ctx.moveTo(165, 50);
      ctx.lineTo(222, 82);
      ctx.stroke();
    }
  },
  {
    id: 'river',
    name: 'Cold River & Concrete Embankment',
    category: 'Water Barrier',
    cover: 'Embankment Wall (55%)',
    concealment: 'None',
    infantrySpeed: 'Impassable (Water)',
    wheeledSpeed: 'Impassable',
    trackedSpeed: 'Amphibious IFV Only (Slow)',
    tacticalRole: 'Forces battles onto the Siversk Steel Bridge while allowing risky amphibious BMP crossings near the mud ford.',
    render(ctx, w, h) {
      // Dark autumn slate river
      const wg = ctx.createLinearGradient(0, 0, 0, h);
      wg.addColorStop(0, '#22313b');
      wg.addColorStop(0.68, '#1b2831');
      wg.addColorStop(1, '#26343d');
      ctx.fillStyle = wg;
      ctx.fillRect(0, 0, w, h);
      // Subtle current ripples
      ctx.strokeStyle = 'rgba(130, 165, 185, 0.16)';
      ctx.lineWidth = 1.5;
      for (let y = 14; y < h * 0.72; y += 11) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const wy = y + Math.sin(x * 0.08 + y) * 2.5;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
      // Concrete embankment wall along bottom 26%
      ctx.fillStyle = '#6c6d69';
      ctx.fillRect(0, h * 0.74, w, h * 0.26);
      // Foam/shadow waterline
      ctx.fillStyle = 'rgba(10, 14, 18, 0.55)';
      ctx.fillRect(0, h * 0.71, w, 9);
      ctx.fillStyle = 'rgba(180, 200, 210, 0.22)';
      ctx.fillRect(0, h * 0.70, w, 2);
      // Concrete slab seams
      ctx.strokeStyle = 'rgba(30, 32, 34, 0.6)';
      ctx.lineWidth = 2;
      for (let x = 32; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, h * 0.74);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    }
  }
];

export function renderMaterialCanvas(canvas, material, tiled = false) {
  const ctx = canvas.getContext('2d');
  const size = 256;
  if (!tiled) {
    canvas.width = size;
    canvas.height = size;
    material.render(ctx, size, size);
    return;
  }
  // Render offscreen 1x1 tile then repeat 3x3 to verify tiling clarity
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  material.render(off.getContext('2d'), size, size);

  canvas.width = size;
  canvas.height = size;
  const sub = size / 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.drawImage(off, c * sub, r * sub, sub, sub);
    }
  }
}
