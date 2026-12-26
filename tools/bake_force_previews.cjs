// Run while the dev server is up. Requires Playwright and a local Chromium.
// Render the actual game meshes once so opening the planner never spins up a second WebGL scene.
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME || '/usr/bin/google-chrome-stable',
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page=await browser.newPage();
    await page.route('**/force-studio',route=>route.fulfill({contentType:'text/html',
      body:'<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>'}));
    await page.goto((process.env.FRONT_URL || 'http://127.0.0.1:4173')+'/force-studio');
    const data=await page.evaluate(async()=>{
      const T=await import('three');
      const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
      const {UNIT_CATALOG}=await import('/src/game/simCore.js');
      const {previewKeys}=await import('/src/game/forcePlanner.js');
      const {createSoldierRig,extractSoldierRigTemplate,updateSoldierRig}=await import('/src/game/soldierRig.js');
      const {makeCrewWeapon,crewStation}=await import('/src/game/crewWeaponModels.js');
      const {fitSpecialistKit,fitVehicleStores}=await import('/src/game/worldModels.js');
      const w=256,h=144, output=document.createElement('canvas');
      output.width=w*4; output.height=h*8;
      const ctx=output.getContext('2d');
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(w*2,h*2);
      const scene=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,.01,150);
      const light=(color,intensity,x,y,z)=>{
        const key=new T.DirectionalLight(color,intensity);
        key.position.set(x,y,z); scene.add(key);
      };
      scene.add(new T.HemisphereLight(0xfff8ef,0xbdc9d3,2.2));
      light(0xffead5,3.7,-5,8,3); light(0xc2e5ff,4.8,2,3,-6);
      const loader=new GLTFLoader(), cache=new Map();
      const load=async name=>(await loader.loadAsync('/assets/models/'+name+'.glb')).scene;
      for(const [side,faction] of ['orelia','severia'].entries()) {
        const field=await loader.loadAsync('/assets/models/field_'+faction+'.glb');
        const template=extractSoldierRigTemplate(field,faction);
        for(const u of UNIT_CATALOG[faction]){
          if(u.category==='support')continue;
          const kind=u.id.slice(4), index=previewKeys.indexOf(kind)+16*side;
          if(index<16*side)throw new Error(kind);
          const group=new T.Group();
          const soldier=(role,x,z,yaw=0,stance='idle')=>{
            const rig=createSoldierRig(template,faction,role,u.variant || u.modelKey);
            for(let i=0;i<15;i++)updateSoldierRig(rig,{stance,dt:.04});
            rig.root.position.set(x,0,z);
            rig.root.rotation.y=yaw;
            group.add(rig.root);
          };
          if(u.isVehicle){
            const body=await load(u.modelKey+'_'+faction);
            fitVehicleStores(cache,body,u.modelKey,faction,kind==='recon');
            if(kind==='recon')fitSpecialistKit(cache,body,kind,null,faction);
            if(kind==='cavalry')for(let i=0;i<3;i++)body.getObjectByName('Passenger_'+i).visible=false;
            group.add(body);
          } else if(u.crewWeapon==='gun' || u.crewWeapon==='mortar'){
            const rig=makeCrewWeapon(u);
            if(rig.packed)rig.packed.visible=false;
            rig.trails.forEach((mesh,i)=>mesh.rotation.set(rig.openAngle,i?-.387:.387,0,'YXZ'));
            group.add(rig.root);
            const crew={...u,operatorIndex:0,weaponYaw:0,soldiers:[{alive:true},{alive:true}]};
            for(const [i,role] of ['gunner','loader'].entries()){
              const {x,z,yaw}=crewStation(crew,i,1);
              soldier(role,x,z,yaw,'crouch');
            }
          } else if(kind==='command'){
            soldier('officer',-.45,-.28);
            soldier('drone_op',.38,.12);
            const drone=field.scene.getObjectByName('drone').clone();
            drone.position.set(.42,1.94,1.16);
            group.add(drone);
          } else if(kind==='atgm'){
            soldier('gunner',.22,-.27,0,'crouch');
            soldier('loader',-.67,-.8,-.3,'crouch');
          } else if(kind==='support'){
            soldier('mg',.21,.16,0,'crouch');
            soldier('loader',-.62,-.63,-.28,'crouch');
          } else if(kind==='breach'){
            soldier('thermobaric',-.35,.15);soldier('breacher',.62,.36);
          } else if(kind==='scout'){
            soldier('spotter',-.28,.42,0,'crouch');
            soldier('leader',.65,.58,-.48);
          } else if(kind==='engineer'){
            soldier('engineer',-.3,.32,2.13);
            soldier('rifle',.61,.51);
          } else {
            soldier('rifle',-.71,-.85,-.2);
            soldier('leader',.59,.61,.26);
            soldier('rifle',-.57,.38,0,'crouch');
          }
          scene.add(group);
          group.rotation.y=u.isVehicle?1.02:u.crewWeapon==='gun'?-.91:.91;
          group.rotation.x=u.isVehicle || u.crewWeapon ? .28:.14;
          group.updateMatrixWorld(true);
          const box=new T.Box3();
          group.traverseVisible(o=>{
            if(!o.isMesh)return;
            const shape=o.isSkinnedMesh?o:o.geometry;
            shape.computeBoundingBox();
            box.union(shape.boundingBox.clone().applyMatrix4(o.matrixWorld));
          });
          const c=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
          const r=Math.max(size.x*h/w,size.y)*.53;
          cam.position.set(c.x,c.y,c.z+30);
          cam.left=-r*w/h;cam.right=r*w/h;cam.top=r;cam.bottom=-r;
          cam.updateProjectionMatrix();
          renderer.render(scene,cam);
          ctx.drawImage(renderer.domElement,index%4*w,Math.floor(index/4)*h,w,h);
          scene.remove(group);
        }
      }
      return output.toDataURL('image/webp',.93);
    });
    fs.writeFileSync(path.join(__dirname,'../assets/previews/deployment.webp'),Buffer.from(data.split(',')[1],'base64'));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
