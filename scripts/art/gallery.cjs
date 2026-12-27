'use strict';
const fs = require('node:fs');
const path = require('node:path');

const escape = value => String(value).replace(/[<>&"']/g, c => '&#'+c.charCodeAt(0)+';');
const titles = {axle:'Broken Axle',orchard:'Orchard Vale',siversk:'Siversk',laurelgate:'Laurel Gate',models:'Model library',kits:'Procedural kits'};
function writeGallery(out,report) {
  const groups = [...report.maps,'models','kits'];
  const reviews = [];
  const cards = [];
  const target = f => path.join(out,f);
  for (const group of groups) {
    const file = target(group+'.json');
    if (!fs.existsSync(file)) continue;
    const review = JSON.parse(fs.readFileSync(file));
    reviews.push(escape(titles[group] || group)+' · '+escape(review.summary));
    for (const issue of review.findings) {
      const frame = report.captures.find(c=>c.group===group && c.file===issue.frame);
      if (!frame) throw Error('Review references an unknown frame');
      cards.push({...issue, capture:frame});
    }
  }
  function card(c,issue) {
    const label = escape(c.file.slice(0,-4)+'  /  '+c.label);
    const stats = c.stats ? escape(c.stats) : c.bytes ? (c.bytes/1048576).toFixed(1)+' MiB · '+c.triangles+' tris · base '+c.minY.toFixed(3)+' m'
      : 'X '+Math.round(c.x)+' · Z '+Math.round(c.z)+' · '+(c.width?'overhead':c.height+' m camera');
    return '<article><a href="'+escape(c.file)+'"><img loading="lazy" width="1440" height="'+(c.aspect?Math.round(1440/c.aspect):c.bytes?540:960)+'" src="'+escape(c.file)+'" alt="'+label+'">'+
      (issue?escape(issue.priority)+' · ':'')+label+'</a><small>'+stats+'</small>'+
      (issue?'<p>'+escape(issue.problem)+'</p><p class="check">'+escape(issue.acceptance)+'</p>':'')+'</article>';
  }
  const nav = groups.map(g=>'<a href="#'+escape(g)+'">'+escape(titles[g]||g)+'</a>').join('');
  const sections = groups.map(g=>{
    const rows = report.captures.filter(c=>c.group===g);
    const sheets = report.sheets.filter(s=>s.group===g).map((s,i)=>'<a href="'+escape(s.file)+'">Sheet '+(i+1)+'</a>').join('');
    return '<section id="'+escape(g)+'"><h2>'+escape(titles[g]||g)+' · '+rows.length+'</h2><nav>'+sheets+
      '<a href="#top">Back to top ↑</a></nav><div>'+rows.map(c=>card(c)).join('')+'</div></section>';
  }).join('');
  const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>Contact Front · Art watch</title><style>'+fs.readFileSync(path.join(__dirname,'gallery.css'))+'</style>'+
    '<main id="top"><header><small>CONTACT FRONT &nbsp; / &nbsp; STUDIO REVIEW &nbsp; / &nbsp; '+escape(report.revision)+'</small>'+
    '<h1>Art watch</h1><p>'+report.maps.length+' battlefields · '+report.models.length+' GLBs · '+report.captures.length+
    ' frames · '+report.errors.length+' capture errors</p><p>'+escape(report.time)+' · <a href="audit.json">Capture manifest</a></p>'+
    '<nav><a href="#findings">Critiques</a>'+nav+'</nav></header>'+
    '<section id="findings"><h2>Director review · '+reviews.length+' of '+groups.length+'</h2>'+
    '<p>These are observations from stills. Check the full image and live game before accepting a defect. The studio board tracks fixes.</p>'+
    reviews.map(s=>'<p>'+s+'</p>').join('')+
    '<div>'+cards.sort((a,b)=>a.priority.localeCompare(b.priority)).map(i=>card(i.capture,i)).join('')+'</div></section>'+
    sections+'</main></html>';
  fs.writeFileSync(target('index.html'),html);
}
module.exports = {writeGallery};
if (require.main===module) {
  const dir = path.resolve(process.argv[2] || 'playtest/art-watch');
  writeGallery(dir,JSON.parse(fs.readFileSync(path.join(dir,'audit.json'))));
}
