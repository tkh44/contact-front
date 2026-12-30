import * as THREE from 'three';

// Keep the ground shader's existing XY + roughness layout. Store normal Z
// in the otherwise unused fourth byte for the standard mesh materials.
// Upload as raw bytes because round-tripping Z as canvas alpha premultiplies
// the other channels, visibly damaging detail around shallow normals.
export function terrainChannels(normals, roughness, size) {
  for (let i=0; i<normals.length; i+=4) {
    normals[i+3]=normals[i+2];
    normals[i+2]=roughness[i];
  }
  const bytes=new Uint8Array(normals.buffer,normals.byteOffset,normals.byteLength);
  const texture=new THREE.DataTexture(bytes,size,size);
  texture.flipY=true;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  return texture;
}

export function bindTerrainChannels(material,texture) {
  material.normalMap=material.roughnessMap=texture;
  // Keep the different map_fragment transforms on concrete and soil. Each
  // needs its own program even though they share one terrain source.
  const key=material.customProgramCacheKey();
  const previous=material.onBeforeCompile;
  material.customProgramCacheKey=()=>key+'-terrain-xyRz';
  material.onBeforeCompile=function(shader,renderer) {
    previous.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',
        THREE.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g','texelRoughness.b'))
      .replace('#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv ).xyz','vNormalMapUv ).xyw'));
  };
  material.needsUpdate=true;
}
