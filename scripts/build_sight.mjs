// Only needed when updating the small checked-in replay module.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../blood/', import.meta.url));
const bin = process.env.BLOOD_BIN || 'blood';
const version = execFileSync(bin, ['--version'], {cwd, encoding:'utf8'});
if (!/^blood 0\.0\.25\b/.test(version)) throw new Error('Rebuild with Blood 0.0.25');
for (const args of [
  ['test'], ['check'], ['lint'],
  ['build', 'sight.cast', '--emit', 'cdylib', '--target', 'wasm32-unknown-unknown', '-o', 'sight.wasm']
]) execFileSync(bin, args, { cwd, stdio: 'inherit' });
