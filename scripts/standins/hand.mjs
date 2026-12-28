// A gripping hand from signed distances, meshed with surface nets. Local frame: x along the gripped rod,
// y out of the back of the hand, z from wrist to fingers, origin at the rod centre. Right hand; mirror x for the left.
import { V, at, clamp, fbm, make, merge, smooth, smoothstep, THREE } from './lib.mjs'

const cap = (p, a, b, r1, r2) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2]
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1)
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r1 + (r2 - r1) * t)
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }

function joints(rod) {
  const g = rod - 0.011 // room for a thicker rod
  // x of the finger, length, how far forward, how loosely it curls: the first finger rests lightly, the last one holds tight
  return [[0.0318, 0.98, 0.005, 0.006], [0.0104, 1.07, 0.003, 0.002], [-0.0104, 1.0, -0.001, 0], [-0.0296, 0.82, -0.007, -0.001]].map(([x, s, dz, loose]) => ({
    x, s,
    mcp: [x * 1.02, 0.0265 + g, -0.03 + dz], pip: [x * 1.02, 0.0235 + g + loose * 0.3, 0.0165 * s + g * 0.6 + dz + 0.006],
    dip: [x * 0.98, -0.0035 - loose * 0.4, 0.0255 * s + g + 0.003 + loose], tip: [x * 0.93, -0.0225 * s - g - loose * 0.6, 0.0135 + loose * 1.5],
  }))
}
export function handSDF(rod) {
  const J = joints(rod)
  const palm = (p) => { // slightly arched slab from wrist to knuckles
    let d = 1
    for (const j of J) d = smin(d, cap(p, [j.x * 0.62, 0.021, -0.098], j.mcp, 0.0135, 0.0112), 0.014)
    return smin(d, cap(p, [0.026, 0.006, -0.082], [0.034, 0.004, -0.045], 0.0135, 0.011), 0.014)
  }
  const wrist = (p) => cap([p[0], p[1] * 1.25, p[2]], [-0.004, 0.026, -0.1], [-0.03, 0.03, -0.19], 0.024, 0.0275)
  const fingers = (p, outer) => { // the outer two bones are their own mesh, so the fist can open without tearing the palm
    let d = 1
    for (const j of J) {
      const r = 0.0087 * (0.86 + 0.14 * j.s)
      let f = outer ? smin(cap(p, j.pip, j.dip, r * 1.02, r * 0.84), cap(p, j.dip, j.tip, r * 0.9, r * 0.66), 0.002) : cap(p, j.mcp, j.pip, r * 1.08, r * 0.96)
      const near = (q, w) => Math.exp(-((Math.hypot(p[1] - q[1], p[2] - q[2]) / w) ** 2))
      f -= 0.0013 * near(j.pip, 0.0065) + 0.0006 * near(j.dip, 0.005) + (outer ? 0 : 0.0016 * near(j.mcp, 0.008)) // bony joints
      f += 0.0006 * near(j.pip, 0.012) * Math.max(0, Math.sin((p[2] - p[1]) * 900)) ** 4 // creases over them
      d = d === 1 ? f : smin(d, f, 0.001)
    }
    return d
  }
  const thumb = (p) => { const a = [0.037, 0.006, -0.05], b = [0.0475, -0.012, -0.016], c = [0.0365, -0.0225 - (rod - 0.011), 0.008]; return smin(cap(p, a, b, 0.0125, 0.0102), cap(p, b, c, 0.0104, 0.0082), 0.004) }
  return {
    J, skin: (p) => smin(smin(smin(palm(p), fingers(p, false), 0.007), thumb(p), 0.009), wrist(p), 0.016), tips: (p) => fingers(p, true),
    thumb: (p) => thumb(p) < Math.min(palm(p), fingers(p, false)),
    wrap: (p) => { const d = smin(palm(p), wrist(p), 0.016) - 0.0026 - 0.0012 * fbm(p[0] * 60, p[1] * 60, p[2] * 130, 3) - 0.0009 * Math.sin((p[2] + p[0] * 0.55) * 700) ** 8; return Math.max(d, p[2] + 0.0225 + 0.16 * p[0] ** 2 * 10) },
  }
}

export function surfaceNets(f, min, max, h) {
  const n = [0, 1, 2].map((c) => Math.ceil((max[c] - min[c]) / h) + 1), [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z), P = (x, y, z) => [min[0] + x * h, min[1] + y * h, min[2] + z * h]
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) v[id(x, y, z)] = f(P(x, y, z))
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], uv = [], idx = []
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const c = []; for (let k = 0; k < 8; k++) c.push(v[id(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))])
    let s = [0, 0, 0], m = 0
    for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); for (let q = 0; q < 3; q++) { const A = (a >> q) & 1, B = (b >> q) & 1; s[q] += A + (B - A) * t } m++ }
    if (!m) continue
    cell[id(x, y, z)] = pos.length / 3; const p = P(x + s[0] / m, y + s[1] / m, z + s[2] / m); pos.push(...p); uv.push(p[0] / 0.16 + 0.5, p[2] / 0.16 + 0.5)
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d) }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = v[id(x, y, z)] < 0
    if (i !== v[id(x + 1, y, z)] < 0) quad(cell[id(x, y - 1, z - 1)], cell[id(x, y, z - 1)], cell[id(x, y, z)], cell[id(x, y - 1, z)], !i)
    if (i !== v[id(x, y + 1, z)] < 0) quad(cell[id(x - 1, y, z - 1)], cell[id(x - 1, y, z)], cell[id(x, y, z)], cell[id(x, y, z - 1)], !i)
    if (i !== v[id(x, y, z + 1)] < 0) quad(cell[id(x - 1, y - 1, z)], cell[id(x, y - 1, z)], cell[id(x, y, z)], cell[id(x - 1, y, z)], !i)
  }
  return make(pos, uv, idx)
}

/** Returns skin, wrap and nails, mirrored when left, moved by matrix m. */
export function hand(rod, left, m) {
  const s = handSDF(rod), min = [-0.075, -0.05, -0.175], max = [0.07, 0.065, 0.055]
  const skin = surfaceNets(s.skin, min, max, 0.0024), tips = surfaceNets(s.tips, min, max, 0.0024), wrap = surfaceNets(s.wrap, min, max, 0.0026)
  const nails = merge(s.J.map((j) => {
    const a = V(...j.dip), b = V(...j.tip), d = b.clone().sub(a).normalize(), out = V(0, 0, 0).crossVectors(V(1, 0, 0), d).normalize()
    if (out.z < 0) out.negate()
    const r = 0.0093 * (0.86 + 0.14 * j.s) * 0.8, c = a.clone().lerp(b, 0.72).addScaledVector(out, r * 0.62), g = smooth(new THREE.SphereGeometry(1, 16, 12))
    g.applyMatrix4(new THREE.Matrix4().makeBasis(V(1, 0, 0).multiplyScalar(0.0056 * j.s), d.clone().multiplyScalar(0.0068 * j.s), out.clone().multiplyScalar(0.0036)).setPosition(c)); return g
  }))
  const M = m.clone(); if (left) M.multiply(new THREE.Matrix4().makeScale(-1, 1, 1))
  const go = (g) => { g.applyMatrix4(M); if (left) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]] } return smooth(g) }
  void at; void smoothstep
  return { skin: go(skin), tips: go(tips), wrap: go(wrap), nails: go(nails) }
}

/** Hinges in the hand's own frame, before scaling: knuckles, middle joints, thumb root. Must match `joints`. */
export const hinges = (rod, left) => { const g = rod - 0.011; return { mid: [0, 0.0265 + g, -0.031], tip: [0, 0.0235 + g, 0.0215 + g * 0.6], thumb: [left ? -0.037 : 0.037, 0.006, -0.05] } }
/** Skin weights [joint, weight] for a point of palm, wrap or wrist in the hand's own frame. */
export function handWeights(rod, left) {
  const s = handSDF(rod)
  return ([x, y, z]) => {
    const fore = 1 - smoothstep(z, -0.172, -0.125); if (fore > 0) return [['fore', fore], ['hand', 1 - fore]]
    if (s.thumb([left ? -x : x, y, z])) { const w = smoothstep(z, -0.054, -0.03); return [['thumb', w], ['hand', 1 - w]] }
    const w = y > 0 ? smoothstep(z, -0.036, -0.012) : 0; return [['mid', w], ['hand', 1 - w]]
  }
}
