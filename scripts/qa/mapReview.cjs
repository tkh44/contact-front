'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {loadImage,createCanvas}=require('@napi-rs/canvas');

async function sample(file) {
  const img=await loadImage(fs.readFileSync(file));
  const w=192,h=108;
  const ctx=createCanvas(w,h).getContext('2d');
  ctx.drawImage(img,0,0,w,h);
  return {width:img.width,height:img.height,data:ctx.getImageData(0,0,w,h).data};
}

function measure(current,previous) {
  const {width,height,data}=current;
  if (!((width===1280 && height===720)||(width===1920 && height===1080))) throw Error('Unexpected viewport');
  if(previous && (previous.width!==width || previous.height!==height)) throw Error('Baseline size mismatch');
  let sum=0,sum2=0,changed=0;
  for(let i=0;i<data.length;i+=4) {
    const y=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    sum+=y;sum2+=y*y;
    if(previous) {
      const p=previous.data;
      if(Math.max(Math.abs(data[i]-p[i]),Math.abs(data[i+1]-p[i+1]),Math.abs(data[i+2]-p[i+2]))>32) changed++;
    }
  }
  const n=data.length/4;
  const spread=Math.sqrt(Math.max(0,sum2/n-(sum/n)**2));
  const problems=[];
  if(spread<5) problems.push('blank or low contrast');
  if(previous && changed/n>.08) problems.push('visual change requires inspection');
  return {width,height,spread:+spread.toFixed(2),changed:previous?+(100*changed/n).toFixed(2):null,problems};
}

async function review(out,report,prior) {
  if(prior) fs.mkdirSync(path.join(out,'before'));
  for (const map of report.maps) for(const suffix of ['', '-detail']) {
    const file=map+suffix+'.jpg';
    const pose=suffix?'x=0&z=0&height=70&yaw=-0.3':'x=35&z=-12&height=175&yaw=0.1';
    const row={map,file,label:suffix?'Detail · 70 m':'Approach · 175 m',url:report.origin+'/play/?map='+map+'&explore=1&'+pose};
    report.frames.push(row);
    try {
      const current=await sample(path.join(out,'explore',file));
      let previous;
      if(prior) {
        const previousFile=path.join(prior,'explore',file);
        previous=await sample(previousFile);
        fs.copyFileSync(previousFile,path.join(out,'before',file));
      }
      Object.assign(row,measure(current,previous));
    } catch(e) {
      row.problems=[e.code==='ENOENT'?'missing capture or baseline':e.message];
    }
    for(const problem of row.problems) report.failures.push(file+' · '+problem);
  }
}

const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function writeReport(out,r) {
  const shot=(file,label)=>`<a href="${file}"><img loading="lazy" src="${file}" alt="${label}">${label}</a>`;
  const byStatus=[...r.frames].sort((a,b)=>b.problems.length-a.problems.length);
  const rows=r.battles.map(b=>`<tr><td>${b.map}<td>${b.seed}<td>${b.winner || 'draw'}<td>${b.tick}<td><code>${b.hash}</code><td>${b.expected===undefined?'—':b.hash===b.expected?'match':'changed'}</tr>`).join('');
  const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Contact Front · Night watch</title>
<style>
body{margin:auto;padding:3vw;background:#101817;color:#ebece6;font:16px/1.45 system-ui;max-width:1260px}
a,small,code{color:#ffc657}a{text-decoration:none}a:hover{text-decoration:underline}strong{color:#86e2bc}.fail{color:#ff957c}
aside,article{border-top:1px solid #41504d;padding:1em 0}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(410px,100%),1fr));gap:1em}
h2{margin:2em 0 .3em}h3{margin:0 0 .5em}img{width:100%;display:block;border-radius:3px}
table{display:block;overflow-x:auto;width:100%;text-align:left;border-spacing:0;font-size:clamp(.75rem,2vw,1rem)}td,th{padding:.3em;border-bottom:1px solid #354242}
</style><small>CONTACT FRONT / REGRESSION REVIEW</small>
<h1>Night watch · <strong class="${r.status==='passed'?'':'fail'}">${r.status}</strong></h1>
<aside>Build ${r.revision} · ${r.start} · ${r.battles.length} of ${r.count*r.maps.length} battles replayed · <a href="report.json">Report JSON</a></aside>
${r.failures.map(f=>'<p class="fail">'+escape(f)+'</p>').join('')}
<h2>Map inspection</h2>
<p>${r.baseline?'Baseline '+escape(r.baseline)+' on the left. Inspect changes above 8% of sampled pixels.':'Initial capture. No earlier images compared.'} Open any image at full resolution. Camera links work while the local game server is running. Contrast and change checks flag suspects for a person to review.</p>
${byStatus.map(f=>`<article><h3>${f.map} · ${f.label} ${f.width?'· '+f.width+' × '+f.height:''}</h3><p><a href="${escape(f.url)}">Open this view on the local build ↗</a></p>
${f.problems.length?'<p class="fail">'+escape(f.problems.join(', '))+'</p>':''}
<section>${r.baseline?shot('before/'+f.file,'Baseline'):''}${shot('explore/'+f.file,'Current'+(f.changed==null?'':' · '+f.changed+'% changed'))}</section></article>`).join('')}
<h2>Campaign · five concurrent sessions</h2>
<section>${Array.from({length:5},(_,i)=>fs.existsSync(path.join(out,'campaign','field'+i+'.jpg'))?shot('campaign/field'+i+'.jpg','Chapter '+(i+1)):'').join('')}</section>
<h2>Seeded skirmishes</h2>
<table><tr><th>Map<th>Seed<th>Winner<th>Ticks<th>Replay hash<th>Baseline</tr>${rows}</table></html>`;
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');
  fs.writeFileSync(path.join(out,'index.html'),html);
}
module.exports={measure,review,writeReport};
