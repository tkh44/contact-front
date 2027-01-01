import * as THREE from 'three';

// One texel per composer pixel, two RGBA16F buffers and a depth buffer.
// Bound the extra GPU storage to about 40 MiB. Larger views render directly.
const MAX_PIXELS = 1920 * 1080;
const SETTLE_FRAMES = 5;

function groundPass(source) {
  const shader = {
    uniforms: {},
    vertexShader: `#include <common>
      void main() {
        #include <begin_vertex>
        #include <project_vertex>
      }`,
    fragmentShader: `layout(location=0) out vec4 outBase;
      layout(location=1) out vec4 outDetail;
      #include <common>
      void main() {
        #include <map_fragment>
      }`
  };
  // Use exactly the live ground's projection, derivatives and texture layers.
  source.onBeforeCompile(shader);
  return new THREE.ShaderMaterial({
    ...shader, glslVersion: THREE.GLSL3, defines: { WRITE_GROUND: 1 }
  });
}

export function createTerrainCache(mesh, uniforms) {
  // Allocate the second material immediately after the original so opaque
  // sorting is unchanged, including equal-depth road and ground fragments.
  const source = mesh.material;
  const cached = source.clone();
  const inputs = Object.entries(uniforms)
    .filter(([key, u]) => u.value?.isTexture && key !== 'uFowMap' && key !== 'uCraterCut')
    .map(([, uniform]) => ({ uniform, texture: null, version: -1 }));
  const projection = new THREE.Matrix4(), view = new THREE.Matrix4();
  const stats = { groundBuilds: 0, groundHits: 0 };
  let unavailable = false, ready = false;
  let target, pass, stable = 0, width = 0, height = 0;
  cached.defines.READ_GROUND = 1;
  cached.onBeforeCompile = shader => {
    source.onBeforeCompile(shader);
    shader.uniforms.groundBase = { value: target.textures[0] };
    shader.uniforms.groundDetail = { value: target.textures[1] };
    shader.fragmentShader = 'uniform highp sampler2D groundBase, groundDetail;\n' + shader.fragmentShader;
  };

  function release() {
    stable = width = height = 0;
    ready = false;
    if (!target) return;
    cached.dispose();
    pass.material.dispose();
    target.dispose();
    target = pass = null;
  }

  function prepare(renderer, camera, buffer) {
    if (unavailable || !mesh.visible || !buffer || buffer.width * buffer.height > MAX_PIXELS ||
        buffer.samples || !renderer.extensions.has('EXT_color_buffer_float')) {
      release();
      return;
    }
    camera.updateMatrixWorld();
    // The dynamic cut mask, deployment overlay, fog, lighting and shadows
    // are evaluated in the regular pass, including on every cache hit.
    let changed = width !== buffer.width || height !== buffer.height ||
      !projection.equals(camera.projectionMatrix) || !view.equals(camera.matrixWorldInverse);
    for (const input of inputs) {
      const texture = input.uniform.value;
      if (texture !== input.texture || texture.version !== input.version) {
        input.texture = texture;
        input.version = texture.version;
        changed = true;
      }
    }
    if (changed) {
      width = buffer.width;
      height = buffer.height;
      projection.copy(camera.projectionMatrix);
      view.copy(camera.matrixWorldInverse);
      stable = 0;
      return;
    }
    if (++stable < SETTLE_FRAMES) return;
    if (stable === SETTLE_FRAMES) {
      if (!target) {
        target = new THREE.WebGLRenderTarget(width, height, {
          count: 2, type: THREE.HalfFloatType,
          minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter
        });
        pass = new THREE.Mesh(mesh.geometry, groundPass(source));
        pass.onBeforeRender = mesh.onBeforeRender;
        pass.onAfterRender = mesh.onAfterRender;
      }
      const resized = target.width !== width || target.height !== height;
      target.setSize(width, height);
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(target);
        // Check completeness on allocation only, never on the usual hit path.
        if (resized || !ready) {
          const gl = renderer.getContext();
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            unavailable = true;
            release();
            return;
          }
          ready = true;
        }
        renderer.render(pass, camera);
        stats.groundBuilds++;
      } finally {
        renderer.setRenderTarget(previous);
      }
    }
    stats.groundHits++;
    // Weather and night tint remain live even with a stationary camera.
    cached.color.copy(source.color);
    mesh.material = cached;
  }
  function restore() { mesh.material = source; }
  return { prepare, restore, release, stats, dispose: release };
}
