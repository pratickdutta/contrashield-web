import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { enrich } from './materials'
import { NOISE } from './atmosphere'
import { rng } from './scenery'

const { lerp } = THREE.MathUtils
type Tex = Record<'planks_c' | 'planks_n' | 'stone_c' | 'stone_n' | 'paper_c' | 'silk_c' | 'silk_n', THREE.Texture>

/** Adds a second shader patch after the first one without losing it. */
function also<T extends THREE.Material>(m: T, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void): T {
  const before = m.onBeforeCompile.bind(m), k = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (s, r) => { before(s, r); f(s) }; m.customProgramCacheKey = () => k() + key
  return m
}
const cyl = (r0: number, r1: number, h: number, seg = 14) => new THREE.CylinderGeometry(r0, r1, h, seg)

/** Where the third board splits, as x over height: jagged, never straight. */
const splitAt = (y: number) => 0.262 + 0.03 * Math.sin(y * 4.3 + 0.6) + 0.011 * Math.sin(y * 17 + 1) + 0.0045 * Math.sin(y * 53) + 0.002 * Math.sin(y * 131)
const SPLIT = 'float splitAt(float y){ return .262 + .03 * sin(y * 4.3 + .6) + .011 * sin(y * 17. + 1.) + .0045 * sin(y * 53.) + .002 * sin(y * 131.); }'
/** How far the split has opened at a height: it runs down from the top, and closes again from below as it is mended. */
const OPEN = `float openAt(float y){ float top = 1.3 - 1.32 * uCrack; return .027 * smoothstep(top, top + .75, y) * (.45 + .55 * y) * step(.001, uCrack) * smoothstep(-.02, .1, y - 1.36 * uMend + .1); }`
/** Standing plank shield (tate): three wide boards nailed to two battens behind. The split really opens, so the light comes through it; the gold follows as it closes. */
export class Shield extends THREE.Group {
  readonly u = { uCrack: { value: 0 }, uMend: { value: 0 }, uShot: { value: 0 }, uSettle: { value: 0 }, uTime: { value: 0 } }
  readonly arrows: THREE.InstancedMesh
  constructor(t: Tex, count: number) {
    super()
    const r = rng(41), W = 0.84, H = 1.2, boards: THREE.BufferGeometry[] = []
    /** One board between two edges given as x over height; `off` marks the piece that breaks away. */
    const board = (x0: (y: number) => number, x1: (y: number) => number, i: number, off: number) => {
      const h = H + [0.012, -0.014, 0.004][i], g = new THREE.BoxGeometry(1, h, 0.034, 8, 90, 2), p = g.attributes.position, uv = g.attributes.uv, a = new Float32Array(p.count).fill(off), dz = [0.002, -0.003, 0.001][i]
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k) + 0.5, y0 = p.getY(k) + h / 2, end = Math.abs(p.getY(k)) > h / 2 - 1e-4, x = lerp(x0(y0), x1(y0), u) , worn = end ? 0.006 * Math.sin(x * 37 + i * 2) + 0.004 * Math.sin(x * 91) : 0
        p.setXYZ(k, x, y0 + worn, p.getZ(k) + dz + 0.0025 * Math.sin(x * 21 + i)); uv.setXY(k, [0.067, 0.288, 0.511][i] + (x + W / 2 - i * 0.28) * 0.355, 0.325 + y0 * 0.29) // each board shows one single plank of the picture
      }
      g.setAttribute('aOff', new THREE.BufferAttribute(a, 1)); g.computeVertexNormals(); boards.push(g)
    }
    const at = (x: number) => () => x; board(at(-W / 2), at(-0.142), 0, 0); board(at(-0.139), at(0.137), 1, 0); board(at(0.14), splitAt, 2, 0); board(splitAt, at(W / 2), 2, 1)
    const moved = `if (aOff > .5) { float o = openAt(position.y); transformed.x += o; transformed.z -= o * .9; transformed.y -= .012 * uCrack * (1. - uMend); }`
    const wood = also(enrich(new THREE.MeshStandardMaterial({ map: t.planks_c, normalMap: t.planks_n, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.82, color: '#b8a28e' }), { worn: 0.3 }), 'shield', (s) => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; attribute float aOff; uniform float uCrack, uMend; ${OPEN}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvO = position; ${moved}`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; uniform float uCrack, uMend; float mended = 0.;\n${NOISE}\n${SPLIT}
        float twig(vec2 p, float y0, vec2 d, float len){ vec2 a = vec2(splitAt(y0), y0), q = p - a; float k = clamp(dot(q, d) / len, 0., 1.); return length(q - d * k * len + vec2(0., .007 * sin(k * 9.) * k)) + .0016 * k; }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          { vec2 q = vec2(vO.x, vO.y - .74); float l = length(q), ring = smoothstep(.034, .03, abs(l - .215)), bars = smoothstep(.03, .026, abs(abs(q.x) - .06)) * step(l, .215);
            float wear = smoothstep(.3, .62, fb(vO.xy * 9.) * .7 + n2(vO.xy * vec2(160., 18.)) * .4); float paint = max(ring, bars) * wear * step(0., vO.z);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .018, .008), paint * .92); roughnessFactor = mix(roughnessFactor, .5, paint);
            float raw = smoothstep(.007, .001, abs(vO.x - splitAt(vO.y)) + .006 * n2(vO.xy * vec2(90., 9.))) * smoothstep(1.3 - 1.32 * uCrack, 1.4 - 1.32 * uCrack, vO.y) * step(.001, uCrack); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .2, .12), raw * .7); // fresh, paler wood along the break
            // gold lies in the seam: thin, uneven, with a few hairline side cracks
            float wide = .0013 + .0032 * pow(n2(vec2(vO.y * 13., 2.)), 1.6) + .0012 * n2(vec2(vO.y * 70., 5.)), seam = smoothstep(wide + .0009, wide, abs(vO.x - splitAt(vO.y)));
            float side = min(min(twig(vO.xy, .97, normalize(vec2(-1., -.75)), .085), twig(vO.xy, .66, normalize(vec2(1., -.55)), .075)), min(twig(vO.xy, .52, normalize(vec2(-1., -.5)), .11), twig(vO.xy, .27, normalize(vec2(1., -.9)), .06))); seam = max(seam, smoothstep(.0034, .0022, side));
            mended = seam * smoothstep(0., .05, 1.36 * uMend - .06 - vO.y) * step(0., vO.z) * step(.001, uCrack);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .33, .12), mended); roughnessFactor = mix(roughnessFactor, .46, mended); }`)
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .85, mended);')
    })
    const face = new THREE.Mesh(mergeGeometries(boards)!, wood); face.customDepthMaterial = also(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'shield', (s) => { Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aOff; uniform float uCrack, uMend; ${OPEN}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${moved}`) })
    const old = new THREE.MeshStandardMaterial({ map: t.planks_c, normalMap: t.planks_n, color: '#5a4c40', roughness: 0.9 }), iron = new THREE.MeshStandardMaterial({ color: '#1a1817', metalness: 1, roughness: 0.55 }), nails: THREE.BufferGeometry[] = []
    const battens = [0.2, 1.02].map((y) => new THREE.BoxGeometry(W - 0.03, 0.075, 0.034, 12, 1, 1).translate(0, y, -0.036)); for (const y of [0.2, 1.02]) for (const x of [-0.36, -0.2, -0.08, 0.08, 0.185, 0.365]) nails.push(new THREE.SphereGeometry(0.0105, 10, 6).scale(1, 1, 0.55).translate(x, y + (r() - 0.5) * 0.02, 0.0185))
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 0.045).translate(0, -0.51, 0), old); leg.position.set(0, 0.96, -0.05); leg.rotation.x = 0.42
    this.add(face, new THREE.Mesh(mergeGeometries(battens)!, old), new THREE.Mesh(mergeGeometries(nails)!, iron), leg)
    // arrows: bamboo shaft, three feathers, thread; tip at the origin, tail on +z
    const shaft = cyl(0.0042, 0.0038, 0.8, 7).rotateX(Math.PI / 2).translate(0, 0, 0.4), feathers = [0, 1, 2].map((k) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.003, 0.66, 0, 0.015, 0.69, 0, 0.016, 0.77, 0, 0.003, 0.785], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]); g.computeVertexNormals(); return g.rotateZ((k / 3) * Math.PI * 2) })
    const paintIt = (g: THREE.BufferGeometry, c: string) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g }
    const one = mergeGeometries([paintIt(shaft, '#2a1c12'), ...feathers.map((g) => paintIt(g, '#6f6862'))])!, order = new Float32Array(count), m4 = new THREE.Matrix4(), q = new THREE.Quaternion()
    const mat = also(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), 'arrow', (s) => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOrder; uniform float uShot, uSettle, uTime;').replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        { float k = clamp((uShot - aOrder) * ${(count / 3).toFixed(1)}, 0., 1.); k = mix(k, step(aOrder, uShot), uSettle); float after = max(0., (uShot - aOrder) * ${count.toFixed(1)} - 3.);
          transformed *= step(.001, k); transformed.xy += vec2(sin(after * 9.), cos(after * 7.)) * .03 * exp(-after * .8) * step(1., k) * position.z; transformed.z += (1. - k) * 7.; }`)
    })
    this.arrows = new THREE.InstancedMesh(one, mat, count)
    // they land in volleys: each group comes from one side and strikes close together. The last one hits where the board splits.
    const fat = count < 96 ? 2.2 : 1 // fewer arrows mean a small screen, where a real shaft is thinner than a pixel
    const groups = [[-0.27, 0.86], [0.06, 0.5], [-0.12, 1.06], [-0.3, 0.38], [0.34, 0.72], [0.02, 0.8], [-0.05, 0.22], [0.35, 0.36]].map(([x, y]) => ({ x, y, pitch: lerp(0.04, 0.3, r()), yaw: (r() - 0.5) * 0.5 }))
    for (let i = 0; i < count; i++) {
      const v = groups[Math.min(groups.length - 1, Math.floor((i / count) * groups.length))], a = r() * 6.28, d = 0.105 * Math.sqrt(r()); let x = THREE.MathUtils.clamp(v.x + Math.cos(a) * d, -0.4, 0.4); const y = v.y + Math.sin(a) * d * 1.2
      if (Math.abs(x - splitAt(y)) < 0.04) x = splitAt(y) + 0.045 * Math.sign(x - splitAt(y) || 1)
      const last = i === count - 1; m4.compose(new THREE.Vector3(last ? splitAt(0.98) - 0.004 : x, last ? 0.98 : y, -0.02), q.setFromEuler(new THREE.Euler(v.pitch + (r() - 0.5) * 0.07, v.yaw + (r() - 0.5) * 0.08, r() * 6, 'YXZ')), new THREE.Vector3(fat, fat, lerp(0.9, 1.05, r()))); this.arrows.setMatrixAt(i, m4); order[i] = i / count
    }
    one.setAttribute('aOrder', new THREE.InstancedBufferAttribute(order, 1)); this.arrows.frustumCulled = false
    this.add(this.arrows); this.traverse((o) => { o.castShadow = o.receiveShadow = true }); this.arrows.castShadow = false
  }
}

/** Marks how freely each point of something hanging from height y0 follows the wind: not at all at the knot, most at the end. */
function hung(g: THREE.BufferGeometry, y0: number, len: number, most: number) {
  const P = g.attributes.position, m = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) m.set([1, 0, THREE.MathUtils.clamp((y0 - P.getY(i)) / len, 0, 1) * most], i * 3)
  return g.setAttribute('aMask', new THREE.BufferAttribute(m, 3))
}
/** Older kind of spear (hoko): a broad double-edged head whose socket fits over the shaft. */
export function hoko() {
  const g = new THREE.Group(), L = 2.36, side = (k: number) => (0.012 + 0.031 * Math.sin(Math.min(1, k * 2.6) * Math.PI * 0.5)) * (k < 0.55 ? 1 - 0.12 * (k / 0.55) ** 2 : 0.88 * (1 - ((k - 0.55) / 0.45) ** 1.7)), N = 40, pos: number[] = [], idx: number[] = []
  for (let i = 0; i <= N; i++) { const k = i / N, w = i === N ? 0 : side(k), y = L + 0.1 + k * 0.34, d = 0.0085 * (1 - k * 0.8), ring = [[-w, 0], [-w * 0.72, d * 0.42], [0, d], [w * 0.72, d * 0.42], [w, 0], [w * 0.72, -d * 0.42], [0, -d], [-w * 0.72, -d * 0.42]]; ring.forEach(([x, z], j) => { const [X, Z] = ring[(j + 1) % 8]; pos.push(x, y, z, X, y, Z) }) } // every ground face has its own points, so the ridges stay crisp
  for (let i = 0; i < N; i++) for (let j = 0; j < 8; j++) { const a = (i * 8 + j) * 2; idx.push(a, a + 1, a + 16, a + 1, a + 17, a + 16) }
  const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); blade.setIndex(idx); blade.computeVertexNormals()
  const lac = new THREE.MeshPhysicalMaterial({ color: '#120a08', roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.15 }), steel = new THREE.MeshStandardMaterial({ color: '#b9bec2', metalness: 1, roughness: 0.26 }), dark = new THREE.MeshStandardMaterial({ color: '#4b4642', metalness: 1, roughness: 0.42 })
  const socket = new THREE.LatheGeometry([[0.0205, L - 0.1], [0.0215, L - 0.095], [0.0195, L - 0.085], [0.019, L], [0.0155, L + 0.07], [0.0125, L + 0.12], [0.0001, L + 0.14]].map(([x, y]) => new THREE.Vector2(x, y)), 20), wrap: THREE.BufferGeometry[] = []; for (let i = 0; i < 26; i++) wrap.push(new THREE.TorusGeometry(0.0165, 0.0023, 6, 18).rotateX(Math.PI / 2).translate(0, L - 0.16 - i * 0.0046, 0))
  g.add(new THREE.Mesh(cyl(0.0145, 0.0165, L, 14).translate(0, L / 2, 0), lac), new THREE.Mesh(blade, steel), new THREE.Mesh(socket, dark), new THREE.Mesh(mergeGeometries(wrap)!, new THREE.MeshStandardMaterial({ color: '#7c1009', roughness: 0.8 }))); g.traverse((o) => { o.castShadow = true })
  return g
}
/** Straight-bladed spear (yari); the blade's tang sits inside the shaft. */
export function spear(length = 2.4) {
  const g = new THREE.Group(), shape = new THREE.Shape([[0, 0], [0.013, 0.02], [0.0165, 0.1], [0.012, 0.24], [0, 0.33], [-0.012, 0.24], [-0.0165, 0.1], [-0.013, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)))
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.001, bevelEnabled: true, bevelThickness: 0.0055, bevelSize: 0.004, bevelSegments: 1 }).translate(0, length + 0.02, 0)
  g.add(new THREE.Mesh(cyl(0.0135, 0.0155, length, 14).translate(0, length / 2, 0), new THREE.MeshPhysicalMaterial({ color: '#120a08', roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.15 })), new THREE.Mesh(blade, new THREE.MeshStandardMaterial({ color: '#b9bec2', metalness: 1, roughness: 0.16 })), new THREE.Mesh(mergeGeometries([cyl(0.0165, 0.018, 0.09, 14).translate(0, length - 0.02, 0), cyl(0.02, 0.02, 0.012, 14).translate(0, length - 0.1, 0)])!, new THREE.MeshStandardMaterial({ color: '#8a6a3a', metalness: 1, roughness: 0.4 })))
  const tassel: THREE.BufferGeometry[] = [], r = rng(6); for (let i = 0; i < 70; i++) { const a = r() * 6.28, l = lerp(0.12, 0.22, r()); tassel.push(cyl(0.0022, 0.0012, l, 4).translate(0, -l / 2, 0).rotateZ(lerp(0.1, 0.55, r())).rotateY(a).translate(0, length - 0.1, 0)) }
  g.add(new THREE.Mesh(hung(mergeGeometries(tassel)!, length - 0.1, 0.2, 0.9), enrich(new THREE.MeshStandardMaterial({ color: '#8c0c06', roughness: 0.8 }), { mask: true }))); g.traverse((o) => { o.castShadow = true })
  return g
}

/** A lacquered stand for one spear: a foot with a socket, a post behind the shaft and a fork that holds it. */
export function rack() {
  const g = new THREE.Group(), box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), lac = new THREE.MeshPhysicalMaterial({ color: '#160c09', roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.2 }), gilt = new THREE.MeshStandardMaterial({ color: '#a87c36', metalness: 1, roughness: 0.38 })
  g.add(new THREE.Mesh(mergeGeometries([box(0.3, 0.03, 0.24, 0, 0.015, -0.03), box(0.24, 0.024, 0.18, 0, 0.042, -0.03), box(0.034, 1.02, 0.03, 0, 0.54, -0.075), box(0.092, 0.034, 0.024, 0, 1.02, -0.05), ...[-1, 1].map((s) => box(0.017, 0.034, 0.072, s * 0.0375, 1.02, -0.006))])!, lac))
  g.add(new THREE.Mesh(mergeGeometries([new THREE.TorusGeometry(0.0215, 0.0045, 8, 28).rotateX(Math.PI / 2).translate(0, 0.056, 0), ...[-1, 1].map((s) => box(0.019, 0.036, 0.008, s * 0.0375, 1.02, 0.031)), box(0.038, 0.012, 0.034, 0, 1.056, -0.075), ...[-1, 1].flatMap((s) => [-0.151, 0.091].map((z) => box(0.03, 0.032, 0.002, s * 0.136, 0.015, z)))].map((q) => (q.index ? q.toNonIndexed() : q)))!, gilt)); g.traverse((o) => { o.castShadow = o.receiveShadow = true })
  return g
}

/** One water-worn stone, flattened on top. */
export function stoneGeometry(seed: number, flat = 0.42) {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, r = rng(seed), k = Array.from({ length: 9 }, () => new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize()), v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let d = 1; for (const n of k) d -= Math.max(0, v.dot(n) - 0.62) * 0.55; d += 0.02 * Math.sin(v.x * 9 + seed) * Math.cos(v.z * 8); v.multiplyScalar(d); v.y = v.y > 0 ? Math.min(v.y * flat, flat * 0.62) : v.y * flat * 1.6; p.setXYZ(i, v.x, v.y, v.z) }
  g.computeVertexNormals(); return g
}
const rock = (t: Tex, moss: number) => enrich(new THREE.MeshStandardMaterial({ map: t.stone_c, normalMap: t.stone_n, normalScale: new THREE.Vector2(1.1, 1.1), color: '#77716d', roughness: 0.8 }), { tri: 1.1, wet: true, moss })

/** 31 stepping stones. k = 0 all stand, k = 1 only the two that matter are left. */
export class Path extends THREE.Group {
  static readonly KEEP = [6, 23]
  readonly at: THREE.Vector3[] = []
  private mesh: THREE.InstancedMesh; private o = new THREE.Object3D(); private spec: { s: number; rot: number; t: number }[] = []
  constructor(t: Tex, y: number) {
    super(); const r = rng(23), c = new THREE.CatmullRomCurve3([[2.6, 2.6], [5.2, 2.2], [7.6, 0.2], [10.4, 0.1], [13.4, -2.2]].map(([x, z]) => new THREE.Vector3(x, y, z)))
    this.mesh = new THREE.InstancedMesh(stoneGeometry(5), rock(t, 0.3), 31)
    for (let i = 0; i < 31; i++) { this.at.push(c.getPointAt(i / 30).add(new THREE.Vector3((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.16))); this.spec.push({ s: lerp(0.19, 0.27, r()), rot: r() * 6.28, t: Math.min(0.94, (i / 31) * 0.86 + (r() - 0.5) * 0.09) }) }
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.add(this.mesh); this.sink(0)
  }
  /** Returns the stones that crossed the surface in this step, for ripples. */
  private last = 0
  sink(k: number) {
    const gone: THREE.Vector3[] = []
    this.at.forEach((p, i) => { const { s, rot, t } = this.spec[i], d = Path.KEEP.includes(i) ? 0 : THREE.MathUtils.smoothstep(k, t, t + 0.12); if (d > 0.35 !== this.last > t + 0.05 && !Path.KEEP.includes(i) && this.last <= t + 0.05) gone.push(p); this.o.position.set(p.x, p.y + 0.03 - d * 0.42, p.z); this.o.rotation.set(d * 0.25, rot, 0); this.o.scale.setScalar(s); this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix) })
    this.last = k; this.mesh.instanceMatrix.needsUpdate = true; return gone
  }
}

/** Five slabs on piers, with a stone lantern on the far side. */
export class Bridge extends THREE.Group {
  readonly slabs: THREE.Mesh[] = []
  constructor(t: Tex) {
    super(); const m = rock(t, 0.55), r = rng(8)
    for (let i = 0; i < 5; i++) {
      const g = new THREE.BoxGeometry(1.5, 0.24, 0.98, 24, 5, 16), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), e = Math.max(Math.abs(x) / 0.75, Math.abs(z) / 0.49) ** 8; p.setXYZ(k, x * (1 - 0.03 * e) + 0.02 * Math.sin(z * 9 + i * 3), y * (1 - 0.25 * e) + 0.014 * Math.sin(x * 7 + i) * Math.cos(z * 6), z * (1 - 0.05 * e) + 0.03 * Math.sin(x * 5 + i * 2)) } g.computeVertexNormals()
      const s = new THREE.Mesh(g, m); s.position.set((i - 2) * 1.52, 0.5 + 0.05 * Math.cos(i - 2), (r() - 0.5) * 0.1); s.rotation.y = (r() - 0.5) * 0.06; this.slabs.push(s); this.add(s)
    }
    for (let i = 0; i < 6; i++) { const q = new THREE.Mesh(stoneGeometry(30 + i, 0.9), m); q.position.set((i - 2.5) * 1.52, -0.02, 0); q.scale.set(0.36, 0.8, 0.5); q.rotation.y = r() * 6; this.add(q) }
    for (let i = 0; i < 9; i++) { const q = new THREE.Mesh(stoneGeometry(50 + i, 0.6), m); q.position.set(i < 5 ? -4.6 - r() * 2.4 : 4.6 + r() * 2.4, -0.1, (r() - 0.5) * 3); q.scale.setScalar(lerp(0.5, 1.25, r())); q.rotation.y = r() * 6; this.add(q) }
    const l = lantern(t); l.position.set(5, 0.35, -0.9); this.add(l); this.traverse((o) => { o.castShadow = o.receiveShadow = true })
  }
}
export function lantern(t: Tex) {
  const prof = (pts: number[][], seg: number) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg)
  const stone = mergeGeometries([prof([[0, 0], [0.34, 0], [0.34, 0.1], [0.24, 0.17], [0.13, 0.2], [0.115, 0.55], [0.14, 0.6], [0.115, 0.65], [0.12, 0.92], [0.24, 1.0], [0.3, 1.06], [0.3, 1.13], [0, 1.13]], 24), prof([[0.12, 1.48], [0.5, 1.46], [0.52, 1.52], [0.34, 1.6], [0.17, 1.74], [0.1, 1.76], [0.13, 1.82], [0.09, 1.93], [0, 2.0]], 6), ...[0, 1, 2, 3, 4, 5].map((i) => new THREE.BoxGeometry(0.055, 0.36, 0.055).translate(0.2, 1.3, 0).rotateY((i / 6) * Math.PI * 2 + Math.PI / 6))].map((g) => g.toNonIndexed()))!
  const g = new THREE.Group(); g.add(new THREE.Mesh(stone, rock(t, 0.6)), new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.32, 6).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: '#1a0a04', emissive: '#ff8a30', emissiveIntensity: 1.7 })))
  return g
}

/** The scroll in his left fist: a vertical roller, and paper that is drawn out sideways. Units are metres in scene axes. */
export class Emaki extends THREE.Group {
  static readonly H = 0.7; static readonly L = 1.14; static readonly TOP = -0.062; static readonly FOOT = Emaki.TOP - Emaki.H - 0.045
  readonly u = { uLen: { value: 0.001 }, uTime: { value: 0 }, uWind: { value: 1 } }
  private roll: THREE.Mesh; private far = new THREE.Group(); private sheet: THREE.Mesh
  constructor(t: Tex) {
    super(); const { H, L, TOP } = Emaki, y = TOP - H / 2, lac = new THREE.MeshPhysicalMaterial({ color: '#0d0808', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 }), brass = new THREE.MeshStandardMaterial({ color: '#7d5f30', metalness: 1, roughness: 0.62, envMapIntensity: 0.3 })
    const paper = new THREE.MeshStandardMaterial({ map: t.paper_c, roughness: 0.92, color: '#fff3df', side: THREE.DoubleSide, emissive: '#ffe9cc', emissiveMap: t.paper_c, emissiveIntensity: 0.42 })
    const rod = (h: number, top: number) => new THREE.Group().add(new THREE.Mesh(cyl(0.0112, 0.0112, h, 18).translate(0, top - h / 2, 0), lac), new THREE.Mesh(mergeGeometries([cyl(0.0165, 0.0165, 0.022, 20).translate(0, top, 0), cyl(0.0165, 0.0165, 0.022, 20).translate(0, top - h, 0), cyl(0.013, 0.013, 0.008, 20).translate(0, top - 0.02, 0), cyl(0.013, 0.013, 0.008, 20).translate(0, top - h + 0.02, 0)])!, brass))
    this.add(rod(0.075 - TOP + H + 0.045, 0.075))
    const cover = new THREE.MeshStandardMaterial({ map: t.silk_c, normalMap: t.silk_n, color: '#7c130b', roughness: 0.55 }) // rolled up, only its silk back shows
    this.roll = new THREE.Mesh(cyl(1, 1, H, 28).translate(0, y, 0), cover); this.far.add(rod(0.075 - TOP + H + 0.045, 0.075), new THREE.Mesh(cyl(0.0185, 0.0185, H, 24).translate(0, y, 0), paper))
    const silk = new THREE.MeshStandardMaterial({ map: t.silk_c, normalMap: t.silk_n, color: '#a01a10', roughness: 0.6, side: THREE.DoubleSide })
    const bend = (m: THREE.MeshStandardMaterial, k: string) => also(m, k, (s) => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLen, uTime, uWind; vec3 lay(vec3 p){ float x = p.x * uLen, w = uWind * p.x; return vec3(x, p.y - .012 * uWind * sin(p.x * 3.1), p.z + w * (.045 * sin(x * 7. - uTime * 3.1) + .018 * sin(x * 15. - uTime * 5.3 + p.y * 3.) - .12 * p.x)); }')
        .replace('#include <beginnormal_vertex>', 'vec3 bn = lay(position + vec3(.01, 0., 0.)) - lay(position - vec3(.01, 0., 0.)); vec3 objectNormal = normalize(vec3(-bn.z, 0., bn.x + 1e-5));').replace('#include <begin_vertex>', 'vec3 transformed = lay(position);')
    })
    const strip = (h: number, cy: number, z: number) => new THREE.PlaneGeometry(1, h, 90, 1).translate(0.5, cy, z), texScale = (g: THREE.BufferGeometry, sx: number, sy: number) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * sx, a.getY(i) * sy); return g }
    this.sheet = new THREE.Mesh(texScale(strip(H, y, 0), 1.6, 1), bend(paper, 'paper')); const edge = new THREE.Mesh(mergeGeometries([texScale(strip(0.026, TOP - 0.013, 0.0012), 9, 0.2), texScale(strip(0.026, TOP - H + 0.013, 0.0012), 9, 0.2)])!, bend(silk, 'silk'))
    this.sheet.frustumCulled = edge.frustumCulled = false; for (const m of [this.sheet, edge]) m.position.z = 0.03
    this.add(this.roll, this.far, this.sheet, edge); this.traverse((o) => { o.castShadow = o.receiveShadow = true }); this.sheet.castShadow = edge.castShadow = false; void L; this.open(0, 0, 1)
  }
  /** k: how much is unrolled. wind: 0 holds the paper flat so page text can lie on it. */
  open(k: number, time: number, wind: number) {
    const len = Math.max(0.0001, k * Emaki.L), r = lerp(0.034, 0.0165, k), x = len, w = wind
    this.u.uLen.value = len; this.u.uTime.value = time; this.u.uWind.value = w; this.roll.scale.set(r, 1, r); this.sheet.visible = k > 0.002; this.far.visible = k > 0.002
    this.far.position.set(x + 0.012, -0.012 * w * Math.sin(3.1), 0.03 + w * (0.045 * Math.sin(x * 7 - time * 3.1) + 0.018 * Math.sin(x * 15 - time * 5.3) - 0.12)); this.far.rotation.y = -x / 0.0185
  }
  /** The two rollers. Their cords are tied at height FOOT. */
  get ends(): THREE.Object3D[] { return [this, this.far] }
  /** Where the outer roller is, for the hand that pulls it. */
  get outer() { return this.far.position }
}
