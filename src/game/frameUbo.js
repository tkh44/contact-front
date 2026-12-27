import * as THREE from 'three';

export const FRAME_UBO_NAME = 'FrameUniforms';
export const FRAME_UBO_ALIGNMENT_BYTES = 16;
export const FRAME_UBO_BYTE_SIZE = 48;

/**
 * Strict std140 16-byte-aligned layout for the shared per-frame WebGL2 UBO.
 * Every field is a vec4 (16 bytes, 16-byte boundary) so Chrome ANGLE Vulkan
 * SPIR-V validation never hits vec3 padding mismatches.
 */
export const FRAME_UBO_LAYOUT = Object.freeze([
  Object.freeze({ name: 'uTimeWind', type: 'vec4', components: 4, offset: 0, size: 16 }),
  Object.freeze({ name: 'uSunDirHeight', type: 'vec4', components: 4, offset: 16, size: 16 }),
  Object.freeze({ name: 'uCamPosZoom', type: 'vec4', components: 4, offset: 32, size: 16 })
]);

export const FRAME_UBO_GLSL_BLOCK = `
layout(std140) uniform ${FRAME_UBO_NAME} {
  vec4 uTimeWind;
  vec4 uSunDirHeight;
  vec4 uCamPosZoom;
};
`;

export const FRAME_UNIFORMS_FALLBACK_GLSL = `
uniform vec4 uTimeWind;
uniform vec4 uSunDirHeight;
uniform vec4 uCamPosZoom;
`;

function safeNumber(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Validate that a THREE.UniformsGroup conforms strictly to std140 16-byte vec4
 * packing (no vec3/scalar alignment traps on ANGLE Vulkan).
 */
export function validateStd140Layout(group) {
  const errors = [];
  if (!group || !group.isUniformsGroup) {
    return { valid: false, byteSize: 0, offsets: [], errors: ['Expected THREE.UniformsGroup'] };
  }
  if (!group.name || typeof group.name !== 'string') {
    errors.push('UniformsGroup.name must be a non-empty string');
  }
  const uniforms = Array.isArray(group.uniforms) ? group.uniforms : [];
  let offset = 0;
  const offsets = [];
  for (let i = 0; i < uniforms.length; i++) {
    const u = uniforms[i];
    const val = u?.value;
    if (!val || !val.isVector4) {
      errors.push(`Uniform[${i}] must be a THREE.Vector4 for strict 16-byte std140 packing`);
      continue;
    }
    if (offset % FRAME_UBO_ALIGNMENT_BYTES !== 0) {
      errors.push(`Uniform[${i}] offset ${offset} is not 16-byte aligned`);
    }
    offsets.push({ index: i, offset, size: 16 });
    offset += 16;
  }
  if (offset === 0 || offset % FRAME_UBO_ALIGNMENT_BYTES !== 0) {
    errors.push(`Total byte size ${offset} must be a non-zero multiple of 16`);
  }
  return {
    valid: errors.length === 0,
    byteSize: offset,
    offsets,
    errors
  };
}

/**
 * Shared WebGL2 std140 per-frame UBO controller (`FrameUniforms`).
 * Updates once per frame with zero allocations, attaches to WebGL2 shaders via
 * `material.uniformsGroups`, and falls back cleanly to standard uniforms when
 * running without WebGL2.
 */
export class FrameUboController {
  constructor(renderer = null) {
    this.isWebGL2 = Boolean(
      renderer?.capabilities?.isWebGL2 && typeof THREE.UniformsGroup === 'function'
    );
    this._disposed = false;
    this._contextLost = false;
    this._updateCount = 0;

    // Shared Vector4 instances backing both the WebGL2 UBO and fallback uniforms.
    this.timeWind = new THREE.Vector4(0, 0.65, 0.85, 0.52);
    this.sunDirHeight = new THREE.Vector4(0.6, 0.7, -0.4, 96);
    this.camPosZoom = new THREE.Vector4(0, 96, 80, 1);

    this.uniforms = {
      uTimeWind: new THREE.Uniform(this.timeWind),
      uSunDirHeight: new THREE.Uniform(this.sunDirHeight),
      uCamPosZoom: new THREE.Uniform(this.camPosZoom)
    };

    this.group = null;
    if (typeof THREE.UniformsGroup === 'function') {
      const group = new THREE.UniformsGroup();
      group.setName(FRAME_UBO_NAME);
      group.setUsage(THREE.DynamicDrawUsage);
      group.add(this.uniforms.uTimeWind);
      group.add(this.uniforms.uSunDirHeight);
      group.add(this.uniforms.uCamPosZoom);
      this.group = group;
    }
  }

  get layout() {
    return FRAME_UBO_LAYOUT;
  }

  get byteSize() {
    return FRAME_UBO_BYTE_SIZE;
  }

  get updateCount() {
    return this._updateCount;
  }

  get glslDeclaration() {
    return this.isWebGL2 && this.group ? FRAME_UBO_GLSL_BLOCK : FRAME_UNIFORMS_FALLBACK_GLSL;
  }

  /**
   * Sync per-frame values in-place (zero allocations).
   */
  update(params = {}) {
    if (this._disposed) return false;
    const elapsed = safeNumber(params.elapsed, this.timeWind.x);
    const windStrength = safeNumber(params.windStrength, this.timeWind.y);
    const windDirX = safeNumber(params.windDirX, this.timeWind.z);
    const windDirZ = safeNumber(params.windDirZ, this.timeWind.w);
    this.timeWind.set(elapsed, windStrength, windDirX, windDirZ);

    const sunDir = params.sunDir;
    const sx = safeNumber(sunDir?.x, this.sunDirHeight.x);
    const sy = safeNumber(sunDir?.y, this.sunDirHeight.y);
    const sz = safeNumber(sunDir?.z, this.sunDirHeight.z);
    const camHeight = safeNumber(params.camHeight, this.sunDirHeight.w);
    this.sunDirHeight.set(sx, sy, sz, camHeight);

    const camPos = params.camPos;
    const cx = safeNumber(camPos?.x, this.camPosZoom.x);
    const cy = safeNumber(camPos?.y, this.camPosZoom.y);
    const cz = safeNumber(camPos?.z, this.camPosZoom.z);
    const zoom = safeNumber(params.zoom, this.camPosZoom.w);
    this.camPosZoom.set(cx, cy, cz, zoom);

    this._updateCount++;
    return true;
  }

  /**
   * Bind this FrameUniforms UBO (WebGL2) or fallback uniforms (WebGL1/mock)
   * onto a THREE.ShaderMaterial.
   */
  attachToMaterial(material) {
    if (!material || this._disposed) return false;
    if (this.isWebGL2 && this.group) {
      if (!Array.isArray(material.uniformsGroups)) {
        material.uniformsGroups = [];
      }
      if (!material.uniformsGroups.includes(this.group)) {
        material.uniformsGroups.push(this.group);
      }
      return true;
    }
    material.uniforms = material.uniforms || {};
    material.uniforms.uTimeWind = this.uniforms.uTimeWind;
    material.uniforms.uSunDirHeight = this.uniforms.uSunDirHeight;
    material.uniforms.uCamPosZoom = this.uniforms.uCamPosZoom;
    return true;
  }

  onContextLost() {
    this._contextLost = true;
  }

  onContextRestored() {
    this._contextLost = false;
    // Three.js WebGLRenderer.onContextRestore recreates WebGLUniformsGroups,
    // which automatically re-allocates the GL buffer for this.group on next draw.
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this.group && typeof this.group.dispose === 'function') {
      this.group.dispose();
    }
    this.group = null;
  }
}

export function createFrameUbo(renderer = null) {
  return new FrameUboController(renderer);
}
