const fs=require('node:fs'), maps=require('./results.json');
const read=p=>fs.readFileSync(p,'utf8');
const template=read('view.blood.in'), base=read('.blood-web/examples/counter/counter.blood');
const missions=[], charts=[];
for(const [idx,m] of maps.entries()) {
  const first=idx*100;
  const condition=`selected >= ${first}i64 && selected < ${first+100}i64`;
  const quote=JSON.stringify;
  missions.push(`choice(mut v, ${quote(m.title)}, ${first}i64, ${condition})`);
  charts.push(`if ${condition} {
            v.div { v =>
                v.class("points")
                v.role("group")
                v.aria_label("Observation point")
                v.span { v => v.text("Observation point") }
                ${m.objectives.map((o,i)=>`choice(mut v, ${quote(o.name)}, ${first+i}i64, selected == ${first+i}i64)`).join('\n                ')}
                v.a("/guide/#${m.map}", { v => v.text("Mission guide →") })
            }
            ${m.objectives.map((o,i)=>`if selected == ${first+i}i64 {
                plot(mut v, Chart { pic: "${o.image}", label: ${quote("Terrain sight from "+o.name)}, marker: "left:${o.x}%;top:${o.z}%", clear: "${o.pct[0]}%", ridge: "${o.pct[1]}%", trees: "${o.pct[2]}%" })
            }`).join('\n            ')}
        }`);
}
const glue=base.slice(base.indexOf('@export("bw_open")'));
fs.writeFileSync('app/atlas.blood',template.replace('// MISSIONS',missions.join('\n        ')).replace('// MAPS',charts.join('\n        '))+'\n'+glue);
for(const [src,out] of [['.blood-web/LICENSE','LICENSE.txt'],['.blood-web/js/blood-dom.min.js','blood-dom.js']]) fs.copyFileSync(src,'dist/'+out);
