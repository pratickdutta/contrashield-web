import * as THREE from 'three'
import { shared } from './materials'
import { paint } from './post'

export const NOISE = /* glsl */ `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 11.7; a *= .5; } return s; }`
/** The same functions from one texture fetch each. Coarser, so only for soft things such as mist. */
const NOISE_T = /* glsl */ `uniform sampler2D tVN;
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return textureLod(tVN, (i + f + .5) / 256., 0.).g; }
  float fb(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 11.7; a *= .5; } return s; }`
/** Runs an expensive painting shader once and keeps the result. Sky and mountains barely move, so they never need it twice. */
function bake(r: THREE.WebGLRenderer, w: number, h: number, frag: string, uniforms: Record<string, THREE.IUniform> = {}) {
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.MirroredRepeatWrapping })
  const m = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 vUv; ${NOISE} ${frag}` })
  return paint(r, m, t)
}
const OUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`
const VERT = /* glsl */ `varying vec2 vUv; varying float vDist; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv; }`
const HEAD = /* glsl */ `varying vec2 vUv; varying float vDist; varying vec3 vW; uniform float uTime; ${NOISE_T}`

/** Sky dome: ink-washed cloud and one huge vermilion sun. The same mesh is seen in the water. */
export class Sky extends THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  constructor(r: THREE.WebGLRenderer) {
    const c = (v: string) => ({ value: new THREE.Color(v) }), W = '2.6', H = '1.3' // radians covered by the painting
    const paint = bake(r, 2048, 1024, /* glsl */ `uniform vec3 uLow, uHigh, uInk; void main(){ float az = (vUv.x - .5) * ${W}, el = (vUv.y - .3) * ${H}; vec2 p = vec2(az * 2.1, el * 5.2);
      vec2 w = p + vec2(fb(p * 1.3 + 3.), fb(p * 1.3 + 17.)) * .8; float c = fb(w), up = fb(w + vec2(.05, -.16)), wisp = fb(p * 2.6 + 9.);
      vec3 col = mix(uLow, uHigh, smoothstep(.02, .42, el + (c - .5) * .3));
      float mass = smoothstep(.43, .57, c + .17 * smoothstep(.0, .3, el) - .09), lit = clamp((c - up) * 5. + .5, 0., 1.); // banks of cloud: dark bellies, paler where they face the sun
      col = mix(col, mix(uInk, uLow * .5, lit * lit), mass * .92); col = mix(col, uLow, smoothstep(.55, .8, wisp) * smoothstep(.34, 0., el) * .45);
      gl_FragColor = vec4(col, fb(vec2(az * 9., el * 11.) + 4.)); }`, { uLow: c('#c9c6c1'), uHigh: c('#4a4746'), uInk: c('#141212') })
    super(new THREE.SphereGeometry(90, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { tVN: shared.tVN, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.015, 0.092, -1).normalize() }, uRadius: { value: 0.176 }, uSunColor: c('#e3120a'), uGlow: { value: 1 }, uLow: c('#c9c6c1'), uTint: { value: new THREE.Color(1, 1, 1) }, tPaint: { value: paint } },
      vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .999999; }`,
      fragmentShader: /* glsl */ `varying vec3 vD; uniform sampler2D tPaint; uniform float uTime, uRadius, uGlow; uniform vec3 uSun, uSunColor, uLow, uTint; ${NOISE_T}
        void main(){
          vec3 d = normalize(vD); float az = atan(d.x, -d.z), el = d.y; vec2 q = vec2(az / ${W} + .5, el / ${H} + .3); vec4 t = texture2D(tPaint, q + vec2(uTime * .0006, 0.)); vec3 col = t.rgb * uTint;
          float a = acos(clamp(dot(d, uSun), -1., 1.)), edge = uRadius + (n2(vec2(az * 60., el * 60.)) - .5) * .0016, disc = 1. - smoothstep(edge - .0016, edge + .0016, a);
          col += uSunColor * uGlow * (.2 * exp(-max(0., a - uRadius) * 14.) + .05 * exp(-max(0., a - uRadius) * 3.));
          float wash = texture2D(tPaint, q).a, veil = smoothstep(.46, .8, fb(vec2(az * 3.2 + uTime * .006, el * 15.) + 21.));
          vec3 sun = uSunColor * mix(1.18, .74, wash) * mix(1.12, .82, smoothstep(0., uRadius, a)); sun = mix(sun, mix(uSunColor * .32, uLow * .75, .3), veil * .42 * smoothstep(.25, -.1, el - uSun.y));
          gl_FragColor = vec4(mix(col, sun, disc), 1.);${OUT}
        }`,
    }))
    this.renderOrder = 50; this.frustumCulled = false // last of the solid things, so it is only painted where nothing covers it
  }
  update(t: number) { this.material.uniforms.uTime.value = t }
}

/**
 * One range of mountains on a card, painted once: a noise ridge, spurs shaded from one side, rows of conifers, and a foot lost in mist.
 * `dark` and `light` are the shadow and the lit side of the rock, so each range keeps its own step of brightness.
 * `sun`: the side the light comes from, -1 left to 1 right; left out, it comes from the middle of the card.
 */
export function ridge(r: THREE.WebGLRenderer, o: { w: number; h: number; seed: number; dark: string; light: string; rough: number; trees: number; fall?: number; sun?: number }, lake: number) {
  const ASP = o.w / o.h, F = o.fall === undefined ? null : (o.fall * ASP).toFixed(3), c = (v: string) => ({ value: new THREE.Color(v) })
  const painted = bake(r, 2048, Math.round(2048 / Math.min(ASP, 4)), /* glsl */ `uniform vec3 uDark, uLight;
      const float S = ${o.seed.toFixed(2)}, R = ${o.rough.toFixed(2)}, ASP = ${ASP.toFixed(3)}, TREE = ${o.trees.toFixed(3)};
      float spur(vec2 p){ float s = 0., k = .5, w = 1.; for (int i = 0; i < 6; i++) { float n = 1. - abs(n2(p) * 2. - 1.); n *= n; s += k * n * w; w = clamp(n * 1.6, .25, 1.); p = mat2(1.6, .9, -.9, 1.6) * p + 5.3; k *= .52; } return s; }
      float crest(float x){ float a = fb(vec2(x * 1.5 + S, S)), b = abs(n2(vec2(x * 3.7 + S * 3., 2.)) - .5) * 2.; float c = .3 + .52 * pow(a, 1.25) * (1.3 - .5 * b) + R * .07 * fb(vec2(x * 21., S));
        c += ${o.w > 60 ? '.035' : '.02'} * (spur(vec2(x * 6.3, S)) - .55);
        ${F ? `// one tall shoulder on the left; the water leaves a lip at its foot and the rock steps down to the right
        float g = x - ${F}, high = .665 + .035 * fb(vec2(x * 15., 4.)) - .55 * max(0., -g - .1), low = .548 - .42 * max(0., g - .05) + .03 * fb(vec2(x * 19., 8.)) * smoothstep(.05, .1, g);
        float wall = mix(high, .55, smoothstep(-.05, -.021, g + .008 * sin(x * 150.))); wall = mix(wall, low, smoothstep(.026, .06, g)); c = mix(wall, max(c, wall), smoothstep(.09, .24, abs(g)));` : ''} return c; }
      // one row of conifers standing on the line y = base: every tree has its own height, lean and ragged tiers
      float firs(float x, float y, float base, float f, float k){ float m = 0.; for (int j = -1; j <= 1; j++) { float i = floor(x * f) + float(j), r = h21(vec2(i, S + k)), q = h21(vec2(i, S + k + 9.)), clump = smoothstep(.16, .5, n2(vec2(i * .11, S + k)));
          float c = (i + .5 + (r - .5) * .9) / f, hgt = TREE * mix(.35, 1.25, q * q) * clump, v = (y - base + .004) / max(hgt, 1e-4); if (v < -.4 || v > 1. || hgt < TREE * .12) continue;
          float tier = fract(v * mix(6., 9., r) + .2 * h21(vec2(floor(x * f * 60.), i))), wide = hgt * .19 * (1. - max(v, 0.)) * mix(1.1, .55, tier) + .0006, dx = abs(x - c - (r - .5) * .06 * hgt * v);
          m = max(m, smoothstep(wide + .0012, wide - .0004, dx)); } return m; }
      void main(){
        float x = vUv.x * ASP, y = vUv.y, c = crest(x);
        ${F ? 'if (vUv.x < .02 && vUv.y < .02) { gl_FragColor = vec4(crest(' + F + ')); return; }' : ''}
        float d = c - y, a = smoothstep(-.0011, .0011, d);
        // Spurs run down from the crest and fan out. Their flanks are lit from the side where the sun stands, so every ridge has a bright and a dark side.
        float fan = (fb(vec2(x * 2.3, 7.)) - .5) * 5.; vec2 q = vec2(x * ${o.w > 60 ? '7.5' : '6.5'} + d * fan + (fb(vec2(x * 4., d * 5.)) - .5) * 1.1, d * 3.1) + S; float e = .045, h0 = spur(q), gx = (spur(q + vec2(e, 0.)) - h0) / e, gy = (spur(q + vec2(0., e)) - h0) / e;
        float from = ${(o.sun ?? 0).toFixed(2)}, side = from == 0. ? clamp((ASP * .5 - x) * 2.2, -1., 1.) : from;
        float lit = clamp(dot(normalize(vec3(-gx * 1.15, gy * .45, 1.)), normalize(vec3(side * .95, .42, .3))) * 1.35 + .1 * (1. - abs(side)), 0., 1.), strata = fb(vec2(x * 5. + y * 3., y * 46.) + S);
        lit *= .8 + .35 * strata; vec3 col = mix(uDark, uLight, smoothstep(.08, .98, lit * .86 + .16 * fb(vec2(x * 30., y * 30.)))) * mix(.72, 1., smoothstep(0., .02, d));
        ${F ? `{ float g = abs(x - ${F}); col = mix(col, uDark * .6, .8 * smoothstep(.1, .015, g) * smoothstep(.0, .03, d)); }` : ''}
        ${o.trees ? `for (int i = 0; i < 9; i++) { float k = float(i), base = c - k * k * .006 - .026 * k * fb(vec2(x * 3. + k * 5., S)) - (i == 0 ? .003 : .012); ${F ? `if (abs(x - ${F}) < .034) continue;` : ''}
          float t = firs(x, y, base, 46. + 5. * k, k * 3.7); vec3 ink = mix(uDark * .42, uDark * 1.25, k / 9.); col = mix(col, ink, t); a = max(a, t); }` : ''}
        gl_FragColor = vec4(col, a); }`, { uDark: c(o.dark), uLight: c(o.light) })
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, vertexShader: VERT, uniforms: { tVN: shared.tVN, uTime: { value: 0 }, tPaint: { value: painted }, uMist: c('#c4c0ba'), uDim: { value: 1 } },
    fragmentShader: /* glsl */ `${HEAD} uniform sampler2D tPaint; uniform vec3 uMist; uniform float uDim; const float S = ${o.seed.toFixed(2)}, ASP = ${ASP.toFixed(3)};
      void main(){ vec4 t = texture2D(tPaint, vUv); if (t.a < .004) discard; float spray = 0., x = vUv.x * ASP, y = vUv.y; vec3 col = t.rgb * vec3(uDim, uDim * .9, uDim * .92);
        float foot = smoothstep(.42, .06, y + (fb(vec2(x * 2.6 - uTime * .012, y * 6. + uTime * .006) + S) - .5) * .4);
        ${F ? `{ // waterfall: leaves the notch in the crest in one sheet, breaks on two ledges into strands, ends in spray. Two phases of the same foam move on a small flow field.
          float top = textureLod(tPaint, vec2(.01), 0.).r, fall = clamp((top - y) / (top - .1), 0., 1.), gx = x - ${F} - (n2(vec2(y * 11., 3.)) - .5) * .012 * fall;
          float rag = (n2(vec2(gx * 260., 5.)) - .5) * .16, ledge = smoothstep(.26, .4, fall + rag) * .5 + smoothstep(.56, .7, fall + rag) * .5, wd = mix(.0165, .05, ledge * .65 + fall * .35); vec2 at = vec2(gx, y);
          vec2 flow = vec2(gx * (1.2 + 2. * ledge), -1.); float sp = .5 + .5 * fall, ph = fract(uTime * .6), ph2 = fract(ph + .5), k = abs(ph - .5) * 2.; vec2 u0 = at - flow * ph * .17 * sp, u1 = at - flow * ph2 * .17 * sp + .31;
          float thr = mix(fb(u0 * vec2(150., 8.)), fb(u1 * vec2(150., 8.)), k), fine = mix(fb(u0 * vec2(320., 26.)), fb(u1 * vec2(320., 26.)), k);
          float strand = smoothstep(.4, .58, fb(vec2(gx * 105. / (1. + ledge), floor(ledge * 2. + .1) * 7. + y * 2.2))), sheet = smoothstep(1.05, .55, abs(gx) / wd + (fine - .5) * 1.5) * mix(.55 + .45 * strand, .04 + 1.2 * strand, min(1., ledge + .2));
          float water = clamp(sheet * (.5 + 1.1 * (thr - .3) + .5 * fine), 0., 1.) * smoothstep(top + .001, top - .004, y + 9. * gx * gx);
          float puff = 0.; for (int i = 0; i < 3; i++) { vec2 b = vec2(gx, y - (i == 0 ? mix(top, .1, .33) : i == 1 ? mix(top, .1, .6) : .185)) * vec2(i == 2 ? 15. : 20., i == 2 ? 24. : 26.); puff += exp(-dot(b, b)) * (i == 2 ? .95 : .4) * clamp(-.35 + 2.1 * fb(vec2(gx * 34., y * 30. - uTime * .35) + float(i) * 9.), 0., 1.); }
          vec3 foam = vec3(.78, .79, .8) * mix(1., uDim, .8); col = mix(col, foam, clamp(water, 0., 1.)); foot *= 1. - .55 * water; spray = clamp(puff, 0., .75); }` : ''}
        col = mix(col, uMist, foot); col = mix(col, uMist, smoothstep(1.7, .2, vW.y - ${lake.toFixed(3)})); // at the waterline every range has the colour of the far lake, so there is no seam
        ${F ? 'col = mix(col, vec3(.93, .93, .93) * mix(1., uDim, .8), spray * smoothstep(.02, .6, vW.y - ' + lake.toFixed(3) + '));' : ''}
        gl_FragColor = vec4(col, t.a * smoothstep(0., .12, y) * smoothstep(0., .06, vUv.x) * smoothstep(1., .94, vUv.x));${OUT}
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), m); mesh.frustumCulled = false
  return mesh
}

/** Drifting mist: soft sheets that fade out near the camera, so none of them ever cuts the view. */
export class Mist extends THREE.Group {
  private mats: THREE.ShaderMaterial[] = []
  constructor(color: string, sheets: { x?: number; y: number; z: number; w: number; h: number; d: number; s?: number }[]) {
    super()
    for (const [i, s] of sheets.entries()) {
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, vertexShader: VERT,
        uniforms: { tVN: shared.tVN, uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uDensity: { value: s.d }, uSeed: { value: i * 7.31 }, uAll: { value: 1 }, uFloor: { value: -99 } },
        fragmentShader: /* glsl */ `${HEAD} uniform float uDensity, uSeed, uAll, uFloor; uniform vec3 uColor;
          void main(){ vec2 p = vec2(vUv.x * ${(s.s ?? 5).toFixed(1)} - uTime * .03, vUv.y * 1.7 - uTime * .008) + uSeed; float f = fb(p + fb(p * 1.7 + uTime * .02) * 1.2);
            float a = smoothstep(.32, .85, f) * smoothstep(0., .3, vUv.y) * pow(1. - vUv.y, 1.2) * 1.6 * smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x);
            a *= smoothstep(0., 1.1, vW.y - uFloor); // thins out where it meets the water, so the sheet leaves no line on it
            gl_FragColor = vec4(uColor, clamp(a * uDensity * uAll, 0., 1.) * smoothstep(.3, 1.8, vDist));${OUT} }`,
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), m)
      mesh.position.set(s.x ?? 0, s.y + s.h / 2, s.z); mesh.renderOrder = 4 + i; mesh.frustumCulled = false
      this.mats.push(m); this.add(mesh)
    }
  }
  tint(c: THREE.Color) { for (const m of this.mats) m.uniforms.uColor.value.copy(c).multiplyScalar(1.22) }
  /** floor: height of the water the mist lies on, when there is any in the picture. */
  update(t: number, all = 1, floor = -99) { for (const m of this.mats) { m.uniforms.uTime.value = t; m.uniforms.uAll.value = all; m.uniforms.uFloor.value = floor } }
}

/** The faint disturbance round him: dark smoke lifting off the cloth, edged by the sun behind. Not a glow. */
export class Haze extends THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  constructor() {
    super(new THREE.PlaneGeometry(4.4, 3.4), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, vertexShader: VERT, uniforms: { tVN: shared.tVN, uTime: { value: 0 }, uAmount: { value: 1 } },
      fragmentShader: /* glsl */ `${HEAD} uniform float uAmount;
        void main(){ vec2 q = (vUv - vec2(.45, .42)) * vec2(4.4, 3.4); float r = length(q * vec2(1.05, .72)), n = fb(q * 1.3 + vec2(-uTime * .16, -uTime * .1));
          float w = fb(q * vec2(1.7, 2.3) + vec2(-uTime * .3, -uTime * .12) + n * 1.8);
          float a = smoothstep(1.25, .2, r + (n - .5) * .7) * smoothstep(.44, .78, w) * (.88 + .12 * sin(uTime * .6));
          gl_FragColor = vec4(mix(vec3(.012, .01, .012), vec3(.3, .02, .012), smoothstep(.55, .9, w) * .55), a * .6 * uAmount);${OUT} }`,
    }))
    this.position.set(0.12, 1.02, -0.5); this.renderOrder = 1
  }
  update(t: number, amount = 1) { this.material.uniforms.uTime.value = t; this.material.uniforms.uAmount.value = amount }
}

/** Petals in one draw call. Motion is a pure function of time, so it can run backwards and never drifts. */
export class Petals extends THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial> {
  readonly u: { uTime: THREE.IUniform<number>; uAmount: THREE.IUniform<number>; uOrbit: THREE.IUniform<number> }
  constructor(count: number, orbiters: number) {
    const R = 6, S = 4, pos: number[] = [], idx: number[] = [], tone: number[] = [] // one cupped petal, notched at the tip
    for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) {
      const v = j / R, u = (i / S) * 2 - 1, w = Math.sin((0.08 + 0.86 * v) * Math.PI) ** 0.75 * 0.42, notch = v > 0.9 ? (1 - Math.abs(u)) * 0.05 : 0
      pos.push(u * w * (1 - 0.12 * u * u), v - 0.5 - notch, 0.62 * u * u * w + 0.3 * (v - 0.3) ** 2 + 0.03 * u * Math.sin(v * 5)); tone.push(v)
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, c = a + S + 1; idx.push(a, a + 1, c, a + 1, c + 1, c) }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 1)); g.setIndex(idx); g.computeVertexNormals()
    const a = new Float32Array(count * 4), b = new Float32Array(count * 4); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < count; i++) { a.set([r(), r(), r(), r()], i * 4); b.set([i < orbiters ? 1 : 0, r(), r(), r()], i * 4) }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = count
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, fog: false }), u = { uTime: { value: 0 }, uAmount: { value: 1 }, uOrbit: { value: 1 } }
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aA, aB; attribute float aTone; varying float vTone, vVar; uniform float uTime, uAmount, uOrbit;
        mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t), k = 1. - c; return mat3(c + a.x*a.x*k, a.x*a.y*k + a.z*s, a.x*a.z*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.y*a.z*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }
        mat3 petalR; vec3 petalP;
        void place(){
          float sp = mix(.75, 1.25, aA.w), T = uTime * sp; vec3 ax = normalize(aB.yzw - .5 + .01);
          petalR = rot(ax, T * mix(.7, 2.1, aB.y) + aA.x * 40.);
          if (aB.x > .5) { // slow wide circles round him, rising as they turn
            float ang = aA.x * 6.2832 + T * .36, ra = mix(.7, 1.7, aA.y) + .12 * sin(T * .9 + aA.z * 9.), h = fract(aA.z + T * .021);
            petalP = vec3(cos(ang) * ra, .15 + 2.1 * h + .09 * sin(T * 1.7 + aA.x * 20.), sin(ang) * ra * .82);
            petalR *= smoothstep(0., .08, h) * smoothstep(1., .9, h) * uOrbit;
          } else { // carried across by the wind
            vec3 q = fract(aA.xyz + vec3(T * .055, -T * .034, T * .006));
            petalP = (q - vec3(.5, .3, .6)) * vec3(13., 6.4, 9.); petalP.x += .35 * sin(T * .8 + aA.z * 30.); petalP.y += .3 * sin(T * .9 + aA.x * 25.); petalP.z += .25 * cos(T * .63 + aA.x * 30.);
            petalR *= smoothstep(0., .06, q.y) * smoothstep(0., .05, min(q.x, 1. - q.x)) * step(aB.z, uAmount);
          }
        }`)
        .replace('#include <beginnormal_vertex>', `place(); vec3 objectNormal = petalR * normal; vTone = aTone; vVar = aB.w;`)
        .replace('#include <begin_vertex>', `vec3 transformed = petalR * position * (.013 + .021 * aB.y + .06 * pow(aB.w, 9.)) * clamp((distance((modelMatrix * vec4(petalP, 1.)).xyz, cameraPosition) - .6) / 2.8, 0., 1.) + petalP;`)
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vTone, vVar;`)
        .replace('#include <color_fragment>', `diffuseColor.rgb = mix(vec3(.34, .006, .004), vec3(.72, .03, .012), smoothstep(0., .7, vTone) * .6 + vVar * .4);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb) * directLight.color * .7 * pow(saturate(dot(-geometryViewDir, directLight.direction) * .5 + .5), 2.);`)
    }
    super(g, m); this.u = u; this.frustumCulled = false
  }
}

/** Embers: a few sparks that climb on the warm air. Additive, so bloom catches them. */
export class Embers extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  constructor(count: number) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(count * 4); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < a.length; i++) a[i] = r()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 4))
    super(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPx: { value: 900 }, uAmount: { value: 1 } },
      vertexShader: /* glsl */ `attribute vec4 aA; uniform float uTime, uPx; varying float vA; void main(){ float h = fract(aA.x + uTime * mix(.03, .075, aA.y)), a = aA.z * 6.2832 + uTime * .15; vec3 p = vec3(cos(a) * mix(.7, 3.4, aA.w) + h * 1.6 + .25 * sin(uTime * 1.3 + aA.x * 30.), -.4 + h * 4.2, sin(a) * mix(.6, 2.2, aA.w) - .3 + .2 * cos(uTime * 1.1 + aA.y * 20.));
        vA = smoothstep(0., .1, h) * smoothstep(1., .5, h) * (.55 + .45 * sin(uTime * 7. + aA.x * 60.)); vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, uPx * mix(.004, .0095, aA.y) / -mv.z); }`,
      fragmentShader: /* glsl */ `varying float vA; uniform float uAmount; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(2.6, .62, .13) * smoothstep(1., .1, d), vA * uAmount * smoothstep(1., .4, d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
    this.frustumCulled = false; this.renderOrder = 9
  }
}
