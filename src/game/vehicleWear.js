// The hull and turret each have their own local +Z-forward coordinates.
// Marks follow the component, including a traversing turret. Damage reports
// identify a system, not a precise point of penetration.
import * as THREE from 'three';

const faults = {engine:1, tracks:2, traverse:4, optics:8, secondary:16, smoke:32};
const equipment = faults.optics | faults.secondary | faults.smoke;
const engineBay = {
  tank:[.48,1.27,-2.64], btr:[.37,1.68,-2.94],
  ifv:[.62,1.36,2.38], cavalry:[.20,1.15,1.86]
};

function faultMask(unit) {
  if (!unit) return 0;
  let mask = unit.immobilized ? faults.tracks : 0;
  mask |= faults[unit.damagedComponent] || 0;
  if (unit.otherFaults) for (const key of unit.otherFaults) mask |= faults[key] || 0;
  return mask;
}

// Attach only to a vehicle's private materials on first damage. No new
// geometry, render passes, textures or per-frame allocations. Preserve the
// suspension shader and distinguish its program from the plain hull.
function attach(material, marks, bay) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/field-wear';
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this,shader,renderer);
    shader.uniforms.uMarks = marks;
    shader.uniforms.uBay = bay;
    shader.vertexShader = 'varying vec3 vArmor;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vArmor = position;');
    shader.fragmentShader = `
      varying vec3 vArmor;
      uniform vec4 uMarks;
      uniform vec3 uBay;
      float fleck(vec3 p) {
        p=fract(p*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yxz+33.33);
        return fract((p.x+p.y)*p.z);
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      if (dot(uMarks,uMarks)>0.) {
        vec3 p=vArmor;
        float d=2.;
        if (uMarks.x>0.) d=min(d,length((p-uBay)*vec3(.72,1.1,.84)));
        if (uMarks.y>0.) d=min(d,length(vec3(abs(p.x)-1.44,p.y-.57,(p.z+.87)*.53)));
        if (uMarks.z>0.) d=min(d,length((p-vec3(.54,.1,.17))*vec3(.69,2.2,.78)));
        if (uMarks.w>0.) d=min(d,length((p-vec3(.28,.64,.76))*vec3(1.15,1.25,1.18)));
        if(d<1.48) {
          float grain=fleck(floor(p*96.));
          d+=.22*(fleck(floor(p*13.))-.5)+.24*(grain-.5)+.08*sin(p.x*9.+p.z*6.)*cos(p.z*8.);
          float rust=1.-smoothstep(.64,1.3,d);
          float charred=1.-smoothstep(.43,.96,d);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.72,.44,.29),rust);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.12+vec3(.009,.008,.007)*grain,charred*.97);
        }
      }`);
  };
  material.needsUpdate = true;
}

export function syncWear(rig,unit) {
  if (!rig || !engineBay[rig.type]) return;
  const mask=faultMask(unit);
  if (mask===(rig.wear?.mask ?? 0)) return;
  if (!rig.wear) {
    const bay={value:new THREE.Vector3(...engineBay[rig.type])};
    const hull={value:new THREE.Vector4(0,0,0,0)}, turret={value:new THREE.Vector4(0,0,0,0)};
    const seen=new Set();
    rig.model.traverse(obj=>{
      if (!obj.isMesh || !obj.material?.userData?.clonedForInstance || seen.has(obj.material)) return;
      const marks=/^(Turret_|Heavy_MG|Cannon_|Autocannon_|ATGM_)/.test(obj.name) ? turret
        : /^(Hull_|Chassis|Tracks|Running_Gear|Wheels_)/.test(obj.name) ? hull : null;
      if (!marks) return;
      attach(obj.material,marks,bay);
      seen.add(obj.material);
    });
    rig.wear={bay,hull,turret,mask:0,untilPuff:0};
  }
  const wear=rig.wear;
  wear.mask=mask;
  wear.hull.value.set(mask & faults.engine,mask & faults.tracks,0,0);
  wear.turret.value.set(0,0,mask & faults.traverse,mask & equipment);
  if (!(mask & faults.engine)) wear.untilPuff=0;
}

const exhaust = new THREE.Vector3();
export function ventEngine(rig,dt,atmosphere) {
  const wear=rig.wear;
  if (!atmosphere || !wear || !(wear.mask & faults.engine) || !(dt>0)) return;
  wear.untilPuff-=dt;
  if (wear.untilPuff>0) return;
  wear.untilPuff=.31;
  rig.model.localToWorld(exhaust.copy(wear.bay.value));
  atmosphere.engineSmoke(exhaust);
}
