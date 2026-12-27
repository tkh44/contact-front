// Gallery-only adapters. Importing the catalog alone has no renderer dependencies.
import { Group, Mesh, MeshLambertMaterial, DoubleSide } from 'three';
import { buildings, crossings, elevation } from './laurelGateData.js';
import { buildGristmill } from './laurelGristmill.js';
import { eastBastion } from './eastBastion.js';
import { bunkerInterior } from './bunkerInterior.js';
import { buildRoadSpan, buildFootbridge } from './laurelBridges.js';
import { buildTrestleFallback } from './siverskCrossings.js';
import { villageHouse, motelHouse } from './village.js';
import { siverskCottage } from './architecture.js';
import { interior, masonryDebris } from './buildingInterior.js';
import { buildWindmill } from './windmill.js';
import { churchExterior, fuelTruck } from './axleModels.js';
import { makeCrewWeapon } from './crewWeaponModels.js';
import { sensorParts, chassisParts, bustleParts } from './vehicleKits.js';
import { assistantPack, foldingStand, missileTripod, mortarRound } from './specialistModels.js';
import { equipmentMesh, createWoodlandKit } from './worldModels.js';
import { buildLaurelCamp } from './laurelCamp.js';
import { addRiverCraft } from './riverCraft.js';

const plot = id => buildings.find(b=>b.id===id);
const kitPaint = {
  east:false, brass:0xd4a652, webbing:0x746b49, pack:0x5d573e, packTrim:0x35392d, tape:0xebb63e,
  gunMetal:0x262925, gunSteel:0x353933, lens:0x67b2bd, hazard:0xe28334
};

// Return a fresh, caller-owned Object3D at the factory's original scale.
// Preserve the local frame for turntables, bone attachments and materials.
export function modelSample(id) {
  const root = new Group();
  switch(id) {
    case 'gristmill': {
      const b=plot('mynatt_mill');
      const {house,footing,drive}=buildGristmill(b,elevation(b.x,b.z));
      return root.add(house,footing,drive);
    }
    case 'bastion': {
      const b={...plot('bunker_east_knob'),hp:200,state:'cutaway2'};
      return bunkerInterior(b).add(eastBastion(b,elevation));
    }
    case 'casemate': return bunkerInterior(plot('bunker_north_gate'));
    case 'church': return churchExterior();
    case 'windmill': return buildWindmill().intact;
    case 'village_house': return villageHouse(plot('town_chalet_n1'));
    case 'motel': return motelHouse(plot('town_motel_nw'));
    case 'cottage': return siverskCottage({
      id:'bldg_house_nb_west',name:'North Ramp West Corner House',kind:'house',
      x:-32,z:-93,width:14,depth:12,height:7.5,stories:2,rotY:0
    });
    case 'room': return interior(plot('town_chalet_n1'));
    case 'rubble': return masonryDebris(plot('town_chalet_n1'),true);
    case 'footbridge': buildFootbridge(root,crossings.find(c=>c.footOnly)); break;
    case 'road_spans': buildRoadSpan(root,crossings.find(c=>c.id==='c3_town_bridge')); break;
    case 'trestle': buildTrestleFallback(root); break;
    case 'fuel_truck': return fuelTruck(1).truck;
    case 'sensor': return equipmentMesh(sensorParts('orelia'));
    case 'tank_stores': return equipmentMesh(chassisParts('tank','severia',false));
    case 'bustle': return equipmentMesh(bustleParts());
    case 'missile_tripod': return equipmentMesh(missileTripod(kitPaint));
    case 'pack_ammo': case 'pack_drone': case 'pack_radio':
      return equipmentMesh(assistantPack(kitPaint,id.slice(5)));
    case 'weapon_stand': return equipmentMesh(foldingStand(kitPaint));
    case 'round': return equipmentMesh(mortarRound(kitPaint,true));
    case 'crew_weapon': case 'field_gun': case 'mortar_light': case 'mortar_medium':
      return makeCrewWeapon({faction:'orelia',variant:id==='crew_weapon'?'at_gun':id,
        crewWeapon:id.startsWith('mortar')?'mortar':'gun'}).root;
    case 'camp': {
      // The complete scene also contains a distant dispatch office and lights.
      const scene = new Group();
      buildLaurelCamp(scene,elevation);
      root.add(scene.getObjectByName('laurel-camp-equipment'),scene.getObjectByName('laurel-signals-net'));
      break;
    }
    case 'boats':
      addRiverCraft(root);
      root.children.forEach((boat,i)=>{
        boat.position.set(0,0,i*5.5);
        boat.rotation.set(0,0,0);
      });
      break;
    case 'grove': {
      const kit=createWoodlandKit();
      for(const [i,key] of ['birch','pine','hemlock','maple','snag'].entries()) {
        const tree=kit[key], stand=new Group();
        stand.position.x=(i-2)*9;
        stand.add(new Mesh(tree.trunk,kit.bark));
        if(tree.crown) stand.add(new Mesh(tree.crown,new MeshLambertMaterial({
          map:tree.map,vertexColors:true,alphaTest:.36,side:DoubleSide
        })));
        root.add(stand);
      }
      break;
    }
    default: return null;
  }
  return root;
}
