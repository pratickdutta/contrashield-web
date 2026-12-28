import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// ---- soft shadows: percentage-closer soft shadows in place of three's hard BasicShadowMap lookup
const IGN = /* glsl */ `float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); } vec2 vogel(int i, int n, float a){ float r = sqrt((float(i) + .5) / float(n)), t = float(i) * 2.39996323 + a; return vec2(cos(t), sin(t)) * r; }`
{
  const c = THREE.ShaderChunk.shadowmap_pars_fragment, a = c.lastIndexOf('float getShadow( sampler2D shadowMap'), b = c.lastIndexOf('#endif', c.indexOf('float getSunShadow('))
  if (a < 0 || b < a) console.warn('PCSS: shadow chunk changed in this three.js version, using hard shadows')
  else if (!c.includes('pcssSearch')) THREE.ShaderChunk.shadowmap_pars_fragment = c.slice(0, a) + `${IGN}
    float getShadow(sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float pcssSearch, vec4 shadowCoord) {
      vec3 c = shadowCoord.xyz / shadowCoord.w; c.z += shadowBias;
      if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
      float phi = ign(gl_FragCoord.xy) * 6.2831853, sum = 0., n = 0.; vec2 px = 1. / shadowMapSize;
      for (int i = 0; i < 6; i++) { float d = textureLod(shadowMap, c.xy + vogel(i, 6, phi) * pcssSearch * px, 0.).r; if (d < c.z - .0004) { sum += d; n += 1.; } }
      if (n < .5) return 1.;
      float pen = clamp((c.z - sum / n) * .34, px.x * 1.2, pcssSearch * px.x * 1.3), lit = 0.; // wider the further the blocker is from the surface
      for (int i = 0; i < 9; i++) lit += step(c.z - .0004, textureLod(shadowMap, c.xy + vogel(i, 9, phi + 1.7) * pen, 0.).r);
      return mix(1., lit / 9., shadowIntensity);
    }
  ` + c.slice(b)
}

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv; ${IGN} ${frag}`, uniforms, depthTest: false, depthWrite: false })
const target = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false, ...o }) // 4 bytes a pixel: half the traffic of half-float

export interface Effects { ao: boolean; bloom: boolean; rays: boolean }
const MIPS = 5

const waiting = new WeakMap<THREE.WebGLRenderer, { m: THREE.ShaderMaterial; t: THREE.WebGLRenderTarget }[]>()
/** Queues a picture that a shader paints once. `warm` paints it. */
export function paint(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) { waiting.set(r, [...(waiting.get(r) ?? []), { m, t }]); return t.texture }
/**
 * Builds all shaders before the first frame, side by side where the browser can, then paints the queued pictures.
 * They must be built for an off-screen target, as drawing uses one: shaders for the canvas differ.
 */
export async function warm(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, post: Post, onProgress?: (p: number) => void) {
  const jobs = waiting.get(r) ?? [], off = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), geo = new THREE.PlaneGeometry(2, 2).deleteAttribute('normal'), cards = (m: THREE.Material[]) => new THREE.Scene().add(...m.map((x) => new THREE.Mesh(geo, x))); waiting.delete(r)
  const [last, ...passes] = post.materials; r.setRenderTarget(off); const all = [r.compileAsync(scene, camera), r.compileAsync(cards([...jobs.map((j) => j.m), ...passes]), camera)]; r.setRenderTarget(null); all.push(r.compileAsync(cards([last!]), camera))
  const count = setInterval(() => { const p = r.info.programs ?? []; onProgress?.(p.filter((x) => (x as unknown as { isReady(): boolean }).isReady()).length / Math.max(1, p.length)) }, 150)
  try { await Promise.all(all) } finally { clearInterval(count); off.dispose(); geo.dispose() }
  for (const { m, t } of jobs) { const q = new FullScreenQuad(m); r.setRenderTarget(t); q.render(r); q.dispose(); m.dispose() } r.setRenderTarget(null)
}
/** Linear HDR frame, then occlusion, bloom and sun shafts, then one tone-mapped output. */
export class Post {
  effects: Effects = { ao: true, bloom: true, rays: true }
  readonly sun = new THREE.Vector3(); shafts = 1; glow = 1
  /** Distance to him. Light shafts belong to the air behind him, so they stay off anything nearer. */
  focus = 6
  private quad = new FullScreenQuad()
  private main: THREE.WebGLRenderTarget; private ao = target({ type: THREE.UnsignedByteType, format: THREE.RGBAFormat }); private mips = Array.from({ length: MIPS }, () => target()); private rays = target()
  private mAO = pass(/* glsl */ `uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uScale;
    vec3 vp(vec2 u){ vec4 c = uInv * vec4(vec3(u, textureLod(tDepth, u, 0.).r) * 2. - 1., 1.); return c.xyz / c.w; }
    void main(){ vec3 p = vp(vUv); if (-p.z > 24.) { gl_FragColor = vec4(1.); return; }
      vec3 n = normalize(cross(dFdx(p), dFdy(p))); float occ = 0., phi = ign(gl_FragCoord.xy) * 6.2832; vec2 r = uScale * .34 / -p.z;
      for (int i = 0; i < 12; i++) { vec3 v = vp(vUv + vogel(i, 12, phi) * r) - p; float d = length(v) + 1e-4; occ += max(0., dot(n, v) / d - .09) * smoothstep(.62, .04, d); }
      gl_FragColor = vec4(vec3(pow(clamp(1. - occ * 2.1 / 12., 0., 1.), 1.35)), 1.); }`, { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uScale: { value: new THREE.Vector2() } })
  private mBright = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uPx; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture2D(tMap, vUv + (vec2(i & 1, i >> 1) - .5) * uPx).rgb, vec3(6.)); c *= .25; float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.55, 1.25, m), 1.); }`, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } })
  private mDown = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uPx; void main(){ vec3 c = texture2D(tMap, vUv).rgb * 2.; for (int i = 0; i < 4; i++) c += texture2D(tMap, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx).rgb * 1.5; gl_FragColor = vec4(c / 8., 1.); }`, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } })
  private mUp = pass(/* glsl */ `uniform sampler2D tMap; uniform vec2 uPx; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += texture2D(tMap, vUv + vec2(cos(a), sin(a)) * uPx * 1.4).rgb; } gl_FragColor = vec4(c / 8. * .82, 1.); }`, { tMap: { value: null }, uPx: { value: new THREE.Vector2() } })
  private mRays = pass(/* glsl */ `uniform sampler2D tMap, tDepth; uniform vec3 uSun; uniform float uAspect;
    float h(float x){ return fract(sin(x * 91.7) * 4371.3); } float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h(i), h(i + 1.), f); }
    void main(){ vec2 d = uSun.xy - vUv; float s = 0., w = 1., all = 0., j = ign(gl_FragCoord.xy);
      for (int i = 0; i < 26; i++) { vec2 u = vUv + d * ((float(i) + j) / 26.) * .94; vec3 c = textureLod(tMap, u, 0.).rgb; float sky = step(.99999, textureLod(tDepth, u, 0.).r); s += smoothstep(.3, .7, c.r - max(c.g, c.b)) * sky * w; all += w; w *= .955; }
      float a = atan(d.y, d.x * uAspect), streak = .45 + .8 * n1(a * 9.) * n1(a * 23. + 4.) + .35 * n1(a * 57.);
      gl_FragColor = vec4(vec3(s / all * streak * smoothstep(1.15, .1, length(d * vec2(uAspect, 1.)))) * uSun.z, 1.); }`, { tMap: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector3() }, uAspect: { value: 1 } })
  private mOut = pass(/* glsl */ `uniform sampler2D tMap, tAO, tBloom, tRays, tDepth; uniform vec2 uAOpx; uniform vec4 uOn; uniform vec3 uAir; uniform float uAspect;
    void main(){ vec3 c = texture2D(tMap, vUv).rgb;
      if (uOn.x > 0.) { float a = 0.; for (int i = 0; i < 4; i++) a += texture2D(tAO, vUv + (vec2(i & 1, i >> 1) - .5) * uAOpx * 2.).r; c *= mix(1., a * .25, uOn.x); }
      if (uOn.y > 0.) c += texture2D(tBloom, vUv).rgb * uOn.y;
      if (uOn.z > 0.) { float far = uAir.x * uAir.y / (uAir.y - texture2D(tDepth, vUv).r * (uAir.y - uAir.x)), air = mix(.02, 1., smoothstep(uAir.z + 2.5, uAir.z + 12., far)); air *= 1. - .85 * smoothstep(.35, .7, c.r - max(c.g, c.b)); c += texture2D(tRays, vUv).r * vec3(.95, .11, .045) * uOn.z * air; }
      vec2 q = (vUv - vec2(.5, .53)) * vec2(mix(1., uAspect, .5), 1.); c *= mix(1., .3, smoothstep(.36, .98, length(q)));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (ign(gl_FragCoord.xy) - .5) / 160.; }`, { tMap: { value: null }, tAO: { value: null }, tBloom: { value: null }, tRays: { value: null }, tDepth: { value: null }, uAOpx: { value: new THREE.Vector2() }, uOn: { value: new THREE.Vector4(1, 1, 1, 0) }, uAir: { value: new THREE.Vector3() }, uAspect: { value: 1 }, })

  /** The pass that draws to the screen comes first. */
  get materials() { return [this.mOut, this.mAO, this.mBright, this.mDown, this.mUp, this.mRays] }
  constructor() { this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }) }
  /** 4, 2 or 0 samples per pixel. */
  set samples(n: number) { if (this.main.samples !== n) { this.main.dispose(); this.main.samples = n } }
  resize(w: number, h: number) {
    this.main.setSize(w, h); this.ao.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.rays.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
  }
  private draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r) }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const { ao, bloom, rays } = this.effects, u = this.mOut.uniforms, map = this.main.texture, depth = this.main.depthTexture
    r.setRenderTarget(this.main); r.render(scene, cam)
    const auto = r.autoClear
    if (ao) { const m = this.mAO.uniforms; m.tDepth.value = depth; m.uInv.value.copy(cam.projectionMatrixInverse); m.uScale.value.set(cam.projectionMatrix.elements[0] / 2, cam.projectionMatrix.elements[5] / 2); this.draw(r, this.mAO, this.ao); u.tAO.value = this.ao.texture; u.uAOpx.value.set(1 / this.ao.width, 1 / this.ao.height) }
    if (bloom) {
      const M = this.mips; this.mBright.uniforms.tMap.value = map; this.mBright.uniforms.uPx.value.set(1 / this.main.width, 1 / this.main.height); this.draw(r, this.mBright, M[0])
      for (let i = 1; i < MIPS; i++) { this.mDown.uniforms.tMap.value = M[i - 1].texture; this.mDown.uniforms.uPx.value.set(1 / M[i - 1].width, 1 / M[i - 1].height); this.draw(r, this.mDown, M[i]) }
      this.mUp.blending = THREE.AdditiveBlending; r.autoClear = false
      for (let i = MIPS - 1; i > 0; i--) { this.mUp.uniforms.tMap.value = M[i].texture; this.mUp.uniforms.uPx.value.set(1 / M[i].width, 1 / M[i].height); this.draw(r, this.mUp, M[i - 1]) }
      r.autoClear = auto; u.tBloom.value = M[0].texture
    }
    if (rays) {
      const s = this.sun.clone().multiplyScalar(50).add(cam.position).project(cam), front = this.sun.dot(cam.getWorldDirection(new THREE.Vector3())) > 0.2
      const m = this.mRays.uniforms; m.tMap.value = map; m.tDepth.value = depth; m.uSun.value.set(s.x / 2 + 0.5, s.y / 2 + 0.5, front ? 1 : 0); m.uAspect.value = cam.aspect; this.draw(r, this.mRays, this.rays); u.tRays.value = this.rays.texture
    }
    u.tMap.value = map; u.tDepth.value = depth; u.uOn.value.set(ao ? 0.85 : 0, bloom ? 0.26 * this.glow : 0, rays ? 0.4 * this.shafts : 0, 0); u.uAspect.value = cam.aspect; u.uAir.value.set(cam.near, cam.far, this.focus)
    this.draw(r, this.mOut, null)
  }
  dispose() { for (const t of [this.main, this.ao, this.rays, ...this.mips]) t.dispose(); this.main.depthTexture?.dispose(); for (const m of [this.mAO, this.mBright, this.mDown, this.mUp, this.mRays, this.mOut]) m.dispose(); this.quad.dispose() }
}
