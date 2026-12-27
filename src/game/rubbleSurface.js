import * as THREE from 'three';

export function isConcreteRuin(b) {
  return b.kind==='bunker' || b.kind==='silo' || b.kind==='gateway' ||
    (b.kind==='apartment' && b.style!=='motel');
}

// The stock crater atlas contains fired clay. Reuse its relief and footprint,
// but turn the spill around panel buildings and silos into grey aggregate.
export function concreteSpill(base) {
  const mat=base.clone();
  mat.name='Concrete spill';
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float dustLuma = dot(diffuseColor.rgb, vec3(.299, .587, .114));
      diffuseColor.rgb = vec3(1.04, 1., .94) * dustLuma;
    `);
  };
  return mat;
}

// A single tile shared by every collapsed building. Channels store soot,
// angular aggregate, split edges and mineral grain. The noise lattices wrap
// exactly and the GPU prefilters all four channels for the overhead camera.
function fractureTile() {
  const size = 256, pixels = new Uint8Array(size * size * 4);
  let seed = 13681;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const table = Float32Array.from({length:size*size},random);
  const sample = (x,y,mask) => table[(x & mask) + ((y & mask) << 8)];
  function noise(x,y,step) {
    const mask = size/step-1;
    const i = Math.floor(x/step), j = Math.floor(y/step);
    const u = x/step-i, v = y/step-j;
    const a = sample(i,j,mask)*(1-u) + sample(i+1,j,mask)*u;
    const b = sample(i,j+1,mask)*(1-u) + sample(i+1,j+1,mask)*u;
    return a*(1-v) + b*v;
  }
  const byte = n => Math.max(0,Math.min(255,n*255));
  for (let y=0,k=0; y<size; y++) for (let x=0; x<size; x++) {
    const grain = random(), grit = noise(x,y,4);
    const u = (x+2.3*grit+grain)/16, v = (y+2.4*noise(y,x,8))/16;
    const i = Math.floor(u), j = Math.floor(v);
    let near = 9, next = 9, shard = 0;
    for (let ix=i-1; ix<=i+1; ix++) for (let iy=j-1; iy<=j+1; iy++) {
      const dx = u-ix-.1-.8*sample(ix,iy,15);
      const dy = v-iy-.1-.8*sample(iy+4,ix+6,15);
      const d = dx*dx+dy*dy;
      if (d < near) {
        next = near;
        near = d;
        shard = sample(ix+2,iy+11,15);
      } else if (d < next) next = d;
    }
    const soot = .47*noise(x,y,64)+.31*noise(y,x,16)+.22*grit;
    const rim = Math.max(0,1-(next-near)*9);
    pixels[k++] = byte(soot);
    pixels[k++] = byte(.5 + (shard-.5)*.54 + (grit-.5)*.53 + (grain-.5)*.45 - rim*.3);
    pixels[k++] = byte(rim*(.2+soot));
    pixels[k++] = byte(grain);
  }
  const tile = new THREE.DataTexture(pixels,size,size);
  tile.name = 'Crushed masonry • 2.4 m';
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.needsUpdate = true;
  return tile;
}

const surface = /* glsl */ `
  // Project in metres so the fresh cuts keep their scale even on long,
  // steep slabs. A second, offset projection breaks up repeated stains.
  vec3 nRock = transformDirectionByInverseViewMatrix(normal,viewMatrix);
  vec3 wRock = nRock*nRock;
  wRock *= wRock;
  wRock /= dot(wRock,vec3(1.0));
  vec3 pRock = vRock.xyz / 2.4;
  vec4 rock = texture2D(uRubbleTile,pRock.zy)*wRock.x
            + texture2D(uRubbleTile,pRock.xz)*wRock.y
            + texture2D(uRubbleTile,pRock.xy)*wRock.z;
  vec4 stain = texture2D(uRubbleTile,(pRock.xz + vec2(.42,.73)*pRock.y)*.39);
  float crust = smoothstep(.33,.72,rock.r*.65+stain.r*.35);
  float split = rock.b * smoothstep(.29,.59,stain.g);
  float grit = rock.g-.47;
  float dust = max(0.0,nRock.y)*crust;
  float toe = smoothstep(-.08,.64,vRock.w + .24*(stain.g-.5));
  vec3 body = diffuseColor.rgb;
  // Let the underlying fired clay, wood and concrete colors show through
  // chalk and soot. Keep the vertex contact shadows under the loose grit.
  vec3 chalk = vec3(1.09,1.00,.87)*dot(body,vec3(.46,.48,.20));
  body = mix(body,chalk,dust*.57);
  body *= (.58+.42*toe)*(.65+.57*crust);
  body *= clamp(1.0 + 1.18*grit + .46*(rock.a-.5) - .69*split,.21,1.73);
  diffuseColor.rgb = body + chalk*(.37*smoothstep(.68,.93,rock.g) + .23*split);

  // Height gradients from the same filtered samples. No tangent buffer
  // and no extra normal-map fetches on small fragments.
  vec3 dxRock = dFdx(-vViewPosition), dyRock = dFdy(-vViewPosition);
  vec3 slopeX = cross(dyRock,normal), slopeY = cross(normal,dxRock);
  float detRock = dot(dxRock,slopeX);
  float relief = (.031*rock.g - .017*split + .006*rock.a) * uReliefScale;
  vec3 gradRock = dFdx(relief)*slopeX + dFdy(relief)*slopeY;
  normal = normalize(normal - sign(detRock)*gradRock/max(abs(detRock),.00004));
`;

let tile, users = 0;
export function createRubbleMaterial(reliefScale = 1) {
  tile ??= fractureTile();
  users++;
  const mat = new THREE.MeshStandardMaterial({
    name:'Spalled masonry', vertexColors:true, side:THREE.DoubleSide, roughness:.95
  });
  mat.userData.clonedForInstance = true;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uRubbleTile = {value:tile};
    shader.uniforms.uReliefScale = {value:reliefScale};
    shader.vertexShader = 'varying vec4 vRock;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vec4 localRock = vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        localRock = instanceMatrix * localRock;
      #endif
      vRock = vec4((modelMatrix * localRock).xyz,position.y);`);
    shader.fragmentShader = 'varying vec4 vRock;\nuniform sampler2D uRubbleTile;\nuniform float uReliefScale;\n' +
      shader.fragmentShader.replace('#include <normal_fragment_maps>',surface);
  };
  mat.addEventListener('dispose',function release() {
    mat.removeEventListener('dispose',release);
    if (--users === 0) {
      tile.dispose();
      tile = null;
    }
  });
  return mat;
}
