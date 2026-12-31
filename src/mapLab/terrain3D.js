// Site plans in map metres. Extra trees are scenery, never concealed cover.
// Leave the open parts of each approach legible and the inner rail clear.
const yard = [
  [-188,-129,-75,-127],[-61,-130,15,-126],[92,-125,202,-122],
  [177,-94,193,94],[156,102,34,113],[-197,-61,-202,44],
  [-151,-74,-157,-17],[-174,133,-95,134],[69,51,128,67]
];
const estate = [
  [-592,-379,-590,-245],[-591,210,-590,382],
  [-334,-568,249,-569],[317,-568,519,-569],
  [-390,-330,-380,325],[-249,-327,-247,315],
  [-336,453,237,453],[-329,564,154,562],
  [358,351,358,-297],[445,285,444,-283],
  [562,-281,560,-195],[498,391,535,568],[263,496,278,559]
];
const plain = [
  [-431,88,-375,109],[-420,-241,-245,-226],[-190,-206,-122,-212],
  [127,-257,351,-281],[409,-168,406,-51],[381,252,123,246],
  [9,265,-263,272],[-72,91,-84,203],[52,-122,46,-53],
  [83,62,159,70],[225,138,245,194],[-182,-105,-86,-113]
];
const alignments={yard,shift:yard,dusk:yard,estate,plain};

// Group by short runs so one squad only fades its own stretch of canopy.
// Use a local random sequence. Moving a plot must never change combat rolls.
export function landscapeScreens(key, THREE, world, kit, placeTrees, clearPlantingSite, map) {
  const runs=alignments[key]||[], screens=[];
  let seed=170614;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const [x0,z0,x1,z1] of runs) {
    const distance=Math.hypot(x1-x0,z1-z0);
    const formal=runs===estate;
    const count=Math.ceil(distance/(formal?12:8));
    for(let i=0;i<count;i+=15) {
      const trees=[], canopyMeshes=[];
      for(let j=i;j<Math.min(i+15,count);j++) {
        const t=(j+.5)/count;
        if(!formal&&random()<.16)continue;
        const x=x0+t*(x1-x0)+(formal?0:random()*6-3);
        const z=z0+t*(z1-z0)+(formal?0:random()*6-3);
        if(!clearPlantingSite(x,z,4.5)||map.isInForestAt(x,z))continue;
        if(map.INITIAL_VLS.some(v=>Math.hypot(v.x-x,v.z-z)<v.radius+5))continue;
        const pine=runs===yard&&random()<.6;
        const species=pine?'hemlock':formal?'maple':'birch';
        const h=formal ? .92+.13*random() : .62+.48*random();
        const tint=new THREE.Color(pine?0xb6cdad:formal?0xe2ae7d:0xcad590)
          .multiplyScalar(.83+.37*random());
        trees.push({species,x,z,h,w:h*(pine ? .86 : 1),angle:random()*Math.PI*2,tint});
      }
      if(!trees.length)continue;
      placeTrees(kit,world,trees,canopyMeshes);
      screens.push({trees,canopyMeshes,faded:false});
    }
  }
  return screens;
}

// Apply these to display copies only. A change of roof finish must not change
// a save, the garrison rules, or the resistance of the underlying structure.
export const houseStyle={
  'Brake room':'post','Laundry':'station','Apple shed':'baker',
  'Clerk’s hut':'dovecote','Cottages':'orchard',
  'North arcade':'depot','South arcade':'depot','Hall of Coins':'post',
  'Palace chapel':'lodge','Tack room':'shepherd','Old stables':'station',
  'Coach doors':'mill','Orangery':'garden','Bell tower':'dovecote',
  'Magazine':'depot','Switchboard':'baker','Gun workshop':'cider',
  'Press house':'cider','Store':'post','Grain elevator':'station',
  'Weigh station':'depot','Granary':'mill','Grandstand':'post',
  'Horse barn':'baker','Pump station':'dovecote'
};
