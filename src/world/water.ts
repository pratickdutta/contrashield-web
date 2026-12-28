import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

export const MAX_RINGS = 10
/** Region of the lake covered by the flow map: x, z of the corner, then size, in metres. */
const REGION = [-30, -30, 60, 60] as const
/** Flow map: one steady current that parts round every rock standing in the water, plus the push of the waterfall. */
function flowMap(rocks: readonly (readonly [number, number, number])[], fall: readonly [number, number]) {
  const N = 160, d = new Uint8Array(N * N * 4), U = [1, 0.18]
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = REGION[0] + ((i + 0.5) / N) * REGION[2], z = REGION[1] + ((j + 0.5) / N) * REGION[3]; let vx = U[0], vz = U[1]
    for (const [cx, cz, R] of rocks) { const dx = x - cx, dz = z - cz, l2 = dx * dx + dz * dz; if (l2 < R * R) { vx = vz = 0; break } const k = (R * R) / l2, dot = (U[0] * dx + U[1] * dz) / l2; vx -= k * (2 * dot * dx - U[0]); vz -= k * (2 * dot * dz - U[1]) }
    const fx = x - fall[0], fz = z - fall[1], q = Math.exp(-(fx * fx + fz * fz) / 60) * 1.4, l = Math.hypot(fx, fz) || 1; vx += (fx / l) * q; vz += (fz / l) * q
    const o = (j * N + i) * 4; d[o] = THREE.MathUtils.clamp(vx * 0.25 + 0.5, 0, 1) * 255; d[o + 1] = THREE.MathUtils.clamp(vz * 0.25 + 0.5, 0, 1) * 255; d[o + 3] = 255
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t
}
/** Black lake with a true mirrored render of the scene. Rings are computed in the shader, so any scene can drop one. */
export class Water {
  readonly mesh: Reflector
  readonly u: Record<string, THREE.IUniform>
  private next = 0
  constructor(normals: THREE.Texture, size: number, y: number, fog: string, rocks: readonly (readonly [number, number, number])[], fall: readonly [number, number]) {
    const shader = {
      name: 'Lake',
      uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tN: { value: null }, tFlow: { value: flowMap(rocks, fall) }, uTime: { value: 0 }, uFlow: { value: 0.1 }, uRough: { value: 0.35 }, uMin: { value: 0.2 },
        uDeep: { value: new THREE.Color('#050505') }, uFog: { value: new THREE.Color(fog) }, uFogD: { value: 0.02 }, uRings: { value: Array.from({ length: MAX_RINGS }, () => new THREE.Vector4(0, 0, -99, 0)) },
      },
      vertexShader: /* glsl */ `uniform mat4 textureMatrix; varying vec4 vP; varying vec3 vW; void main(){ vP = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `uniform sampler2D tDiffuse, tN, tFlow; uniform float uTime, uFlow, uRough, uMin, uFogD; uniform vec3 uDeep, uFog; uniform vec4 uRings[${MAX_RINGS}]; varying vec4 vP; varying vec3 vW;
        vec2 nrm(vec2 p){ return texture2D(tN, p).xy * 2. - 1.; }
        void main(){
          vec2 p = vW.xz; float d = distance(cameraPosition, vW);
          float a = fract(uTime * .11), b = fract(a + .5), k = abs(a - .5) * 2.; vec2 f = (texture2D(tFlow, (p - vec2(${REGION[0].toFixed(1)}, ${REGION[1].toFixed(1)})) / ${REGION[2].toFixed(1)}).xy - .5) * 4. * uFlow * 6.;
          vec2 n = mix(nrm(p * .16 - f * a * .16), nrm(p * .16 - f * b * .16 + .37), k) * .55 + mix(nrm(p * .52 - f * a * .52 + .2), nrm(p * .52 - f * b * .52 + .7), k) * .35 + nrm(p * 1.7 + uTime * .02) * .16;
          n *= uRough * 1. / (1. + d * .05);
          for (int i = 0; i < ${MAX_RINGS}; i++) { vec4 r = uRings[i]; float t = uTime - r.z; if (t < 0. || t > 7.) continue; vec2 q = p - r.xy; float l = length(q) + 1e-4, w = l - t * .62; n += (q / l) * sin(w * 17.) * exp(-w * w * 9.) * r.w * exp(-t * .75) * .5; }
          vec3 V = normalize(cameraPosition - vW), N = normalize(vec3(n.x, 1., n.y));
          float fr = uMin + (1. - uMin) * pow(1. - max(dot(V, N), 0.), 5.);
          vec2 uv = vP.xy / vP.w; vec2 off = n * vec2(.055, .11) * smoothstep(0., 3., d);
          vec3 R = texture2D(tDiffuse, clamp(uv + off, .002, .998)).rgb;
          vec3 col = mix(uDeep, R * .94, fr);
          float fg = max(1. - exp(-pow(d * uFogD, 2.)), smoothstep(-15., -25., vW.z)); col = mix(col, uFog, fg);
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }
    this.mesh = new Reflector(new THREE.PlaneGeometry(260, 200), { textureWidth: size, textureHeight: size, clipBias: 0.002, multisample: 0, shader })
    this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.set(0, y, -40); this.mesh.renderOrder = -5
    this.u = (this.mesh.material as THREE.ShaderMaterial).uniforms; this.u.tN.value = normals; this.mesh.visible = false
  }
  /** Which head the lake shows: 1 calm, 2 yokai. */
  shows(camera: THREE.PerspectiveCamera, layer: 1 | 2) { this.mesh.getReflectionCamera(camera).layers.mask = 1 | (1 << layer) }
  ring(x: number, z: number, strength: number, at: number) { (this.u.uRings.value as THREE.Vector4[])[this.next].set(x, z, at, strength); this.next = (this.next + 1) % MAX_RINGS }
}
