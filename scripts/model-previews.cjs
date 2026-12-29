// With the source server running, use the same Playwright setup as docs/art-watch.md.
// Optional arguments limit re-renders to specific catalog IDs.
'use strict';
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const origin = new URL(process.env.ART_URL || 'http://127.0.0.1:4173');
if (!['127.0.0.1', 'localhost'].includes(origin.hostname)) throw Error('Use a local source server');
const target = path.join(__dirname, '../assets/model-previews');
const requested = process.argv.slice(2);
const covers = ['tank', 'scout', 'gristmill'];
async function render(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // Load the source import map without starting the game or fetching old thumbnails.
  await page.route(origin.origin + '/', async route => {
    const response = await route.fetch();
    const map = (await response.text()).match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
    await route.fulfill({ contentType:'text/html', body: `<!doctype html>${map}<link rel="icon" href="data:,"><div style="width:1200px;height:800px"><canvas></canvas></div>` });
  });
  await page.goto(origin.origin);
  const ids = await page.evaluate(async () => {
    const { Studio3D, STUDIO_ASSETS } = await import('/src/studio3d.js');
    window.viewer = new Studio3D(document.querySelector('canvas'));
    if (!viewer.isWebGL) throw Error('WebGL2 required');
    return STUDIO_ASSETS.map(item => item.id);
  });
  if (requested.some(id => !ids.includes(id))) throw Error('Unknown ID in ' + requested);
  const files = new Map();
  for (const id of requested.length ? requested : ids) {
    const result = await page.evaluate(async ({ id, cover }) => {
      const v = window.viewer;
      const loaded = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Timed out loading ' + id)), 15000);
        function receive({ detail }) {
          if (detail.asset !== id || detail.status === 'loading') return;
          v.canvas.removeEventListener('studio-status', receive);
          clearTimeout(timer);
          if (detail.status !== 'ready' || !detail.triangles) reject(Error(id + ' ' + detail.message));
          else resolve(detail);
        }
        v.canvas.addEventListener('studio-status', receive);
      });
      v.setState({asset:id, buildingState:'intact', pose:'standing', cameraPreset:'iso', renderMode:'studio', autoRotate:false});
      const { triangles } = await loaded;
      await new Promise(requestAnimationFrame);
      v.setCameraPreset('iso');
      if (v.renderer.getContext().getError()) throw Error('GPU error rendering ' + id);
      const small = document.createElement('canvas');
      small.width = 300;
      small.height = 200;
      const ctx = small.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(v.canvas, 0, 0, 300, 200);
      return {triangles, small:small.toDataURL('image/webp',.86), cover:cover && v.canvas.toDataURL('image/webp',.92)};
    }, {id, cover:covers.includes(id)});
    files.set(id, result.small);
    if (result.cover) files.set(id + '-cover', result.cover);
    console.log(id, result.triangles);
  }
  if (errors.length) throw Error(errors.join('\n'));
  fs.mkdirSync(target, {recursive:true});
  for (const [key, data] of files) {
    const image = Buffer.from(data.split(',')[1], 'base64');
    if (image.toString('ascii', 8, 12) !== 'WEBP') throw Error('WebP encoder unavailable');
    fs.writeFileSync(path.join(target, key + '.webp'), image);
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath:process.env.CHROME_BIN || '/usr/bin/google-chrome-stable',
    args:['--ignore-gpu-blocklist','--enable-gpu','--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--disable-vulkan-surface']
  });
  try { await render(await browser.newPage()); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
