'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {tmpdir} = require('node:os');
const assert = require('node:assert/strict');
const {models, validate} = require('./views.cjs');

const release = 'baku-0.7.5-linux-x64';
const digest = '6fb277ebde27c2454645a63e68ce93a7a7e7de82766e4c98cf35bc5a19a32ac5';
function sha(file) {
  const hash = createHash('sha256');
  const fd = fs.openSync(file,'r');
  try {
    const buffer = Buffer.alloc(1024*1024);
    for (let n; (n = fs.readSync(fd,buffer));) hash.update(buffer.subarray(0,n));
    return hash.digest('hex');
  } finally {fs.closeSync(fd);}
}

function inspect(archive,output) {
  if (!archive || !output || fs.existsSync(output)) throw new Error('Supply the release archive and a new output directory');
  const tmp = fs.mkdtempSync(path.join(tmpdir(),'cf-inspect-'));
  try {
    const bundle = path.join(tmp,'baku.tar.zst');
    fs.copyFileSync(archive,bundle);
    assert.equal(sha(bundle),digest,'Expected official Baku 0.7.5 Linux x64 archive');
    execFileSync('tar',['--zstd','-xf',bundle,'-C',tmp],{timeout:90000});
    const project = path.join(tmp,'project'), home = path.join(tmp,'home');
    fs.mkdirSync(project);
    fs.mkdirSync(home);
    const files = Object.values(models).map(({file})=>path.resolve(__dirname,'../../../assets/models',file));
    const hashes = ()=>Object.fromEntries(files.map(file=>[path.basename(file),sha(file)]));
    const before = hashes();
    for (const source of files) fs.copyFileSync(source,path.join(project,path.basename(source)));
    for (const script of ['views.cjs','texture.js']) fs.copyFileSync(path.join(__dirname,script),path.join(project,script));

    // The model directory, real home, user session and network are not mounted.
    // All daemon writes land in the disposable home. Fail closed without bwrap.
    execFileSync('bwrap',[
      '--unshare-all','--die-with-parent','--new-session','--ro-bind','/usr','/usr',
      '--symlink','usr/lib','/lib','--symlink','usr/lib','/lib64','--symlink','usr/bin','/bin',
      '--ro-bind','/etc/fonts','/etc/fonts','--dev','/dev','--dev-bind','/dev/dri/renderD128','/dev/dri/renderD128',
      '--ro-bind','/sys','/sys','--proc','/proc','--tmpfs','/tmp',
      '--ro-bind',path.join(tmp,release),'/baku','--ro-bind',project,'/project','--bind',home,'/work',
      '--chdir','/work','--clearenv','--setenv','HOME','/work','--setenv','BAKU_RUNTIME_DIR','/work/runtime',
      '--setenv','PATH','/baku/bin:/usr/bin','--setenv','LANG','C.UTF-8','--setenv','XDG_RUNTIME_DIR','/work',
      '--','/usr/bin/node','/project/views.cjs'
    ],{stdio:'inherit',timeout:120000});
    const reports = {};
    for (const [id,model] of Object.entries(models)) {
      const read = ext=>JSON.parse(fs.readFileSync(path.join(home,id+ext)));
      const glb = fs.readFileSync(path.join(project,model.file));
      reports[id] = validate(glb,read('.json'),read('.cells.json'),model);
      reports[id].source = model.file;
      reports[id].sha256 = sha(path.join(project,model.file));
      assert.equal(reports[id].sha256,before[model.file],'Copy drift');
      assert(fs.lstatSync(path.join(home,id+'.png')).isFile(),'Missing sheet');
    }
    assert.deepEqual(hashes(),before,'Source changed during inspection');
    fs.mkdirSync(output);
    for (const id of Object.keys(models)) {
      fs.copyFileSync(path.join(home,id+'.png'),path.join(output,id+'.png'));
    }
    const report = JSON.stringify({release,digest,reports},null,2);
    fs.writeFileSync(path.join(output,'inspection.json'),report+'\n');
    console.log(report);
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
if (require.main===module) inspect(...process.argv.slice(2));
module.exports = {inspect};
