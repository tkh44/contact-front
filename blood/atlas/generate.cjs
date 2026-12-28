const {readFileSync,writeFileSync}=require('node:fs');
const {deflateSync,crc32}=require('node:zlib');
const assert=require('node:assert/strict');
const game=process.env.GAME;
const {buildSync}=require(game+'/node_modules/esbuild');
const wasm=readFileSync(game+'/blood/sight.wasm','base64');
const W=240,H=160;
const missions={orchard:'Orchard Vale',axle:'Saint Anne',siversk:'Siversk',laurelgate:'Laurel Gate'};
function load(map,blood) {
  const result=buildSync({
    stdin:{resolveDir:game+'/src/game',contents:`
      export {mapId} from './scenario.js';
      export {INITIAL_VLS,getElevationAt,getTerrainTypeAt} from './mapData.js';
      ${readFileSync(game+'/src/game/terrainSight.js','utf8')}
      export const usesBlood = typeof cast === 'function';`},
    banner:{js:`const self={location:{search:'?map=${map}'}};`},
    define:{__SIGHT_WASM__:JSON.stringify(blood?wasm:null)},
    format:'esm',bundle:true,write:false
  });
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
function u32(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(key,data){
  const body=Buffer.concat([Buffer.from(key),data]);
  return Buffer.concat([u32(data.length),body,u32(crc32(body))]);
}
function png(file,pixels){
  const header=Buffer.concat([u32(W),u32(H),Buffer.from([8,2,0,0,0])]);
  writeFileSync('dist/'+file,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',header),chunk('IDAT',deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]));
}
function sample(sim,points){

  const data=sim.INITIAL_VLS.map(v=>{
    const eye={...v,y:sim.getElevationAt(v.x,v.z)};
    return Uint8Array.from(points,p=>({RIDGE:1,WOODS:2}[sim.terrainObstruction(null,eye,p)]||0));
  });
  return data;
}
(async()=>{
  const maps=[];
  for(const [map,title] of Object.entries(missions)){
    const js=await load(map,false);
    const blood=await load(map,true);
    assert.equal(blood.mapId,map);
    assert.equal(js.usesBlood,false);
    assert.equal(blood.usesBlood,true);
    const points=Array.from({length:W*H},(_,i)=>{
      const x=(i%W)*4-478,z=Math.floor(i/W)*4-318;
      return {x,z,y:js.getElevationAt(x,z),type:js.getTerrainTypeAt(x,z)};
    });
    // Check every output pixel against the live JS terrain rules before publishing.
    const candidate=sample(blood,points);
    assert.deepEqual(candidate,sample(js,points));
    const objectives=js.INITIAL_VLS.map((v,j)=>{
      const pixels=Buffer.alloc((3*W+1)*H);
      const counts=[0,0,0];
      points.forEach(({type,y},i)=>{
        const kind=candidate[j][i]; counts[kind]++;
        const left=points[i%W ? i-1 : i].y, up=points[i<W ? i : i-W].y;
        const shade=Math.max(-16,Math.min(16,Math.round((y-left+y-up)*3)*4));
        const offset=3*i+Math.floor(i/W)+1;
        const rgb=[[232,194,109],[74,78,76],[46,106,98]][kind];
        const edge=type==='road'||type==='bridge'?26:type==='water'?-26:type==='forest'?-8:0;
        rgb.forEach((c,k)=>pixels[offset+k]=Math.min(255,Math.max(0,c+shade+edge)));
      });
      const image=map+'-'+j+'.png';
      png(image,pixels);
      return {name:v.name,image,x:((v.x+480)/9.6).toFixed(2),z:((v.z+320)/6.4).toFixed(2),
        pct:counts.map(n=>(100*n/points.length).toFixed(1))};
    });
    maps.push({map,title,objectives});
    console.log(map,objectives.length * points.length,'rays matched');
  }
  writeFileSync('results.json',JSON.stringify(maps,null,2)+'\n');
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1});
