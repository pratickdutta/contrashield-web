import * as THREE from 'three'
import { gust, pushAt } from './materials'
import { rng } from './scenery'

// Everything that hangs loose from him: torn strips of the robe, scarf tails, sash ties, cords with tassels.
// Each is a chain of points tied down at one end. Gravity pulls it, the wind drags it along in waves that run
// from the knot to the free end, and his body is in its way.
const { clamp, lerp, smoothstep: ss } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** One hanging thing, as listed by scripts/standins/ronin.mjs. `lift`: how well it flies (1 hangs at 45 degrees). `loose`: how far the cloth it is tied to sways. */
export interface Tie { on: string; kind: 'cloak' | 'scarf' | 'redCord'; p: [number, number, number]; len: number; wide: number; lift: number; seed: number; loose?: number; curl?: number }
interface Chain extends Tie { knot: THREE.Object3D; n: number; seg: number; p0: THREE.Vector3; x: Float32Array; v: Float32Array; rings: number; first: number; across: number; w: Float32Array; side: THREE.Vector3 }

const G = 9.8, WIND = 3.5, H = 1 / 120, SUB = 3
/** Half width and half depth of his clothed trunk at a height, in his own axes. */
const trunk = (y: number): [number, number] => (y > 1.47 ? [0.115, 0.115] : y > 1.38 ? [0.215, 0.15] : y > 0.95 ? [0.215, 0.185] : [lerp(0.25, 0.225, ss(y, 0.3, 0.95)), lerp(0.24, 0.2, ss(y, 0.3, 0.95))])

/** His robe over the bent legs, which stands out further than the trunk: two thighs, the cloth stretched between the knees, and the skirt below. */
const SKIRT: [THREE.Vector3, THREE.Vector3, number][] = [[V(-0.09, 0.92, 0), V(-0.14, 0.53, 0.19), 0.15], [V(0.09, 0.92, 0), V(0.175, 0.52, -0.02), 0.15], [V(-0.14, 0.53, 0.19), V(0.175, 0.52, -0.02), 0.15], [V(-0.15, 0.28, 0.21), V(0.18, 0.28, -0.12), 0.16]]

export class Strands extends THREE.Group {
  private chains: Chain[] = []; private meshes: [THREE.BufferGeometry, Chain[]][] = []
  private last = -1; private solid: [THREE.Vector3, THREE.Vector3, number][] = SKIRT

  /** `holder` gives the object a tie is knotted to; materials are the ones his clothes use. */
  constructor(ties: Tie[], holder: (t: Tie) => THREE.Object3D, root: THREE.Object3D, mats: Record<string, THREE.Material>) {
    super(); this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false // points are in world space
    root.updateMatrixWorld(true)
    for (const kind of ['cloak', 'scarf', 'redCord'] as const) {
      const list: Chain[] = [], uv: number[] = [], idx: number[] = []; let first = 0
      let thin = 0
      for (const t of ties.filter((t) => t.kind === kind)) {
        if (kind !== 'redCord' && t.wide < 0.05 && ++thin % 3 === 0) continue // two thirds of the narrow strips are enough: more of them read as a tangle
        const knot = new THREE.Object3D(); knot.position.set(...t.p); const o = holder(t); if (o === root || t.on.startsWith('scroll')) o.add(knot); else { root.add(knot); knot.updateMatrixWorld(true); o.attach(knot) }
        const n = clamp(Math.round(t.len / 0.055) + 2, 6, 18), rings = (n - 1) * SUB + 1, cord = kind === 'redCord', across = cord ? 7 : t.wide > 0.07 ? 7 : 4, r = rng(Math.round(t.seed * 977) + 3), w = new Float32Array(rings * across)
        const lump = Array.from({ length: 12 }, () => r()), noise = (x: number) => { const i = Math.floor(x), f = x - i; return lerp(lump[i % 12], lump[(i + 1) % 12], f * f * (3 - 2 * f)) }
        for (let j = 0; j < rings; j++) for (let i = 0; i < across; i++) {
          const s = j / (rings - 1), left = (1 - s) * t.len
          // cord: thin, a knot near the end, then a tassel. Cloth: narrower towards the end, uneven, with a torn edge.
          w[j * across + i] = cord ? (left > 0.062 ? t.wide : left > 0.05 ? t.wide * 1.9 : t.wide * lerp(2.3, 1.2, left / 0.05) * (0.8 + 0.4 * r()) * (j === rings - 1 ? 0.35 : 1)) : t.wide * (1 - 0.72 * s ** 1.6) * (0.78 + 0.44 * noise(s * 9)) * (1 + 0.24 * (r() - 0.5) * ss(s, 0.5, 1))
          uv.push(cord ? i / (across - 1) : (i / (across - 1)) * t.wide, cord ? (s * t.len) / 0.6 : s * t.len)
        }
        for (let j = 0; j < rings - 1; j++) for (let i = 0; i < across - 1; i++) { const a = first + j * across + i, b = a + across; idx.push(a, b, a + 1, a + 1, b, b + 1) }
        list.push({ ...t, knot, n, seg: (t.len / (n - 1)) * 1.05, p0: V(), x: new Float32Array(n * 3), v: new Float32Array(n * 3), rings, first, across, w, side: V() }); first += rings * across
      }
      if (!first) continue
      const g = new THREE.BufferGeometry(), dyn = () => new THREE.BufferAttribute(new Float32Array(first * 3), 3).setUsage(THREE.DynamicDrawUsage), mask = new Float32Array(first * 3); for (let i = 0; i < first; i++) mask[i * 3] = 0.85
      g.setAttribute('position', dyn()).setAttribute('normal', dyn()).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('aMask', new THREE.BufferAttribute(mask, 3)).setIndex(idx)
      const m = new THREE.Mesh(g, mats[kind]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.add(m); this.meshes.push([g, list]); this.chains.push(...list)
    }
  }
  /** Advances to time T. `blow`: unit direction of the wind. `body`: his frame. `arms`: capsules in his frame. `still`: no motion wanted, so everything settles and stays. */
  step(T: number, dt: number, blow: THREE.Vector3, body: THREE.Object3D, arms: [THREE.Vector3, THREE.Vector3][], still: boolean) {
    const p = V(); let far = 0
    for (const c of this.chains) {
      p.setFromMatrixPosition(c.knot.matrixWorld); if (c.loose) pushAt(p, c.loose, T)
      const d = p.distanceTo(c.p0); far = Math.max(far, d)
      if (this.last < 0 || d > 0.4) { // first frame or a cut: start roughly where the wind would hold it
        for (let i = 0; i < c.n; i++) { const l = i * c.seg, k = c.lift / Math.hypot(1, c.lift), q = p.clone().addScaledVector(blow, l * k); q.y -= l * k / c.lift; q.toArray(c.x, i * 3) }
        c.v.fill(0)
      }
      c.p0.copy(p)
    }
    const cut = this.last < 0 || far > 0.4, steps = still ? (far > 1e-4 ? 260 : 0) : cut ? 160 : clamp(Math.round(dt / H), 1, 5); this.last = T
    if (!steps) return
    const inv = body.matrixWorld.clone().invert(); this.solid = [...SKIRT, ...arms.map(([a, b]): [THREE.Vector3, THREE.Vector3, number] => [a, b, 0.075])]
    for (let k = 0; k < steps; k++) { const t = still ? T : T - (steps - 1 - k) * H; for (const c of this.chains) this.move(c, t, blow, inv, body.matrixWorld) }
    this.draw(blow, T)
  }
  private move(c: Chain, t: number, blow: THREE.Vector3, inv: THREE.Matrix4, mat: THREE.Matrix4) {
    const { x, v, n, seg } = c, cord = c.kind === 'redCord', drag = (c.lift * G * (cord ? 0.55 : 1)) / WIND, old = x.slice(), side = V(-blow.z, 0, blow.x), damp = 1 / (1 + H * drag)
    x[0] = c.p0.x; x[1] = c.p0.y; x[2] = c.p0.z
    for (let i = 1; i < n; i++) {
      const a = i * 3, l = i * seg, down = x[a] * blow.x + x[a + 2] * blow.z
      const g = gust(t - down / 4).now, U = WIND * (1 + 0.36 * g), grow = ss(l, 0, 0.35) * (cord ? 0.6 : 1), set = cord ? 0.55 * Math.sin(l * 17 + c.seed * 5) : 0.32 * Math.sin(l * 6.5 + c.seed * 3)
      // eddies travel along the strip, from the knot to the free end; everything also keeps a curl of its own (set)
      const e = Math.sin(l * 9.5 - t * 5.6 + c.seed) * 0.72 + Math.sin(l * 17 - t * 9.6 + c.seed * 2.3) * 0.26, h = Math.sin(l * 7.4 - t * 4.6 + c.seed * 1.7) * 0.42 + Math.sin(l * 20 - t * 11.4 + c.seed) * 0.15
      const wx = U * (blow.x * (1 + set) + side.x * e * grow), wy = U * (0.05 + h * grow), wz = U * (blow.z * (1 + set) + side.z * e * grow)
      v[a] = (v[a] + H * drag * wx) * damp; v[a + 1] = (v[a + 1] + H * (drag * wy - G)) * damp; v[a + 2] = (v[a + 2] + H * drag * wz) * damp
      for (let q = 0; q < 3; q++) x[a + q] += clamp(v[a + q], -9, 9) * H
    }
    const stiff = 0.05
    for (let r = 0; r < 8; r++) {
      for (let i = 1; i < n; i++) {
        const a = i * 3, b = a - 3, dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - seg) / d, u = i === 1 ? 1 : 0.5
        x[a] -= dx * k * u; x[a + 1] -= dy * k * u; x[a + 2] -= dz * k * u; if (i > 1) { x[b] += dx * k * 0.5; x[b + 1] += dy * k * 0.5; x[b + 2] += dz * k * 0.5 }
      }
      if (r === 0) for (let i = 1; i < n - 1; i++) { const a = i * 3; for (let q = 0; q < 3; q++) x[a + q] += ((x[a + q - 3] + x[a + q + 3]) / 2 - x[a + q]) * stiff }
    }
    const p = V(), d = V(), e = V(), pad = c.kind === 'redCord' ? 0.012 : 0.02
    for (let i = 1; i < n; i++) { // his body and arms, in his own axes
      p.fromArray(x, i * 3).applyMatrix4(inv); let hit = false
      if (p.y < 1.56 && p.y > 0.6) { const [a, b] = trunk(p.y), k = Math.hypot(p.x / (a + pad), p.z / (b + pad)); if (k < 1 && k > 1e-3) { p.x /= k; p.z /= k; hit = true } }
      for (const [A, B, r] of this.solid) { d.subVectors(B, A); const f = clamp(e.subVectors(p, A).dot(d) / d.lengthSq(), 0, 1); e.copy(A).addScaledVector(d, f); const l = e.distanceTo(p), R = r + pad; if (l < R && l > 1e-4) { p.sub(e).multiplyScalar(R / l).add(e); hit = true } }
      if (p.y < 0.03) { p.y = 0.03; hit = true }
      if (hit) p.applyMatrix4(mat).toArray(x, i * 3)
    }
    for (let i = 3; i < n * 3; i++) v[i] = ((x[i] - old[i]) / H) * 0.997
  }
  /** Lays ribbons and round cords along the chains. */
  private draw(blow: THREE.Vector3, T: number) {
    const P = V(), D = V(), S = V(), N = V(), a = V(), b = V(), c0 = V(), d0 = V()
    for (const [g, list] of this.meshes) {
      const pos = g.attributes.position.array as Float32Array, nor = g.attributes.normal.array as Float32Array
      for (const c of list) {
        S.set(-blow.z, 0, blow.x).applyAxisAngle(blow, c.seed); const at = (i: number, o: THREE.Vector3) => o.fromArray(c.x, clamp(i, 0, c.n - 1) * 3)
        for (let j = 0; j < c.rings; j++) {
          const i = Math.min(Math.floor(j / SUB), c.n - 2), f = j / SUB - i; at(i - 1, a); at(i, b); at(i + 1, c0); at(i + 2, d0)
          for (const q of ['x', 'y', 'z'] as const) { // Catmull-Rom
            const A = a[q], B = b[q], C = c0[q], E = d0[q]; P[q] = 0.5 * (2 * B + (C - A) * f + (2 * A - 5 * B + 4 * C - E) * f * f + (3 * B - A - 3 * C + E) * f ** 3); D[q] = 0.5 * (C - A + 2 * (2 * A - 5 * B + 4 * C - E) * f + 3 * (3 * B - A - 3 * C + E) * f * f)
          }
          if (c.kind === 'redCord') { const s = j / (c.rings - 1), k = 0.05 * c.len * ss(s, 0, 0.3); P.x += k * blow.x * Math.sin(s * 9 + c.seed * 4); P.z += k * blow.z * Math.sin(s * 9 + c.seed * 4); P.y += 0.4 * k * Math.cos(s * 7 + c.seed) } // twisted silk never hangs dead straight
          D.normalize(); S.addScaledVector(D, -S.dot(D)); if (S.lengthSq() < 1e-6) S.set(0, 1, 0).addScaledVector(D, -D.y); S.normalize(); N.crossVectors(D, S)
          const s = j / (c.rings - 1), cord = c.kind === 'redCord', tw = cord ? 0 : (c.curl ?? 1) * (1.7 * s + 0.35 * Math.sin(s * 9 - T * 4.1 + c.seed)), cs = Math.cos(tw), sn = Math.sin(tw)
          for (let q = 0; q < c.across; q++) {
            const o = (c.first + j * c.across + q) * 3, w = c.w[j * c.across + q], u = q / (c.across - 1)
            let x: number, y: number, nx: number, ny: number // in the plane of S and N
            if (cord) { nx = Math.cos(u * 6.2832); ny = Math.sin(u * 6.2832); x = nx * w; y = ny * w }
            else { const e = (u - 0.5) * w, cup = 1.1 * Math.sin(s * 7 + c.seed * 3) * (e * e) / Math.max(w, 0.01), k = (2.2 * Math.sin(s * 7 + c.seed * 3) * e) / Math.max(w, 0.01); x = e * cs - cup * sn; y = e * sn + cup * cs; nx = -sn - k * cs; ny = cs - k * sn; const l = Math.hypot(nx, ny); nx /= l; ny /= l }
            pos[o] = P.x + S.x * x + N.x * y; pos[o + 1] = P.y + S.y * x + N.y * y; pos[o + 2] = P.z + S.z * x + N.z * y
            nor[o] = S.x * nx + N.x * ny; nor[o + 1] = S.y * nx + N.y * ny; nor[o + 2] = S.z * nx + N.z * ny
          }
        }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
    }
  }
}
