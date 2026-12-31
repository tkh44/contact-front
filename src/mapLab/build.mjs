// The site publishes only index.html. Review builds retain tab-scoped saves.
import {build} from 'esbuild';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] || 'dist/map-lab');
await mkdir(out,{recursive:true});
const lab = name => resolve(here,name);
const files = {laurelGateMission:'pass-rules.js',scenario:'scenario.js',orchardData:'terrain.js',mapData:'world.js'};
// One instance per battlefield. Each owns its own simCore navigation caches.
const bundle = await build({
  entryPoints:[lab('engine.js')],bundle:true,write:false,format:'iife',
  globalName:'trial',platform:'browser',target:'es2022',minify:true,
  plugins:[{name:'lab-only-terrain',setup(b){
    b.onResolve({filter:/^\.\/(scenario|orchardData|mapData|laurelGateMission)\.js$/},args=>{
      if (args.resolveDir!==resolve(here,'../game')) return;
      return {path:lab(files[args.path.slice(2,-3)])};
    });
  }}]
});
const fare=await readFile(lab('fare.js'),'utf8');
const source = 'function loadField(fieldKey) {\n'+bundle.outputFiles[0].text+'\nreturn trial;\n}';
await writeFile(resolve(out,'sim.cjs'),source+'\nmodule.exports=loadField;');
await writeFile(resolve(out,'journey.cjs'),fare+'\n'+(await readFile(lab('journey.js'),'utf8'))+
  '\nmodule.exports={chapters,validBook,receipt,readBook,keepBook,selectRoute,routeField,get journey(){return journey},shiftTickets,arrivalRoll,fareBook,fareExample};');
if (!process.argv.includes('--sim')){
  const read = name=>readFile(lab(name),'utf8');
  const [styles, paint, ui] = await Promise.all([read('style.css'),read('paint.js'),read('client.js')]);
  const client = (await read('itinerary.js'))+'\n'+(await read('woodcuts.js'))+'\n'+(await read('folio.js'))+'\n'+(await read('district-ui.js'))+'\n'+(await read('lantern.js'))+'\n'+(await read('lantern-ui.js'))+'\n'+(await read('desk.js'))+'\n'+(await read('watch.js'))+'\n'+(await read('watch-ui.js'))+'\n'+(await read('front-ui.js'))+'\n'+fare+'\n'+(await read('fare-ui.js'))+'\n'+(await read('fare-art.js'))+'\n'+(await read('journey.js'))+'\n'+(await read('atlas.js'))+'\n'+(await read('route-art.js'))+'\n'+(await read('wheel-ui.js'))+'\n'+(await read('wheel-art.js'))+'\n'+(await read('survey-ui.js'))+'\n'+(await read('harvest-ui.js'))+'\n'+(await read('harvest-art.js'))+'\n'+(await read('river-ui.js'))+'\n'+(await read('river-art.js'))+'\n'+(await read('right-ui.js'))+'\n'+(await read('pass-ui.js'))+'\n'+(await read('pass-art.js'))+'\n'+(await read('anne-ui.js'))+'\n'+(await read('light-ui.js'))+'\n'+(await read('last-ui.js'))+'\n'+(await read('visit-ui.js'))+'\n'+(await read('estate-art.js'))+'\n'+paint+'\n'+ui;
  const atlasStyles=(await read('atlas.css'))+'\n'+(await read('fare.css'))+'\n'+(await read('front.css'))+'\n'+(await read('watch.css'))+'\n'+(await read('desk.css'))+'\n'+(await read('lantern.css'))+'\n'+(await read('folio.css'))+'\n'+(await read('survey.css'))+'\n'+(await read('dossier.css'));
  let html=(await read('index.html')).replace('/*style*/',()=>styles+'\n'+atlasStyles)
    .replace('/*sim*/',()=>source).replace('/*interface*/',()=>client);
  if(process.argv.includes('--release')){
    html=html.replace('<html lang="en">','<html lang="en" data-edition="tactical">')
      .replace('</head>','<link rel="stylesheet" href="/src/game/type.css"></head>');
  }
  await writeFile(resolve(out,'index.html'),html);
}
