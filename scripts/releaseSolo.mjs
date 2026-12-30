// Only the production checkout keeps a known-good snapshot. Never use remote
// bytes as deployment input. The staged upload still serves the previous game.
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const site = fileURLToPath(new URL('../site', import.meta.url));
const origin = 'https://contact-front-solo.tkh.workers.dev';
const play = 'assets/play/index.html';
const runtime = 'assets/runtime';
const snapshot = path.join(site,'target/last-solo');
const dist = path.join(site,'dist');
const read = (root,file) => fs.readFileSync(path.join(root,file));

export function bundles(root) {
  const app = read(root,play).toString().match(/id="game-entry"[^>]+src="\.\/runtime\/(app-[\w-]+\.js)"/)?.[1];
  if (!app) throw Error('No solo entry point in '+root);
  const code = read(root,runtime+'/'+app).toString();
  const worker = code.match(/\/runtime\/(replayWorker-[\w-]+\.js)/)?.[1];
  if (!worker || !fs.existsSync(path.join(root,runtime,worker))) throw Error('Missing replay worker');
  // Older releases may reference only a subset of the workers.
  const live = code.match(/\/runtime\/(liveWorker-[\w-]+\.js)/)?.[1];
  if (live && !fs.existsSync(path.join(root,runtime,live))) throw Error('Missing live worker');
  const scene = code.match(/\/runtime\/(sceneWorker-[\w-]+\.js)/)?.[1];
  if (scene && !fs.existsSync(path.join(root,runtime,scene))) throw Error('Missing scene worker');
  return [app,worker,live,scene].filter(Boolean);
}

export function addBundles(from,to) {
  for (const name of bundles(from)) {
    const file = path.join(runtime,name);
    const dest = path.join(to,file);
    if (!fs.existsSync(dest)) fs.copyFileSync(path.join(from,file),dest);
    else if (!read(from,file).equals(read(to,file))) throw Error('Runtime name collision '+name);
  }
}

async function check(url,expected) {
  for (let attempt=0;attempt<18;attempt++) {
    try {
      const res = await fetch(origin+url,{signal:AbortSignal.timeout(12000),redirect:'error'});
      const data = Buffer.from(await res.arrayBuffer());
      if (res.ok && expected.equals(data)) return;
      console.warn('Waiting for '+url+' ('+res.status+')');
    } catch(e) { console.warn(e.message); }
    await sleep(2000);
  }
  throw Error('Live bytes do not match local release for '+url);
}

async function verify(root) {
  await check('/play/',read(root,play));
  for (const name of bundles(root)) await check('/runtime/'+name,read(root,runtime+'/'+name));
}

function apply() {
  execFileSync('thermite',['apply','--stage','production','--yes'],{cwd:site,stdio:'inherit'});
}

function save() {
  // Keep only currently referenced runtime files. Avoid accumulating old builds.
  const copy = fs.mkdtempSync(path.join(site,'target/save-solo-'));
  fs.cpSync(dist,copy,{recursive:true});
  const keep = bundles(copy);
  for (const name of fs.readdirSync(path.join(copy,runtime))) {
    if (!keep.includes(name) && /^(app|replayWorker|liveWorker|sceneWorker)-[\w-]+\.js$/.test(name))
      fs.unlinkSync(path.join(copy,runtime,name));
  }
  fs.rmSync(snapshot,{force:true,recursive:true});
  fs.renameSync(copy,snapshot);
}

async function release() {
  if (fs.existsSync(snapshot)) {
    await verify(snapshot);
    const next = bundles(dist);
    if (next[0] !== bundles(snapshot)[0]) {
      const tmp = fs.mkdtempSync(path.join(site,'target/stage-solo-'));
      const candidate = path.join(tmp,'candidate');
      const staged = path.join(tmp,'staged');
      fs.cpSync(snapshot,staged,{recursive:true});
      addBundles(dist,staged);
      addBundles(snapshot,dist);
      fs.renameSync(dist,candidate);
      try {
        fs.renameSync(staged,dist);
        apply();
      } finally {
        if (fs.existsSync(dist)) fs.renameSync(dist,staged);
        fs.renameSync(candidate,dist);
        fs.rmSync(tmp,{recursive:true});
      }
      for (const name of next) await check('/runtime/'+name,read(dist,runtime+'/'+name));
    }
  } else console.warn('Initial solo release without a verified local predecessor');
  apply();
  await verify(dist);
  save();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--remember') { await verify(dist); save(); }
  else if (process.argv[2] === '--publish') await release();
  else throw Error('Choose --remember or --publish');
}
