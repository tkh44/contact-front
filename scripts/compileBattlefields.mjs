// Each child loads the same immutable map graph as a scene worker. Never
// switch CONTACT_FRONT_MAP under already imported scenario/mapData modules.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
const require = createRequire(import.meta.url);
require('../src/game/runSimCli.js');
const { BATTLEFIELDS,findBattlefield } = require('../src/game/battlefieldCatalog.mjs');

function compile(id) {
  const data = require('../src/game/mapData.js');
  const { battlefieldSource } = require('../src/game/battlefieldSource.js');
  const { compileBattlefield, readBattlefield, paintBattlefield } = require('../src/game/battlefieldRuntime.js');
  if (!findBattlefield(id) || data.MAP_ID !== id) throw Error('Mismatched map '+id);
  const plan = compileBattlefield(battlefieldSource(id, data));
  const raw = paintBattlefield(plan);
  const restored = readBattlefield(JSON.parse(JSON.stringify(plan)),id);
  if (!Buffer.from(raw).equals(paintBattlefield(restored))) throw Error('Surface round trip failed for '+id);
  const sha256 = createHash('sha256').update(raw).digest('hex');
  return {plan,sha256};
}

if (process.argv[2] === '--one') {
  process.stdout.write(JSON.stringify(compile(process.argv[3])));
} else {
  const ids = BATTLEFIELDS.map(m=>m.id);
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('Missing or duplicate battlefield ID');
  const packages = ids.map(id=>JSON.parse(execFileSync(process.execPath,[self,'--one',id],
    {env:{...process.env, CONTACT_FRONT_MAP:id},encoding:'utf8'})));
  if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(packages)+'\n');
  else for (const {plan,sha256} of packages) {
    console.log('[battlefield] '+plan.id+' v'+plan.version+' · '+plan.bounds.width+' × '+plan.bounds.depth+
      ' · '+plan.roads.length+' roads · '+plan.tracks.length+' surface tracks · '+plan.buildings.length+
      ' footprints · '+sha256.slice(0,16));
  }
}
