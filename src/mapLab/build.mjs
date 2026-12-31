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
const compile = (input,globalName) => build({
  entryPoints:[lab(input)],bundle:true,write:false,format:'iife',
  globalName,platform:'browser',target:'es2022',minify:true,
  plugins:[{name:'lab-only-terrain',setup(b){
    if(input==="battle3D.js")b.onResolve({filter:/^three$/},()=>({path:"three",external:true}));
    b.onResolve({filter:/^\.\/(scenario|orchardData|mapData|laurelGateMission)\.js$/},args=>{
      if (args.resolveDir!==resolve(here,'../game')) return;
      return {path:lab(files[args.path.slice(2,-3)])};
    });
  }}]
});
const bundle=await compile('engine.js','trial');
const fare=await readFile(lab('fare.js'),'utf8');
const source = 'function loadField(fieldKey) {\n'+bundle.outputFiles[0].text+'\nreturn trial;\n}';
await writeFile(resolve(out,'sim.cjs'),source+'\nmodule.exports=loadField;');
await writeFile(resolve(out,'journey.cjs'),fare+'\n'+(await readFile(lab('journey.js'),'utf8'))+
  '\nmodule.exports={chapters,validBook,receipt,readBook,keepBook,selectRoute,routeField,get journey(){return journey},shiftTickets,arrivalRoll,fareBook,fareExample};');
if (!process.argv.includes('--sim')){
  const read = name=>readFile(lab(name),'utf8');
  const [styles, paint, ui] = await Promise.all([read('style.css'),read('paint.js'),read('client.js')]);
  let client = (await read('itinerary.js'))+'\n'+(await read('woodcuts.js'))+'\n'+(await read('folio.js'))+'\n'+(await read('district-ui.js'))+'\n'+(await read('lantern.js'))+'\n'+(await read('lantern-ui.js'))+'\n'+(await read('desk.js'))+'\n'+(await read('watch.js'))+'\n'+(await read('watch-ui.js'))+'\n'+(await read('front-ui.js'))+'\n'+fare+'\n'+(await read('fare-ui.js'))+'\n'+(await read('fare-art.js'))+'\n'+(await read('journey.js'))+'\n'+(await read('coach.js'))+'\n'+(await read('atlas.js'))+'\n'+(await read('route-art.js'))+'\n'+(await read('wheel-ui.js'))+'\n'+(await read('wheel-art.js'))+'\n'+(await read('survey-ui.js'))+'\n'+(await read('harvest-ui.js'))+'\n'+(await read('harvest-art.js'))+'\n'+(await read('river-ui.js'))+'\n'+(await read('river-art.js'))+'\n'+(await read('right-ui.js'))+'\n'+(await read('pass-ui.js'))+'\n'+(await read('pass-art.js'))+'\n'+(await read('anne-ui.js'))+'\n'+(await read('light-ui.js'))+'\n'+(await read('last-ui.js'))+'\n'+(await read('visit-ui.js'))+'\n'+(await read('estate-art.js'))+'\n'+paint+'\n'+ui;
  const atlasStyles=(await read('atlas.css'))+'\n'+(await read('fare.css'))+'\n'+(await read('front.css'))+'\n'+(await read('watch.css'))+'\n'+(await read('desk.css'))+'\n'+(await read('lantern.css'))+'\n'+(await read('folio.css'))+'\n'+(await read('survey.css'))+'\n'+(await read('dossier.css'))+'\n'+(await read('recon.css'))+'\n'+(await read('field.css'));
  if(process.argv.includes('--release')){
    const gfx=await compile('battle3D.js','graphics');
    // Game data is scoped to a battlefield. Share one Three.js runtime across missions.
    const three=await build({entryPoints:['three'],absWorkingDir:here,bundle:true,write:false,
      globalName:'THREE',format:'iife',platform:'browser',minify:true,target:'es2022'});
    const renderer='const campaignRenderer=(()=>{\n'+three.outputFiles[0].text+
      '\nfunction require(id){if(id==="three")return THREE;throw Error("Unknown module "+id)}'+
      '\nreturn function(fieldKey){\n'+gfx.outputFiles[0].text+'\nreturn graphics;};})();';
    await writeFile(resolve(out,'battle.js'),renderer);
    client='const plateFrames='+(await read('plates/sites.json'))+';\n'+(await read('recon.js'))+'\n'+(await read('fieldHud.js'))+'\n'+(await read('scene.js'))+'\n'+client;
  }
  let html=(await read('index.html')).replace('/*style*/',()=>styles+'\n'+atlasStyles)
    .replace('/*sim*/',()=>source).replace('/*interface*/',()=>client);
  // Hosted builds cache these assets separately. A review can open from a single file.
  for(const [path,mime] of [['docs/images/field/district.webp','image/webp'],['assets/type/atlas/caveat-latin-700.woff2','font/woff2']]){
    if(!process.argv.includes('--release')){
      const bytes=await readFile(resolve(here,'../..',path));
      html=html.replace('/'+path,()=> 'data:'+mime+';base64,'+bytes.toString('base64'));
    }
  }
  if(process.argv.includes('--release')){
    html=html.replace('<html lang="en">','<html lang="en" data-edition="tactical">')
      .replace('<head>','<head><base href="/">')
      .replace('<script>','<script src="/two-bells/battle.js"></script><script>')
      .replace('</head>','<link rel="stylesheet" href="/src/game/type.css"></head>');
  }
  await writeFile(resolve(out,'index.html'),html);
}
