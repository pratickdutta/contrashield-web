// The ronin and his yokai double, modelled in code. Faces +Z, feet at y = 0, crown at 1.77.
// Node name prefix decides behaviour at run time: body_ (always), head_ (calm), oni_ (yokai).
import { V, TAU, THREE, BGU, at, box, bakeAO, clamp, crease, fbm, lerp, make, merge, noise, rad, rng, slab, smooth, smoothstep, surf, tube } from './lib.mjs'
import { simulate } from './cloth.mjs'
import { hand, handWeights, hinges } from './hand.mjs'

const g2 = (x, s) => Math.exp(-(x * x) / (2 * s * s))
/** He stands turned towards screen left. Poses are written in scene axes and turned into his own with W(). */
export const YAW = -0.8
const W = (x, y, z) => V(x, y, z).applyAxisAngle(V(0, 1, 0), -YAW)
const WIND = W(1, 0.06, -0.12).normalize()

// ---------------------------------------------------------------- head shape
/** Horizontal radius of the head at yaw th (0 = front) and height y. */
export function headR(th, y, features = 1) {
  const t = clamp((y - 1.655) / 0.12, -1, 1)
  const k = Math.pow(Math.max(0, 1 - Math.abs(t) ** 2.6), 1 / 2.6)
  const jaw = lerp(0.74, 1, smoothstep(y, 1.55, 1.645))
  const front = Math.cos(th) > 0
  const a = 0.0765 * jaw * k, b = (front ? 0.094 : 0.101 * lerp(0.75, 1, smoothstep(y, 1.55, 1.64))) * k
  let R = (a * b) / (Math.hypot(b * Math.sin(th), a * Math.cos(th)) || 1e-6)
  if (!features || !front) return R
  const x = R * Math.sin(th), ax = Math.abs(x)
  R += 0.0105 * g2(y - 1.6815 - ax * 0.17, 0.0068) * g2(ax - 0.028, 0.021) + 0.0035 * g2(y - 1.683, 0.008) * g2(x, 0.012) // heavy brow, lowest at the nose
  R -= 0.0105 * g2(y - 1.663, 0.01) * g2(ax - 0.031, 0.0125) // socket
  const nose = smoothstep(y, 1.607, 1.622) * (1 - smoothstep(y, 1.668, 1.694))
  R += nose * lerp(0.027, 0.004, smoothstep(y, 1.618, 1.682)) * g2(x, lerp(0.0105, 0.0068, smoothstep(y, 1.615, 1.66)))
  R += 0.0065 * g2(y - 1.634, 0.012) * g2(ax - 0.046, 0.013) // cheekbone
  R += 0.006 * g2(y - 1.556, 0.012) * g2(x, 0.016) // chin
  return R
}
const onHead = (th, y, off = 0) => { const R = headR(th, y) + off; return [R * Math.sin(th), y, R * Math.cos(th)] }
/** Tapered ribbon along points, facing `out`. */
function ribbon(points, width, out, seg = points.length - 1) {
  const pos = [], uv = [], idx = [], c = new THREE.CatmullRomCurve3(points)
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = c.getPoint(t), s = V(0, 0, 0).crossVectors(c.getTangent(t), out).normalize().multiplyScalar(width * 0.5 * (1 - t ** 2.5 * 0.92))
    pos.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z); uv.push(0, t, 1, t)
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  return make(pos, uv, idx)
}
// ---------------------------------------------------------------- the black cloth
function clothMask() {
  // Wound bands: each has a centre height over yaw, a width and its own layer. Wrinkles run along the band.
  const band = (yc, w, layer, seed, nu = 180, nv = 16) => slab((u, v) => {
    const th = (u - 0.5) * TAU, y = clamp(yc(th) + (0.5 - v) * w(th), 1.47, 1.768), dx = th * 0.085, edge = Math.min(v, 1 - v)
    let R = Math.max(headR(th, y, 0), headR(th, y) - 0.0015 * layer, 0.056) + 0.0022 * layer
    R += 0.0024 * fbm(dx * 9 + seed, v * 7 + Math.sin(dx * 16 + seed) * 0.8, seed, 3) // long pulls
    R += 0.0011 * Math.sin(v * 15 + fbm(dx * 12, v * 2, seed, 2) * 7) * smoothstep(edge, 0, 0.12) + 0.0016 * g2(edge, 0.05)
    return [R * Math.sin(th), y, R * Math.cos(th)]
  }, nu, nv, 0.0011, 0.55, w(0), 70)
  const front = (th) => g2(th, 0.95)
  const veil = band((th) => 1.7 + 0.003 * Math.sin(th * 2), () => 0.13, 0, 5.3) // closes the face: his eyes are never seen
  const lower = band((th) => 1.579 - 0.004 * Math.cos(th), () => 0.096, 1, 3.1)
  const nose = band((th) => 1.6465 + 0.0075 * g2(th, 0.13) + 0.004 * (1 - front(th)) - 0.031, () => 0.062, 3, 8.7)
  const diag = band((th) => 1.6 - 0.02 * Math.sin(th + 0.2) * g2(th, 1.4), (th) => 0.05 + 0.02 * (1 - g2(th, 1.5)), 2, 14.2)
  const nape = surf((u, v) => { const th = lerp(1.05, TAU - 1.05, u), y = lerp(1.765, 1.5, v), R = Math.max(headR(th, y, 0), 0.05) + 0.0035 + 0.0018 * fbm(th * 4, v * 9, 5, 3); return [R * Math.sin(th), y, R * Math.cos(th)] }, 90, 40, 0.42, 0.27, true)
  const neck = surf((u, v) => { const th = u * TAU, R = lerp(0.05, 0.08, smoothstep(v, 0, 0.45)) + 0.003 * fbm(th * 3, v * 8, 2, 3); return [R * Math.sin(th), lerp(1.6, 1.42, v), R * 1.05 * Math.cos(th) - 0.004] }, 60, 16, 0.37, 0.14, true)
  const knot = smooth(at(new THREE.SphereGeometry(0.017, 20, 14), 0, 1.652, -0.116, 0, 0, 0.3, [1.35, 0.9, 0.85]))
  return merge([veil, lower, nose, diag, nape, neck, knot])
}

// ---------------------------------------------------------------- kasa
const KASA = { y: 1.738, R: 0.47, h: 0.16 }
const kasaY = (r) => { const t = r / KASA.R; return KASA.y + KASA.h * (1 - t ** 1.18) + 0.012 * g2(t, 0.12) }
const circle = (R, y, n, wob = 0) => Array.from({ length: n + 1 }, (_, i) => { const th = (i / n) * TAU; return V(R * Math.sin(th), y + wob * Math.sin(i * 2.4) * (i % n ? 1 : 0), R * Math.cos(th)) })
function kasa() {
  const r = rng(11), layers = []
  // Woven straw: radial bundles that split as they widen, in nine overlapping courses.
  const f = (inside) => (u, v) => {
    const th = u * TAU, rr = lerp(0.004, KASA.R, v), n = v < 0.35 ? 64 : v < 0.7 ? 128 : 192, bundle = Math.abs(Math.sin(th * n * 0.5 + fbm(Math.sin(th) * 3, Math.cos(th) * 3, v * 3, 2) * 1.2)) ** 0.6, rag = v > 0.985 && u < 1 ? (r() - 0.5) * 0.014 : 0
    const y = kasaY(rr) + (inside ? -0.0045 : 0) + (inside ? 0.0008 : 0.0021) * bundle * smoothstep(v, 0.02, 0.2) - (inside ? 0 : 0.0032) * (1 - ((v * 9) % 1)) * smoothstep(v, 0.04, 0.12) + 0.004 * fbm(Math.cos(th) * 2 + 5, Math.sin(th) * 2, v * 2, 3) * v
    return [(rr + rag) * Math.sin(th), y, (rr + rag) * Math.cos(th)]
  }
  const radial = (g) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * 10, Math.hypot(p.getX(i), p.getZ(i)) * 2.2); return g }
  layers.push(radial(surf(f(false), 384, 44, 1, 1, true)), radial(surf(f(true), 192, 18)))
  for (let k = 0; k < 1500; k++) { // loose and broken stalks make the silhouette read as straw
    const th = r() * TAU, rim = k < 950, r0 = rim ? KASA.R - 0.004 - 0.03 * r() : lerp(0.05, KASA.R * 0.95, Math.sqrt(r())), len = rim ? lerp(0.012, 0.05, r() ** 2.6) : lerp(0.01, 0.04, r())
    const a = th + (r() - 0.5) * (rim ? 0.1 : 0.05), y0 = kasaY(r0) + (rim ? -0.002 : 0.002), r1 = r0 + len, droop = rim ? -0.55 * len + (r() - 0.62) * 0.02 : kasaY(Math.min(KASA.R, r1)) - kasaY(r0) + 0.0035 * r()
    const p = V(r0 * Math.sin(th), y0, r0 * Math.cos(th)), e = V(r1 * Math.sin(a), y0 + droop, r1 * Math.cos(a)), g = ribbon([p, p.clone().lerp(e, 0.5).add(V(0, 0.0022, 0)), e], 0.0022 + 0.0014 * r(), V(0.2 * Math.sin(th), 1, 0.2 * Math.cos(th)).normalize(), 2), uv = g.attributes.uv, o = r() * 9
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.02 + o, uv.getY(i) * len * 2.2 + o)
    layers.push(g)
  }
  const stitch = []; for (let c = 1; c <= 8; c++) { const rr = KASA.R * (c / 9); stitch.push(tube(circle(rr, kasaY(rr) + 0.0022, 90, 0.0012), 0.0011, 5, { closedEnds: false, samples: 180 })) }
  const frame = [tube(circle(KASA.R - 0.006, kasaY(KASA.R - 0.006) - 0.002, 96), 0.0042, 8, { closedEnds: false, samples: 192 })]
  for (let k = 0; k < 24; k++) { const th = (k / 24) * TAU; frame.push(tube([0.03, 0.13, 0.25, 0.36, KASA.R - 0.008].map((rr) => V(rr * Math.sin(th), kasaY(rr) - 0.0075, rr * Math.cos(th))), 0.0024, 5, { samples: 10 })) }
  for (const rr of [0.15, 0.27, 0.38]) frame.push(tube(circle(rr, kasaY(rr) - 0.011, 48), 0.002, 5, { closedEnds: false, samples: 96 }))
  frame.push(tube(Array.from({ length: 41 }, (_, i) => { const th = (i / 40) * TAU; return V(0.083 * Math.sin(th), 1.732, 0.1 * Math.cos(th)) }), 0.007, 8, { closedEnds: false, samples: 80 }))
  const side = (s) => tube([V(s * 0.085, 1.732, 0.012), V(s * 0.0835, 1.69, 0.026), V(s * 0.079, 1.62, 0.036), V(s * 0.062, 1.555, 0.062), V(s * 0.03, 1.528, 0.09), V(0, 1.52, 0.098)], 0.0032, 8, { samples: 30 })
  const cord = merge([side(1), side(-1), smooth(at(new THREE.SphereGeometry(0.0088, 14, 10), 0, 1.52, 0.102, 0, 0, 0, [1.3, 0.9, 0.9]))])
  const M = (m) => new THREE.Matrix4().makeTranslation(0, m, 0), tilt = M(1.7).multiply(new THREE.Matrix4().makeRotationX(rad(7))).multiply(new THREE.Matrix4().makeRotationZ(rad(-2.2))).multiply(M(-1.75))
  return { straw: merge(layers).applyMatrix4(tilt), stitch: merge(stitch).applyMatrix4(tilt), frame: merge(frame).applyMatrix4(tilt), cord }
}

// ---------------------------------------------------------------- body, arms, garments
// Garments are draped on a straight body and then bent into the stance: weight on the left leg behind him, hips pushed
// over it and raised on that side, shoulders tilted the other way, upper back soft, neck forward.
const along_y = (t) => (y) => { let i = 0; while (i < t.length - 2 && y > t[i + 1][0]) i++; const [a, p] = t[i], [b, q] = t[i + 1]; return lerp(p, q, smoothstep(y, a, b)) }
const SHIFT = along_y([[0.08, 0], [0.92, 0.03], [1.05, 0.03], [1.42, 0.002]]), LEAN = along_y([[0.3, 0], [0.95, -0.03], [1.2, -0.012], [1.4, -0.006], [1.53, 0.028]]), ROLL = along_y([[0.55, 0], [0.98, 0.06], [1.2, 0], [1.42, -0.07], [1.56, 0]]), DIP = along_y([[0.7, 0], [1.0, 0.13], [1.2, 0]]), TWIST = along_y([[1.0, 0], [1.4, -0.1]])
const bend = (p) => { const { y } = p, a = TWIST(y), x = p.x * Math.cos(a) + p.z * Math.sin(a), z = p.z * Math.cos(a) - p.x * Math.sin(a); return p.set(x + SHIFT(y), y + x * ROLL(y) - z * DIP(y), z + LEAN(y)) }
const unbend = (q) => { const p = q.clone(); for (let i = 0; i < 12; i++) p.sub(bend(p.clone()).sub(q)); return p }
const FOOT = { l: V(0.185, 0, -0.17), r: V(-0.15, 0, 0.27) } // 0.55 m apart
const legs = [
  { a: [0.09, 0.92, 0], b: [0.175, 0.52, -0.02], r: 0.098 }, { a: [0.175, 0.52, -0.02], b: [0.185, 0.1, -0.205], r: 0.066 },
  { a: [-0.09, 0.92, 0], b: [-0.14, 0.53, 0.19], r: 0.098 }, { a: [-0.14, 0.53, 0.19], b: [-0.15, 0.1, 0.23], r: 0.066 },
]
const torso = [
  { a: [0, 1.12, 0.0], b: [0, 1.31, -0.004], r: 0.17, sx: 1.17, sz: 0.82 }, ...[-1, 1].map((s) => ({ a: [s * 0.03, 1.455, -0.014], b: [s * 0.178, 1.408, -0.012], r: 0.07 })), // shoulders slope from the neck
  { a: [0, 0.9, 0], b: [0, 1.0, 0], r: 0.142, sx: 1.08, sz: 0.86 }, { a: [0, 1.4, -0.01], b: [0, 1.52, -0.002], r: 0.07 },
]
// Swords through the sash: guard position, axis towards the hilt. The long scabbard is empty, its blade is in his hand.
const WORN = { short: { at: V(0.092, 1.03, 0.19), yaw: -0.35, pitch: -0.46 }, empty: { at: V(0.165, 0.965, 0.205), yaw: -0.35, pitch: -0.42 } }
const swordM = ({ at: p, yaw, pitch }) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0.12, 'YXZ')))
/** A red cord tied round the sash. */
function cords() {
  const e = 2 / 2.2, belt = tube(Array.from({ length: 73 }, (_, i) => { const th = (i / 72) * TAU, s = Math.sin(th), c = Math.cos(th); return V(0.2125 * Math.sign(s) * Math.abs(s) ** e, 1.017 + 0.006 * Math.sin(th + 0.6), 0.1815 * Math.sign(c) * Math.abs(c) ** e) }), 0.0042, 8, { closedEnds: false, samples: 220 })
  const knot = [[0.052, 1.012, 0.19], [0.064, 1.005, 0.187]].map((p, i) => smooth(at(new THREE.SphereGeometry(0.0095, 14, 10), ...p, 0, 0, 0.5 - i, [1.4, 0.9, 0.8])))
  return merge([belt, ...knot])
}
/** A fist at p: thumb towards `thumb`, wrist towards `arm`. The palm direction follows from those two. */
const fist = (p, thumb, arm, left) => {
  const x = thumb.clone().normalize().multiplyScalar(left ? -1 : 1), z = arm.clone().addScaledVector(x, -arm.dot(x)).normalize().negate(), y = V(0, 0, 0).crossVectors(z, x)
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p).scale(V(1.14, 1.14, 1.14)) // big hands
}
/** From shoulder to elbow and on to the wrist: his arms hang and swing in a little at the elbow. */
const SH = [1, -1].map((s) => bend(V(s * 0.2, 1.412, -0.01))), arm = (from, d, l) => from.clone().addScaledVector(V(...d).normalize(), l)
const EL_R = arm(SH[1], [-0.27, -0.93, -0.24], 0.295), BLADE = V(-0.36, -0.3, 0.88).normalize() // drawn katana: direction to the tip
const HOLD = arm(arm(EL_R, [-0.1, -0.95, 0.28], 0.25), [-0.09, -0.9, 0.4], 0.165) // middle of the grip
const DRAWN = new THREE.Matrix4().lookAt(V(0, 0, 0), BLADE, V(0, 1, 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)).setPosition(HOLD.clone().addScaledVector(BLADE, 0.062)) // edge down
const ROD = { L: 0.0175, R: 0.0145 }, SAYA = swordM(WORN.empty), REST = V(0, 0, -0.29).applyMatrix4(SAYA) // his left hand rests on the scabbard
const EL_L = (() => { const d = REST.clone().sub(SH[0]), l = d.length(), a = 0.295, b = 0.372, k = (a * a - b * b + l * l) / (2 * l), n = V(0.6, -0.1, -0.75); d.normalize(); return SH[0].clone().addScaledVector(d, k).addScaledVector(n.addScaledVector(d, -n.dot(d)).normalize(), Math.sqrt(a * a - k * k)) })()
const HAND_R = fist(HOLD, BLADE, EL_R.clone().sub(HOLD), false), HAND_L = fist(REST, V(0, 0, 1).transformDirection(SAYA), EL_L.clone().sub(REST), true)
const wristR = V(-0.022, 0.029, -0.15).applyMatrix4(HAND_R), wristL = V(0.022, 0.029, -0.15).applyMatrix4(HAND_L)
const ARMS = [{ s: 1, sh: SH[0], el: EL_L, wr: wristL }, { s: -1, sh: SH[1], el: EL_R, wr: wristR }]
/** The same arms on the straight body, for draping. */
const ARMS0 = ARMS.map(({ s, sh, el, wr }) => ({ s, sh: unbend(sh), el: unbend(el), wr: unbend(wr) }))
/** Joints of the moving parts in the modelled pose. The page poses them in src/world/rig.ts. */
export function buildJoints() {
  const out = { body: new THREE.Matrix4() }
  for (const [q, arm, H] of [['L', ARMS[0], HAND_L], ['R', ARMS[1], HAND_R]]) {
    const S = new THREE.Matrix4().setPosition(arm.sh), E = new THREE.Matrix4().setPosition(arm.el), p = V(0, 0, 0), r = new THREE.Quaternion(), k = V(1, 1, 1); H.decompose(p, r, k)
    const h = new THREE.Matrix4().compose(p, r, V(1, 1, 1)), hinge = (v) => h.clone().multiply(new THREE.Matrix4().setPosition(V(...v).multiply(k))), g = hinges(ROD[q], q === 'L')
    Object.assign(out, { [`${q}_upper`]: S, [`${q}_fore`]: E, [`${q}_upperH`]: S, [`${q}_foreH`]: E, [`${q}_hand`]: h, [`${q}_mid`]: hinge(g.mid), [`${q}_tip`]: hinge(g.tip), [`${q}_thumb`]: hinge(g.thumb) })
  }
  out.saya = SAYA; out.katana = DRAWN; return out
}
const side = (x) => (x > 0 ? ['L', ARMS[0]] : ['R', ARMS[1]])
/** Distance to the arm's axis, and metres past the elbow (negative on the upper arm). */
function along(p, { sh, el, wr }) {
  const seg = (a, b) => { const d = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(d) / d.lengthSq(), 0, 1); return [a.clone().addScaledVector(d, t).distanceTo(p), t * d.length()] }, [da, a] = seg(sh, el), [db, b] = seg(el, wr)
  return da < db ? [da, a - sh.distanceTo(el)] : [db, b]
}
/** Share of the torso at the top of an arm, so cloth stays joined at the shoulder when the arm lifts. */
const held = (u, { sh, el }, reach) => 1 - smoothstep(u + sh.distanceTo(el), 0, reach)
const armSkin = (x, y, z) => { const [q, arm] = side(x), [, u] = along(V(x, y, z), arm), f = smoothstep(u, -0.045, 0.045), b = held(u, arm, 0.05); return [[`${q}_fore`, f], [`${q}_upper`, (1 - f) * (1 - b)], ['body', b]] }
/** Cloth far from the arm keeps hanging straight down when the arm turns (the H joints), cloth on the arm turns with it. */
const sleeveSkin = (x, y, z) => { const [q, arm] = side(x), [d, u] = along(V(x, y, z), arm), f = smoothstep(u, -0.09, 0.09), h = smoothstep(d, 0.07, 0.15), b = held(u, arm, 0.12), k = 1 - b; return [['body', b], [`${q}_upper`, k * (1 - h) * (1 - f)], [`${q}_fore`, k * (1 - h) * f], [`${q}_upperH`, k * h * (1 - f)], [`${q}_foreH`, k * h * f]].filter(([, w]) => w > 0.001) }
/** The cloak gives way where it lies on an upper arm. */
const cloakSkin = (x, y, z) => { const [q, arm] = side(x), [d, u] = along(V(x, y, z), arm), w = 0.85 * (1 - smoothstep(d, 0.12, 0.26)) * smoothstep(u, -0.32, -0.06); return [[`${q}_upperH`, w], ['body', 1 - w]] }
const PALM = { L: [handWeights(ROD.L, true), HAND_L.clone().invert()], R: [handWeights(ROD.R, false), HAND_R.clone().invert()] }
const palmSkin = (x, y, z) => { const [q] = side(x), [f, inv] = PALM[q]; return f(V(x, y, z).applyMatrix4(inv).toArray()).map(([j, w]) => [`${q}_${j}`, w]) }
const only = (j) => () => [[j, 1]], tipSkin = (x) => [[`${side(x)[0]}_tip`, 1]]
const armCaps = ({ sh, el, wr }) => [{ a: sh.toArray(), b: el.toArray(), r: 0.06 }, { a: el.toArray(), b: wr.toArray(), r: 0.05 }]

/** Shortens each column by a fraction so the hem looks torn instead of cut. */
function fray(pos, nu, nv, cut) {
  const src = pos.slice()
  for (let i = 0; i < nu; i++) { const k = 1 - cut(i); for (let j = 1; j < nv; j++) { const f = j * k, a = Math.floor(f), t = f - a, b = Math.min(a + 1, nv - 1); for (let c = 0; c < 3; c++) pos[(j * nu + i) * 3 + c] = lerp(src[(a * nu + i) * 3 + c], src[(b * nu + i) * 3 + c], t) } }
}
function gridMesh(pos, nu, nv, su, sv, drop = null, open = false) {
  const p = [], uv = [], idx = [], W = nu + (open ? 0 : 1)
  for (let j = 0; j < nv; j++) for (let i = 0; i < W; i++) { const k = (j * nu + (i % nu)) * 3; p.push(pos[k], pos[k + 1], pos[k + 2]); uv.push((i / nu) * su, (j / (nv - 1)) * sv) }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = j * W + i, c = a + W, mid = (q) => (p[a * 3 + q] + p[(c + 1) * 3 + q]) / 2
    if (!drop || !drop(mid(0), mid(1), mid(2))) idx.push(a, c, a + 1, a + 1, c, c + 1)
  }
  return make(p, uv, idx)
}
/** Neighbour averaging hides solver noise without losing folds. */
function relax(pos, nu, nv, rounds = 1, k = 0.35) {
  for (let r = 0; r < rounds; r++) { const src = pos.slice(), id = (i, j) => (j * nu + ((i + nu) % nu)) * 3; for (let j = 1; j < nv - 1; j++) for (let i = 0; i < nu; i++) for (let c = 0; c < 3; c++) pos[id(i, j) + c] = lerp(src[id(i, j) + c], (src[id(i - 1, j) + c] + src[id(i + 1, j) + c] + src[id(i, j - 1) + c] + src[id(i, j + 1) + c]) / 4, k) }
}
/** Folds too fine for the simulation: moves each point of a tube or open sheet of cloth along its normal by depth(around, along). */
function crumple(pos, nu, nv, depth, open = false) {
  const src = pos.slice(), P = (i, j) => V(0, 0, 0).fromArray(src, (clamp(j, 0, nv - 1) * nu + (open ? clamp(i, 0, nu - 1) : (i + nu) % nu)) * 3)
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const n = V(0, 0, 0).crossVectors(P(i + 1, j).sub(P(i - 1, j)), P(i, j + 1).sub(P(i, j - 1))).normalize(); P(i, j).addScaledVector(n, depth(i / nu, j / (nv - 1))).toArray(pos, (j * nu + i) * 3) }
}
/** One family of sharp-bottomed folds, zero on average. */
const folds = (x) => 0.62 - Math.abs(Math.sin(x * Math.PI)) ** 0.7
const restFrom = (init, nu, scale) => (i, j, di, dj) => { const a = (j * nu + i) * 3, b = ((j + dj) * nu + ((i + di + nu) % nu)) * 3; return Math.hypot(init[a] - init[b], init[a + 1] - init[b + 1], init[a + 2] - init[b + 2]) * scale(i, j, di, dj) }

/** Steady wind with slow gusts, stronger the further cloth hangs below y0. */
const gust = (y0, a) => (x, y, z, s) => { const l = clamp((y0 - y) * 1.6, 0, 1) * a * (0.85 + 0.35 * Math.sin(s * 0.05 + x * 3 + y * 4) + 0.2 * Math.sin(s * 0.13 + z * 7)); return [WIND.x * l, 0.1 * l + 0.12 * l * Math.sin(s * 0.09 + x * 9), WIND.z * l] }
/** Two baggy trouser legs, bloused over the gaiters below the knee. */
const trousers = () => merge([1, -1].map((q) => {
  const nu = 140, nv = 72, pos = new Float64Array(nu * nv * 3), leg = legs.slice(q > 0 ? 0 : 2), knee = V(...leg[0].b), low = V(...leg[1].a).lerp(V(...leg[1].b), 0.42)
  const path = new THREE.CatmullRomCurve3([V(q * 0.088, 1.0, 0), V(q * 0.092, 0.88, 0.005), V(q * 0.125, 0.7, q > 0 ? 0 : 0.11), knee, low], false, 'centripetal')
  for (let j = 0; j < nv; j++) { const t = j / (nv - 1), c = path.getPointAt(t), k = smoothstep(t, 0, 0.4), end = smoothstep(t, 0.86, 1), rx = lerp(lerp(0.095, 0.12, k), 0.078, end), rz = lerp(lerp(0.14, 0.128, k), 0.078, end); for (let i = 0; i < nu; i++) { const a = (i / nu) * TAU, w = 1 + 0.07 * Math.sin(a * 9 + 2 * noise(t * 4, q)) * (1 - end) * k; V(c.x + rx * w * Math.sin(a), c.y, c.z + rz * w * Math.cos(a)).toArray(pos, (j * nu + i) * 3) } }
  simulate({ nu, nv, closed: true, pos, colliders: legs, steps: 190, iters: 16, bend: 0.09, selfEvery: 4, thickness: 0.007, pinned: (i, j) => j === 0 || j === nv - 1, rest: restFrom(pos.slice(), nu, (i, j, di, dj) => (dj ? 1.13 : 1.02)), wind: gust(1, 4) })
  relax(pos, nu, nv, 1)
  return gridMesh(pos, nu, nv, 1, 0.72)
}))
function kimono() {
  const nu = 220, nv = 64, pos = new Float64Array(nu * nv * 3)
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const t = j / (nv - 1), th = (i / nu) * TAU, k = (j * nu + i) * 3, s = Math.sin(th), c = Math.cos(th), e = 2 / 2.35, q = t < 0.24 ? t / 0.24 : (t - 0.24) / 0.76
    const [a, b, y] = t < 0.24 ? [lerp(0.09, 0.246, q ** 0.9), lerp(0.086, 0.142, q), 1.528 - 0.098 * q ** 1.25 - 0.012 * Math.max(0, c) * (1 - q)] : [lerp(0.246, 0.19, q) + 0.014 * Math.sin(q * 3), lerp(0.142, 0.146, q) + 0.022 * Math.sin(q * Math.PI), lerp(1.43, 0.975, q)]
    const w = 0.006 * fbm(s * 3 + 7, c * 3, t * 5, 3) * smoothstep(t, 0.1, 0.4)
    pos[k] = a * Math.sign(s) * Math.abs(s) ** e + s * w; pos[k + 1] = y; pos[k + 2] = b * Math.sign(c) * Math.abs(c) ** e + c * w
  }
  const rest = restFrom(pos.slice(), nu, (i, j) => (j > nv * 0.24 ? 1.05 : 1.01)) // extra cloth blouses over the sash
  for (let i = 0; i < nu; i++) { const k = ((nv - 1) * nu + i) * 3, l = Math.hypot(pos[k] / 0.174, pos[k + 2] / 0.134), z = 1 + 0.035 * Math.sin(i * 0.9); pos[k] *= z / l; pos[k + 2] *= z / l }
  simulate({ nu, nv, closed: true, pos, colliders: torso, steps: 170, iters: 14, bend: 0.05, selfEvery: 5, pinned: (i, j) => j === 0 || j === nv - 1, rest })
  relax(pos, nu, nv, 1)
  for (let k = 0; k < pos.length; k += 3) if (pos[k + 1] < 1.075) { // tuck the hem inside the sash
    const l = Math.hypot(pos[k] / 0.186, pos[k + 2] / 0.155), q = l > 1 ? lerp(1 / l, 1, smoothstep(pos[k + 1], 1.055, 1.075)) : 1
    pos[k] *= q; pos[k + 2] *= q; pos[k + 1] = Math.max(pos[k + 1], 0.985)
  }
  return { pos, nu, nv }
}
function sleeve(arm) {
  const nu = 96, nv = 88, pos = new Float64Array(nu * nv * 3), { s, sh, el, wr } = arm, end = el.clone().lerp(wr, 0.86)
  const path = new THREE.CatmullRomCurve3([sh.clone().add(V(-0.06 * s, -0.012, 0)), sh.clone().lerp(el, 0.5).add(V(0.012 * s, 0, 0)), el, el.clone().lerp(end, 0.55), end], false, 'centripetal'), L = path.getLength(), up = V(0, 1, 0), sky = new Float64Array(nu) // sky: how far each thread of the cuff faces up
  for (let j = 0; j < nv; j++) {
    const t = j / (nv - 1), c = path.getPointAt(t), d = path.getTangentAt(t); up.addScaledVector(d, -up.dot(d)).normalize() // carried along the arm: taken from the world at each ring, the tube would twist where the elbow folds back
    const side = V(0, 0, 0).crossVectors(d, up), level = Math.hypot(d.x, d.z), R = lerp(0.092, 0.116, smoothstep(t, 0, 0.34)) + lerp(-0.02, 0.03, level) * smoothstep(t, 0.4, 0.9) // a hanging arm fills its sleeve, a level one lets it sag
    for (let i = 0; i < nu; i++) { const a = (i / nu) * TAU, y = (Math.cos(a) * side.y + Math.sin(a) * up.y) / Math.hypot(side.y, up.y), drop = y < 0 ? 1 + 0.75 * (0.2 + 0.8 * level) * -y * smoothstep(t, 0.4, 0.95) : lerp(0.78, lerp(0.8, 0.5, y), smoothstep(t, 0.45, 0.95)); sky[i] = y; const p = c.clone().addScaledVector(side, Math.cos(a) * R * 0.8).addScaledVector(up, Math.sin(a) * R * drop); p.toArray(pos, (j * nu + i) * 3) }
  }
  simulate({
    nu, nv, closed: true, pos, colliders: [...ARMS0.flatMap(armCaps), ...torso], steps: 230, iters: 16, bend: 0.07, selfEvery: 3, thickness: 0.006,
    pinned: (i, j) => j === 0 || (j === nv - 1 && sky[i] > 0.9) || (j < nv * 0.6 && j % 6 === 0 && sky[i] > 0.985), // the crest rests on the arm: without friction there, weight and wind drag the cloth through it
    rest: restFrom(pos.slice(), nu, (i, j, di, dj) => (dj ? 1.2 : 1.03)), wind: gust(1.35, 2.2),
  })
  relax(pos, nu, nv, 1)
  const bendAt = sh.distanceTo(el) / L + 0.12 // folds gather where the elbow bends and run slantwise down the upper arm
  crumple(pos, nu, nv, (u, t) => { const a = u * TAU, wob = 0.7 * noise(t * 5, Math.cos(a) * 1.5 + s, Math.sin(a) * 1.5), gather = g2(t - bendAt, 0.13), long = smoothstep(t, 0.08, 0.2) * (1 - gather); return 0.012 * gather * folds(t * 9 + 0.35 * Math.sin(a) + wob) + 0.0085 * long * folds(t * 3.2 + (s * a * 2) / TAU + 1.4 * wob) + 0.003 * long * folds(t * 7 - (s * a * 3) / TAU + 2 * wob) })
  fray(pos, nu, nv, (i) => (sky[i] < 0.2 ? 0.03 * Math.abs(noise(i * 0.8, 2)) + 0.09 * Math.max(0, noise(i * 0.23, 6)) : 0))
  return gridMesh(pos, nu, nv, 0.75, L)
}
/** An open sheet hung round the back of the body from a ring, blown and torn. */
function sheet({ nu, nv, a0, H, w0, w1, start, blow, y0, colliders, torn, seed, creases = null }) {
  const pos = new Float64Array(nu * nv * 3), width = (t) => lerp(w0, w1, t ** 0.62)
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) start(j / (nv - 1), lerp(a0, TAU - a0, i / (nu - 1)), i).toArray(pos, (j * nu + i) * 3)
  simulate({
    nu, nv, closed: false, pos, steps: 260, iters: 16, bend: 0.07, selfEvery: 4, thickness: 0.009, pinned: (i, j) => j === 0, tether: (j) => 0.004 + (H * j) / (nv - 1), colliders,
    rest: (i, j, di, dj) => Math.hypot((width((j + dj / 2) / (nv - 1)) / nu) * di, (H / (nv - 1)) * dj), wind: gust(y0, blow),
  })
  for (let r = 0; r < 2; r++) { const q = pos.slice(); for (let j = 1; j < nv - 1; j++) for (let i = 1; i < nu - 1; i++) for (let c = 0; c < 3; c++) { const k = (j * nu + i) * 3 + c; pos[k] = lerp(q[k], (q[k - 3] + q[k + 3] + q[k - nu * 3] + q[k + nu * 3]) / 4, 0.35) } }
  if (creases) crumple(pos, nu, nv, creases, true)
  fray(pos, nu, nv, (i) => 0.42 * Math.exp(-((Math.min(i, nu - 1 - i) / (nu * 0.075)) ** 2)) * (0.7 + 0.5 * Math.abs(noise(i * 0.9, seed + 2))) + torn * (0.22 * Math.abs(noise(i * 0.63, seed)) + 0.9 * Math.max(0, noise(i * 0.1, seed + 4)) + 0.12 * Math.abs(Math.sin(i * 2.7))))
  const hem = Array.from({ length: nu }, (_, i) => V(0, 0, 0).fromArray(pos, ((nv - 1) * nu + i) * 3))
  return { mesh: gridMesh(pos, nu, nv, w1, H, null, true), hem }
}
const scabbards = () => [[WORN.empty, 0.735]].map(([w, L]) => { const M = swordM(w); return { a: unbend(V(0, 0, -0.06).applyMatrix4(M)).toArray(), b: unbend(V(0, -0.02, -L).applyMatrix4(M)).toArray(), r: 0.026 } })
const armsFat = () => ARMS0.flatMap(armCaps).map((c) => ({ ...c, r: c.r + 0.036 })), hips = { a: [0, 0.8, 0], b: [0, 1.0, 0], r: 0.178, sz: 0.88 }
const cloak = () => sheet({
  nu: 190, nv: 90, a0: 1.02, H: 0.86, w0: 0.5, w1: 2.4, blow: 9, y0: 1.42, torn: 0.24, seed: 5, colliders: [...torso, ...armsFat(), ...scabbards(), hips],
  start: (t, th, i) => { const over = Math.min(1, t / 0.3), fall = Math.max(0, (t - 0.3) / 0.7), w = 0.018 * Math.sin(th * 13 + 2 * noise(i * 0.05, 2)) * t; return V((lerp(0.104, 0.335, over) + 0.17 * fall + w) * Math.sin(th), 1.53 - 0.11 * over ** 1.6 - 0.6 * fall, (lerp(0.1, 0.225, over) + 0.17 * fall + w) * Math.cos(th) - 0.012) },
})
/** The skirt of the robe, from the sash to the shins. The wind lays it over both legs and opens it on the far side, so its loose edges stream away from him. */
const LEE = Math.atan2(WIND.x, WIND.z)
/** Pleats that fall from the sash, and the edge where his left front lies over the right one. */
const pleats = (u, t) => { const th = Math.atan2(Math.sin(lerp(0.12, TAU - 0.12, u) + LEE), Math.cos(lerp(0.12, TAU - 0.12, u) + LEE)), edge = th + 0.3 + 0.22 * t, wob = noise(u * 9, t * 2.2), k = smoothstep(t, 0.03, 0.3); return k * (0.0095 * folds(u * 15 + 0.9 * wob + 0.5 * t) + 0.0045 * folds(u * 37 + 1.6 * wob)) + 0.011 * smoothstep(edge, 0, 0.035) * (1 - smoothstep(edge, 0.1, 0.6)) }
const tails = () => sheet({
  creases: pleats,
  nu: 250, nv: 86, a0: 0.12, H: 0.8, w0: 1.06, w1: 2.5, blow: 7, y0: 0.98, torn: 0.34, seed: 12, colliders: [...legs.map((c) => ({ ...c, r: c.r + 0.042 })), hips, ...scabbards()],
  start: (t, turn, i) => { const th = turn + LEE, w = 0.02 * Math.sin(th * 15 + 2 * noise(i * 0.06, 6)) * Math.min(1, t * 3); return V((lerp(0.182, 0.42, t) + w) * Math.sin(th), 1.0 - 0.7 * t, (lerp(0.152, 0.47, t) + w) * Math.cos(th)) },
})
const forearms = () => merge(ARMS0.map(({ sh, el, wr }) => { // the whole arm in a wound undersleeve, from shoulder to wrist
  const g = tube([sh, sh.clone().lerp(el, 0.55), el, el.clone().lerp(wr, 0.5), wr.clone().lerp(el, -0.04)], (t) => (t < 0.55 ? lerp(0.066, 0.055, t / 0.55) : lerp(0.059, 0.036, smoothstep(t, 0.6, 1))), 28, { samples: 120 }), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) { const l = uv.getY(i), a = uv.getX(i) * TAU, d = 0.0016 * Math.abs(Math.sin(l * 105 + a * 0.5)) ** 0.5 + 0.0012 * fbm(l * 40, Math.cos(a), Math.sin(a), 3); p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d); uv.setX(i, uv.getX(i) * 0.2) }
  return smooth(g)
}))

/** Outer radius of the simulated body cloth at a yaw and height, so bands can lie on it. */
const torsoRadius = ({ pos, nu, nv }) => (th, y, off) => {
  let best = 0.05
  for (let k = 0; k < nu * nv; k++) { if (Math.abs(pos[k * 3 + 1] - y) > 0.012) continue; let d = Math.atan2(pos[k * 3], pos[k * 3 + 2]) - th; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.05) best = Math.max(best, Math.hypot(pos[k * 3], pos[k * 3 + 2])) }
  return best + off
}
function collarAndSash(kim) {
  const R = torsoRadius(kim)
  const band = (s, off) => { // s = +1 runs from his left shoulder to his right hip and lies on top, as a living person wears it
    const pts = [[0, 1.512, -0.096], [s * 0.062, 1.514, -0.072], [s * 0.097, 1.503, -0.012], [s * 0.092, 1.478, 0.055]].map((p) => V(...p))
    for (const [x, y] of [[s * 0.066, 1.425], [s * 0.046, 1.37], [s * 0.02, 1.31], [-s * 0.012, 1.24], [-s * 0.045, 1.16], [-s * 0.075, 1.08], [-s * 0.092, 1.02]]) { const th = Math.asin(clamp(x / 0.14, -0.9, 0.9)), r = R(th, y, lerp(-0.012, off, smoothstep(y, 1.04, 1.1))); pts.push(V(r * Math.sin(th), y, r * Math.cos(th))) }
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), w = 0.052
    return slab((u, v) => {
      const p = c.getPointAt(v), neck = smoothstep(p.y, 1.42, 1.5), out = V(p.x, 0.25 * smoothstep(p.y, 1.44, 1.5), p.z).normalize(), sd = V(0, 0, 0).crossVectors(out, c.getTangentAt(v)).normalize().multiplyScalar(s)
      const uu = s > 0 ? u : 1 - u, q = p.clone().addScaledVector(sd, uu * w * (1 - 0.35 * neck)).addScaledVector(out, 0.004 * Math.sin(u * Math.PI) + 0.006 * neck * (1 - uu) + 0.0016 * fbm(v * 14, u * 3, s, 3))
      return [q.x, q.y - neck * (uu - 0.5) * 0.02, q.z]
    }, 8, 70, 0.0036, w, c.getLength(), 60)
  }
  const wrap = (off, y, w, wr) => (u, v) => { const th = (u - 0.5) * TAU, e = 2 / 2.2, s = Math.sin(th), c = Math.cos(th), d = off + wr(th, v); return [(0.196 + d) * Math.sign(s) * Math.abs(s) ** e, y(th) + (0.5 - v) * w, (0.165 + d) * Math.sign(c) * Math.abs(c) ** e] }
  const obi = slab(wrap(0, (th) => 1.015 + 0.006 * Math.sin(th + 0.6), 0.094, (th, v) => 0.0035 * Math.sin(v * 19 + fbm(Math.sin(th) * 2, v * 3, Math.cos(th) * 2, 2) * 5) * (0.4 + 0.6 * Math.abs(noise(Math.sin(th) * 1.6, 7, Math.cos(th)))) + 0.003 * g2(Math.min(v, 1 - v), 0.06)), 160, 18, 0.004, 1.05, 0.094, 60)
  const tie = (yc, slope, off) => slab(wrap(off, (th) => yc + slope * Math.sin(th) * g2(th, 1.2), 0.021, (_, v) => 0.0012 * Math.sin(v * 9)), 120, 4, 0.003, 1.08, 0.021, 60)
  const knot = smooth(at(new THREE.SphereGeometry(0.017, 18, 12), 0.012, 0.998, 0.185, 0, 0, 0.3, [1.25, 1, 0.7]))
  return { collar: merge([band(1, 0.0165), band(-1, 0.0095)]), obi, ties: merge([tie(1.0, 0.022, 0.007), tie(0.998, -0.02, 0.0105), knot]) }
}
function scarf() {
  const turn = (y0, R0, seed, tilt) => surf((u, v) => { // loose turns round the neck
    const th = u * TAU, a = v * TAU, S = Math.sin(th), C = Math.cos(th), w = 0.034 + 0.01 * noise(S * 2 + seed, C * 2), h = 0.03 + 0.007 * noise(S * 2, C * 2 + seed), fold = 0.006 * fbm(S * 4 + seed, C * 4, a * 1.6 + S * 1.1, 4) + 0.0035 * Math.sin(a * 5 + th * 3 + seed)
    const R = R0 + (w * 0.5 + fold) * Math.cos(a); return [R * S * 1.04, y0 + (h + fold) * Math.sin(a) + tilt * C + 0.007 * Math.sin(th * 2 + seed), R * C * 0.98 + 0.004]
  }, 120, 34, 0.6, 0.2)
  return merge([turn(1.52, 0.088, 4.4, -0.008), turn(1.497, 0.1, 2.3, -0.013), turn(1.47, 0.116, 6.1, -0.021)])
}

// ---------------------------------------------------------------- swords
/** Hilt along +Z, scabbard along -Z, edge up, origin at the guard. */
/** kind: 'worn' (complete), 'empty' (scabbard only) or 'drawn' (hilt and bare blade). */
function sword(L, kind = 'worn') {
  const out = {}, HL = L > 0.6 ? 0.255 : 0.15, curveY = (z) => -0.022 * (L / 0.72) * (z / L) ** 2
  const saya = surf((u, v) => { const a = u * TAU, z = -0.012 - L * v, end = v > 0.985 ? Math.sqrt(Math.max(0, 1 - ((v - 0.985) / 0.015) ** 2)) : 1; return [lerp(0.0145, 0.0118, v) * end * Math.cos(a), curveY(z) + lerp(0.0215, 0.0165, v) * end * Math.sin(a), z] }, 28, 60, 0.11, L, true)
  out.lacquer = merge([crease(saya, 60), at(box(0.012, 0.018, 0.03, 0.004), 0.019, curveY(-0.16), -0.16)])
  const band = (z0, z1, k) => surf((u, v) => { const a = u * TAU, z = lerp(z0, z1, v), b = k * (1 + 0.06 * Math.sin(v * Math.PI)); return [0.0148 * b * Math.cos(a), curveY(z) + 0.0218 * b * Math.sin(a), z] }, 28, 6, 0.1, Math.abs(z1 - z0), z1 < z0)
  if (kind === 'drawn') { // shinogi section: back, ridge, temper line, edge. Edge at +y here; the whole sword is turned over in the hand.
    const n = 110, row = (v) => { const tip = clamp((v - 0.955) / 0.045, 0, 1), w = lerp(0.031, 0.021, v) * Math.sqrt(1 - tip ** 1.8), z = -0.004 - L * v, back = curveY(z) - lerp(0.0155, 0.0105, v) + 0.004 * tip; return { z, w, back, h: 0.36 + 0.05 * Math.sin(v * 90) + 0.05 * noise(v * 34, 2) } }
    const half = (q, cols, thick) => surf((u, v) => { const o = row(v), k = cols(u, o); return [q * thick(k, v), o.back + o.w * k, o.z] }, 5, n, 0.03, L, q > 0)
    const th = (k, v) => lerp(0.0036, 0.0024, v) * (k < 0.32 ? lerp(0.82, 1, k / 0.32) : 1 - (k - 0.32) / 0.68)
    out.steel = merge([-1, 1].flatMap((q) => [crease(half(q, (u, o) => u * (1 - o.h), th), 20)]).concat([surf((u, v) => { const o = row(v); return [(u - 0.5) * 2 * 0.82 * lerp(0.0036, 0.0024, v), o.back - 0.0012 * (1 - Math.abs(u - 0.5) * 2), o.z] }, 2, n, 1, 1, true)]))
    out.steelEdge = merge([-1, 1].map((q) => half(q, (u, o) => lerp(1 - o.h, 1, u), th)))
    delete out.lacquer
  }
  if (kind === 'empty') { out.iron = band(-0.0125, -0.0118, 0.97); out.gold = band(-0.021, -0.012, 1.03) } else {
  const s = new THREE.Shape(); for (let i = 0; i <= 96; i++) { const a = (i / 96) * TAU, R = 0.037 * (1 + 0.035 * Math.cos(a * 4)); i ? s.lineTo(R * Math.cos(a), R * 1.05 * Math.sin(a)) : s.moveTo(R, 0) } // iron guard with two openings
  for (const q of [-1, 1]) { const h = new THREE.Path(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, x = q * 0.0245 + 0.0048 * Math.cos(a), y = 0.0125 * Math.sin(a); i ? h.lineTo(x, y) : h.moveTo(x, y) } s.holes.push(h) }
  const guard = new THREE.ExtrudeGeometry(s, { depth: 0.0034, bevelEnabled: true, bevelThickness: 0.0009, bevelSize: 0.0009, bevelSegments: 2 }); guard.translate(0, 0, 0.001)
  out.iron = merge([BGU.mergeVertices(BGU.toCreasedNormals(guard, rad(40)), 1e-5), band(0.0055, 0.0185, 1.03), band(HL - 0.012, HL + 0.004, 1.05), smooth(at(new THREE.SphereGeometry(0.0148, 20, 12), 0, 0, HL + 0.003, 0, 0, 0, [1.03, 1.52, 0.35]))])
  out.gold = merge([band(-0.0125, 0.0008, 0.9), band(-0.021, -0.012, 1.03), ...[0.085, 0.15].map((z, i) => smooth(at(new THREE.SphereGeometry(0.004, 10, 8), i % 2 ? 0.0135 : -0.0135, 0, z, 0, 0, 0, [0.7, 1, 2.6])))])
  out.rayskin = surf((u, v) => { const a = u * TAU, w = 1 - 0.09 * Math.sin(v * Math.PI); return [0.0125 * w * Math.cos(a), 0.0185 * w * Math.sin(a), lerp(0.016, HL - 0.008, v)] }, 24, 30, 0.1, HL)
  const wraps = [], turns = HL / 0.034 // two flat cords in opposite helices leave the diamond windows
  for (const dir of [1, -1]) for (const ph of [0, Math.PI]) {
    const n = Math.round(turns * 30), pos = [], uv = [], idx = []
    for (let i = 0; i <= n; i++) {
      const t = i / n, z = lerp(0.02, HL - 0.012, t), a = dir * t * turns * Math.PI + ph, w = 1 - 0.09 * Math.sin(t * Math.PI)
      for (let k = 0; k <= 4; k++) { const lift = 0.0024 * (1 - (k / 2 - 1) ** 2) + 0.0009 * (dir > 0 ? Math.cos(a) ** 2 : Math.sin(a) ** 2); pos.push((0.0129 + lift) * w * Math.cos(a), (0.0189 + lift) * w * Math.sin(a), z + (k / 4 - 0.5) * 0.0112); uv.push(k / 4, t * turns * 2.2) }
      if (i) for (let k = 0; k < 4; k++) { const b = (i - 1) * 5 + k, c = b + 5; dir > 0 ? idx.push(b, c, b + 1, b + 1, c, c + 1) : idx.push(b, b + 1, c, b + 1, c + 1, c) }
    }
    wraps.push(make(pos, uv, idx))
  }
  out.ito = merge(wraps)
  }
  if (kind === 'drawn') return out
  const z0 = -0.16, coil = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU * 3.2; return V(0.0165 * Math.cos(a), curveY(z0) + 0.024 * Math.sin(a), z0 - 0.02 - 0.0075 * (a / TAU)) })
  out.redCord = tube(coil, 0.0032, 7, { samples: 150 })
  return out
}
const shins = () => merge(legs.filter((_, i) => i % 2).map(({ a, b }) => { // cloth gaiters, wound and tied
  const A = V(...a), B = V(...b), g = tube([B.clone().add(V(0, -0.035, 0)), B, B.clone().lerp(A, 0.5), A], (t) => lerp(0.05, 0.078, smoothstep(t, 0.1, 0.8)), 30, { samples: 90 }), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) { const l = uv.getY(i), an = uv.getX(i) * TAU, d = 0.0028 * Math.abs(Math.sin(l * 62 + an * 0.5)) ** 0.5 + 0.002 * fbm(l * 30, Math.cos(an), Math.sin(an), 3); p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d); uv.setX(i, uv.getX(i) * 0.3) }
  return smooth(g)
}))
function feet() {
  const foot = ({ x, z }, yaw) => {
    const tabi = surf((u, t) => { // sock with a split toe
      const a = u * TAU, w = 0.034 + 0.012 * g2(t - 0.72, 0.18) - 0.006 * g2(t - 0.3, 0.15), h = lerp(0.075, 0.03, smoothstep(t, 0.2, 0.85)), cp = Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(t - 0.5) - 0.4) / 0.1) ** 2)), split = t > 0.82 ? 1 - 0.35 * g2(Math.cos(a) * w - 0.012, 0.004) * Math.max(0, Math.sin(a)) : 1
      return [Math.cos(a) * w * cp, 0.02 + (Math.sin(a) * 0.5 + 0.5) * h * cp * split, lerp(-0.085, 0.165, t)]
    }, 28, 34, 0.25, 0.27)
    const sole = slab((u, t) => { const cp = Math.sqrt(Math.max(0.05, 1 - Math.max(0, (Math.abs(t - 0.5) - 0.38) / 0.12) ** 2)); return [(u - 0.5) * 2 * (0.045 + 0.007 * g2(t - 0.3, 0.2)) * cp, 0.019 + 0.0022 * Math.abs(Math.sin(t * 60)) + 0.001 * Math.sin(u * 40), lerp(0.18, -0.098, t)] }, 14, 60, 0.018, 0.1, 0.28)
    const strap = (za, zb) => tube([V(-0.05, 0.02, za), V(-0.034, 0.06, lerp(za, zb, 0.5)), V(0, 0.078, zb), V(0.034, 0.06, lerp(za, zb, 0.5)), V(0.05, 0.02, za)], 0.005, 7, { samples: 24 }), m = new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(yaw)).scale(V(1.13, 1.1, 1.1))
    return { tabi: tabi.applyMatrix4(m), straw: merge([sole, strap(0.02, 0.055), strap(-0.03, -0.012), tube([V(0.012, 0.02, 0.13), V(0.008, 0.055, 0.1), V(0, 0.075, 0.055)], 0.0048, 7, { samples: 12 })]).applyMatrix4(m) }
  }
  const l = foot(FOOT.l, 0.75), r = foot(FOOT.r, -0.12)
  return { tabi: merge([l.tabi, r.tabi]), straw: merge([l.straw, r.straw]) }
}
/** Loose hair: a few strands under the hat, and a rough tail down the back. */
function hair() {
  const r = rng(21), list = []
  for (let k = 0; k < 120; k++) { const s = k % 5 === 0 ? -1 : 1, th = s * lerp(0.62, 1.05, r()), len = lerp(0.05, 0.15, r()), w = r() * 6, pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(V(...onHead(th + s * 0.1 * t + 0.03 * Math.sin(w + t * 4) * t, 1.752 - len * t, 0.004 + 0.012 * t))) } list.push(ribbon(pts, 0.00055, V(Math.sin(th), 0, Math.cos(th)), 8)) }
  for (let k = 0; k < 520; k++) {
    const a = r() * TAU, q = Math.sqrt(r()), len = lerp(0.24, 0.46, r()), ox = Math.cos(a) * q * 0.012, oz = Math.sin(a) * q * 0.01, sp = lerp(0.6, 3.4, r()), w = r() * 6, pts = []
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V(ox * (1 + sp * t) + 0.012 * Math.sin(w + t * 5) * t + 0.03 * t * t, 1.69 - len * t + 0.012 * Math.sin(t * 3), -0.112 + oz * (1 + sp * t) - 0.05 * Math.sin(t * 2.2) + 0.008 * Math.cos(w + t * 4) * t)) }
    list.push(ribbon(pts, 0.0021, V(Math.cos(a) * 0.6, 0.1, -1).normalize(), 9))
  }
  return merge(list)
}

// ---------------------------------------------------------------- the yokai head
function oni() {
  const shape = (th, y) => {
    let R = Math.max(headR(th, y, 0), 0.045) + 0.013
    const x = R * Math.sin(th), ax = Math.abs(x), brow = y - (1.672 + ax * 0.72 - ax * ax * 4.2)
    R += 0.02 * g2(brow, 0.0085) * smoothstep(ax, 0.002, 0.014) * (1 - smoothstep(ax, 0.055, 0.075)) + 0.004 * Math.sin(brow * 520) * g2(brow - 0.018, 0.012) // angry brow, furrows
    R -= 0.011 * g2(y - 1.662, 0.011) * g2(ax - 0.032, 0.014)
    R += lerp(0.03, 0.006, smoothstep(y, 1.622, 1.675)) * smoothstep(y, 1.6, 1.615) * (1 - smoothstep(y, 1.665, 1.69)) * g2(x, lerp(0.0125, 0.007, smoothstep(y, 1.62, 1.66)))
    R += 0.013 * g2(y - 1.616, 0.008) * g2(ax - 0.0155, 0.007) + 0.015 * g2(y - 1.627, 0.014) * g2(ax - 0.048, 0.013) // nostrils, cheeks
    const m = Math.hypot(x / 0.047, (y - 1.572 - 0.012 * (x / 0.04) ** 2) / 0.021)
    return R + 0.009 * g2(m - 1.18, 0.16) + 0.0028 * Math.sin(m * 22) * g2(m - 1.75, 0.3) + 0.014 * g2(y - 1.533, 0.012) * g2(x, 0.02) // lips, grooves, chin
  }
  const nu = 150, nv = 130, pos = [], uv = [], idx = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const th = lerp(-1.72, 1.72, i / nu), y = lerp(1.775, 1.522, j / nv), R = shape(th, y); pos.push(R * Math.sin(th), y, R * Math.cos(th)); uv.push(th * 0.09, y) }
  // Eyes and mouth: value < 1 is inside. Vertices just inside are pushed to the rim so the edge is clean.
  const holes = [-1, 1].map((q) => [q * 0.0335, 1.6605, (x, y) => Math.hypot((q * x - 0.0335) / 0.0175, (y - 1.6605 - (q * x - 0.0335) * 0.42) / 0.0088)]).concat([[0, 1.572, (x, y) => Math.hypot(x / 0.043, (y - 1.572 - 0.012 * (x / 0.04) ** 2) / 0.0165)]])
  for (let i = 0; i < pos.length; i += 3) for (const [cx, cy, f] of holes) {
    const e = f(pos[i], pos[i + 1]); if (e >= 1 || e < 0.7) continue
    const x = cx + (pos[i] - cx) / e, y = cy + (pos[i + 1] - cy) / e, z = pos[i + 2], th = Math.atan2(x, z); pos[i] = x; pos[i + 1] = y; pos[i + 2] = shape(th, y) * Math.cos(th)
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1, x = (pos[a * 3] + pos[(c + 1) * 3]) / 2, y = (pos[a * 3 + 1] + pos[(c + 1) * 3 + 1]) / 2; if (!holes.some(([, , f]) => f(x, y) < 0.97)) idx.push(a, c, a + 1, a + 1, c, c + 1) }
  const inner = surf((u, v) => { const th = lerp(-1.72, 1.72, u), y = lerp(1.775, 1.512, v), R = Math.max(headR(th, y, 0), 0.04) + 0.001; return [R * Math.sin(th), y, R * Math.cos(th)] }, 40, 40, 1, 1, true)
  const teeth = [], horns = [], rings = []
  for (const row of [1, -1]) for (let k = -4; k <= 4; k++) { const x = k * 0.0085, y = 1.572 + row * 0.0105 + 0.012 * (x / 0.04) ** 2, th = Math.asin(x / 0.1); teeth.push(at(box(0.0076, 0.0125, 0.007, 0.002), x, y, shape(th, y) * Math.cos(th) - 0.0085, 0, th * 0.9)) }
  for (const s of [-1, 1]) {
    for (const up of [1, -1]) { const x = s * (up > 0 ? 0.03 : 0.0245), th = Math.asin(x / 0.1), z = shape(th, 1.572) * Math.cos(th) - 0.004, y0 = 1.572 - up * 0.012; teeth.push(tube([V(x, y0, z), V(x + s * 0.004, y0 + up * 0.016, z + 0.009), V(x + s * 0.003, y0 + up * (up > 0 ? 0.043 : 0.03), z + 0.008)], (t) => 0.0058 * (1 - t) ** 0.7 + 0.0004, 10, { samples: 14 })) }
    const g = tube([V(s * 0.036, 1.735, 0.083), V(s * 0.062, 1.79, 0.112), V(s * 0.112, 1.87, 0.113), V(s * 0.142, 1.975, 0.075), V(s * 0.126, 2.085, 0.02), V(s * 0.086, 2.165, -0.022)], (t) => 0.0235 * (1 - t) ** 0.72 + 0.0008, 22, { samples: 90 }), p = g.attributes.position, n = g.attributes.normal, q = g.attributes.uv
    for (let i = 0; i < p.count; i++) { const l = q.getY(i), d = (0.0011 * Math.sin(l * 420) + 0.0012 * fbm(l * 60, q.getX(i) * 6, 1, 3)) * (1 - smoothstep(l, 0.22, 0.4)); p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d) }
    horns.push(smooth(g))
    const d = V(s * 0.42, 0.76, 0.48).normalize(), e = V(0, 0, 0).crossVectors(d, V(0, 0, 1)).normalize(), f = V(0, 0, 0).crossVectors(d, e)
    rings.push(tube(Array.from({ length: 25 }, (_, i) => V(s * 0.0375, 1.739, 0.085).addScaledVector(e, 0.026 * Math.cos((i / 24) * TAU)).addScaledVector(f, 0.026 * Math.sin((i / 24) * TAU))), 0.0036, 8, { closedEnds: false, samples: 60 }))
  }
  const r = rng(33), mane = [] // white yak hair over the crown and past the shoulders
  for (let k = 0; k < 2600; k++) {
    const th = lerp(0.95, TAU - 0.95, r()), y0 = lerp(1.7, 1.79, r()), R0 = Math.max(headR(th, Math.min(y0, 1.768), 0), 0.02) + 0.012, s = Math.sin(th), c = Math.cos(th), len = lerp(0.3, 0.72, r() ** 0.8), puff = lerp(0.03, 0.095, r()), w = r() * 6, top = y0 + 0.045 * (1 - clamp(R0 / 0.11, 0, 1)), pts = [V(R0 * s, top, R0 * c)]
    for (let i = 1; i <= 7; i++) { const t = i / 7, o = R0 + puff * Math.sin(Math.min(1, t * 1.9) * 1.57) + 0.05 * smoothstep(t, 0.3, 0.7); pts.push(V(o * s * 1.05 + 0.018 * Math.sin(w + t * 7) * t, top + 0.012 * Math.sin(t * 3.1) * (1 - t) - len * t ** 1.25, o * c * 0.92 + 0.018 * Math.cos(w * 2 + t * 6) * t)) }
    mane.push(ribbon(pts, lerp(0.0016, 0.0034, r()), V(s, 0.25, c).normalize(), 10))
  }
  for (let k = 0; k < 420; k++) { const th = (r() - 0.5) * 1.9, len = lerp(0.03, 0.075, r()), w = r() * 6, pts = []; for (let i = 0; i <= 4; i++) { const t = i / 4, y = 1.782 - len * t, R = headR(th, Math.min(y, 1.766), 0) + 0.03 + 0.016 * Math.sin(t * 2.6), a = th + 0.05 * Math.sin(w + t * 3); pts.push(V(R * Math.sin(a), y, R * Math.cos(a))) } mane.push(ribbon(pts, 0.0024, V(Math.sin(th), 0.3, Math.cos(th)).normalize(), 6)) }
  return { mask: make(pos, uv, idx), inner, teeth: merge([...teeth, ...rings]), horns: merge(horns), mane: merge(mane) }
}

// ---------------------------------------------------------------- assemble
export function buildRonin() {
  console.time('cloth'); const kim = kimono(), hak = trousers(), sleeves = ARMS0.map(sleeve); console.timeEnd('cloth')
  const sash = collarAndSash(kim), k = kasa(), ft = feet(), o = oni()
  const hands = [hand(ROD.R, false, HAND_R), hand(ROD.L, true, HAND_L)], clk = cloak(), tl = tails(), r = rng(91)
  const kimMesh = gridMesh(kim.pos, kim.nu, kim.nv, 1.05, 0.62, (x, y, z) => z > 0.02 && y > 1.27 && Math.abs(x) < clamp((y - 1.27) / 0.2, 0, 1) * 0.108) // open between the collars
  const under = surf((u, v) => { const th = (u - 0.5) * 1.7, y = lerp(1.5, 1.24, v), R = lerp(0.064, 0.108, smoothstep(1.5 - y, 0, 0.09)); return [R * 1.15 * Math.sin(th), y, R * Math.cos(th) + 0.004 + 0.002 * fbm(th * 4, v * 6, 2, 3)] }, 40, 24, 0.3, 0.26, true)
  const parts = [], put = (name, material, geometry, extra = {}) => parts.push({ name, material, geometry, ...extra }), hang = (y1, len, k2 = 1) => ({ sway: (x, y) => k2 * clamp((y1 - y) / len, 0, 1) })
  put('head_wraps', 'blackCloth', clothMask())
  put('head_kasa', 'straw', k.straw); put('head_stitch', 'twine', k.stitch, { noOcclude: true }); put('head_frame', 'bamboo', k.frame); put('head_cord', 'redCord', k.cord)
  put('head_hair', 'hair', hair(), { noOcclude: true, ...hang(1.62, 0.35) })
  put('oni_mask', 'oniLacquer', o.mask); put('oni_inner', 'blackCloth', o.inner); put('oni_teeth', 'gold', o.teeth); put('oni_horns', 'horn', o.horns); put('oni_mane', 'mane', o.mane, { noOcclude: true, ...hang(1.7, 0.6) })
  put('body_scarf', 'scarf', scarf()); const cloakSway = hang(1.3, 0.62, 1.1), robeSway = hang(0.9, 0.55, 1.1); put('body_cloak', 'cloak', clk.mesh, { ...cloakSway, skin: cloakSkin }); put('body_robe', 'cloak', tl.mesh, robeSway)
  put('body_under', 'blackCloth', under); put('body_kimono', 'kimono', kimMesh); sleeves.forEach((g, i) => put(`body_sleeve_${i}`, 'kimono', g, { ...hang(1.08, 0.25, 0.5), skin: sleeveSkin }))
  put('body_forearms', 'blackCloth', forearms(), { skin: armSkin }); put('body_hands', 'handSkin', merge(hands.map((h) => h.skin)), { skin: palmSkin }); put('body_fingers', 'handSkin', merge(hands.map((h) => h.tips)), { skin: tipSkin }); put('body_handwraps', 'blackCloth', merge(hands.map((h) => h.wrap)), { skin: palmSkin }); put('body_nails', 'nail', merge(hands.map((h) => h.nails)), { noOcclude: true, skin: tipSkin })
  put('body_collar', 'collar', sash.collar); put('body_obi', 'obi', sash.obi); put('body_ties', 'blackCloth', sash.ties); put('body_cords', 'redCord', cords()); put('body_hakama', 'hakama', hak, { sway: (x, y) => 0.35 * g2(y - 0.62, 0.2) })
  put('body_tabi', 'blackCloth', ft.tabi); put('body_shins', 'blackCloth', shins()); put('body_waraji', 'straw', ft.straw)
  for (const [tag, L, kind, M, joint] of [['short', 0.44, 'worn', swordM(WORN.short)], ['saya', 0.735, 'empty', SAYA, 'saya'], ['katana', 0.735, 'drawn', DRAWN, 'katana']]) for (const [mat, g] of Object.entries(sword(L, kind))) put(`body_${tag}_${mat}`, mat, g.applyMatrix4(M), joint ? { skin: only(joint) } : {})

  // Everything that hangs loose is only listed here: the page moves it in the wind (src/world/strands.ts).
  const ties = [], tie = (on, kind, p, len, wide, lift, x = {}) => ties.push({ on, kind, p: p.toArray().map((q) => +q.toFixed(4)), len: +len.toFixed(3), wide: +wide.toFixed(4), lift, seed: +(r() * 6.2).toFixed(2), ...x })
  for (const [hem, sway, every] of [[clk.hem, cloakSway.sway, 13], [tl.hem, robeSway.sway, 11]]) hem.forEach((h, i) => { if (i % every !== 5) return; const p = bend(h.clone().addScaledVector(WIND, -0.03)), high = clamp((p.y - 0.12) / 0.4, 0.3, 1); tie('body', 'cloak', p, lerp(0.16, 0.62, r() ** 1.5) * high, lerp(0.022, 0.06, r()) * (0.4 + 0.6 * high), +lerp(1.7, 3, r()).toFixed(2), { loose: +sway(p.x, p.y).toFixed(3), curl: +lerp(0.5, 1.2, r()).toFixed(2) }) })
  for (const [x, y, z, len, wide, lift] of [[0.02, 1.49, -0.1, 1.05, 0.13, 3.4], [0.04, 1.46, -0.12, 0.8, 0.1, 2.6], [0.02, 1.51, -0.1, 1.2, 0.035, 3], [0.02, 1.49, -0.1, 0.95, 0.028, 2.4]]) tie('body', 'scarf', bend(V(x, y, z)), len, wide, lift)
  for (let i = 0; i < 5; i++) tie('head', 'scarf', V(0.03 - 0.015 * i, 1.7 - 0.012 * i, -0.115), lerp(0.5, 1, r()), lerp(0.012, 0.03, r()), 2.6)
  for (const q of [-1, 1]) { tie('head', 'scarf', V(q * 0.016, 1.648, -0.12), 0.3, 0.034, 1.8); tie('head', 'redCord', V(q * 0.004, 1.518, 0.103), 0.2 + 0.03 * q, 0.003, 1); tie('body', 'scarf', bend(V(0.012 + q * 0.01, 0.99, 0.196)), 0.27 + 0.03 * q, 0.02, 1.2) }
  tie('body', 'redCord', bend(V(0.056, 1.008, 0.198)), 0.42, 0.0042, 0.8); tie('body', 'redCord', bend(V(0.064, 1.003, 0.195)), 0.32, 0.0042, 0.9)
  for (const [on, M, L] of [['body', swordM(WORN.short), 0.44], ['saya', SAYA, 0.735]]) for (const q of [0, 1]) tie(on, 'redCord', V(0.0185, -0.022 * (L / 0.72) * (0.16 / L) ** 2 - 0.012, -0.16 - 0.012 * q).applyMatrix4(M), 0.2 + 0.05 * q, 0.0031, 0.9)
  for (const p of parts) if (/^body_(?!hand|finger|nail|short|saya|katana)/.test(p.name)) { const P = p.geometry.attributes.position, q = V(0, 0, 0); for (let i = 0; i < P.count; i++) { bend(q.fromBufferAttribute(P, i)); P.setXYZ(i, q.x, q.y, q.z) } }
  if (process.env.TRIS) for (const p of parts) console.log(p.name.padEnd(22), p.geometry.index.count / 3)
  console.time('ao')
  const is = (p) => (q) => q.name.startsWith(p), body = parts.filter(is('body_')), head = parts.filter(is('head_')), on = parts.filter(is('oni_'))
  bakeAO(parts, { rays: +(process.env.RAYS ?? 48), dist: 0.5, floor: 0, groups: (p) => (is('oni_')(p) ? [...on, ...body] : [...head, ...body]) })
  console.timeEnd('ao')
  for (const p of parts) { // COLOR_0: red = occlusion, green = dust, blue = sway weight
    const P = p.geometry.attributes.position, C = p.geometry.attributes.color
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); C.setY(i, clamp((1 - smoothstep(y, 0.02, 0.5)) * (0.6 + 0.45 * fbm(x * 9, y * 9, z * 9, 4) * 2), 0, 1)); C.setZ(i, p.sway ? p.sway(x, y, z) : 0) }
  }
  return { parts, joints: buildJoints(), ties }
}
