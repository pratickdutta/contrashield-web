import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng } from './scenery'

// A laced armour (gusoku) set up for display: seated on its chest, sleeves on the thighs, shin guards in front.
// How the pieces join was checked against open-access photographs of gusoku in The Met (objects 22020, 24975 and 894753).
const { lerp, clamp, smoothstep: ss } = THREE.MathUtils, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2
type Geo = THREE.BufferGeometry
type At = (u: number, v: number) => THREE.Vector3
/** One hanging panel of laced scales: a point on it for u across (0 to 1) and v down (metres). */
interface Panel { rows: number; at: At; stitched?: boolean; bare?: boolean }
const ROW = 0.05, PITCH = 0.0125, RED = '#a4170c', BONE = '#d6c9b2'

const ring = (a: number, b: number, th: number, y: number) => V(a * Math.sin(th), y, b * Math.cos(th))
const away = (th: number, d: number) => V(Math.sin(th) * d, 0, Math.cos(th) * d)
/** A closed or open grid surface from a function of u and v, both 0 to 1. */
function surface(f: At, nu: number, nv: number) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < P.count; i++) { const q = f(uv.getX(i), 1 - uv.getY(i)); P.setXYZ(i, q.x, q.y, q.z) }
  g.computeVertexNormals(); return g
}
const line = (pts: THREE.Vector3[], r: number, seg = pts.length * 6, sides = 7, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, sides, closed)
const along = (n: number, f: (k: number) => THREE.Vector3) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
/** Flat plate with a real edge. */
const plate = (pts: [number, number][], depth: number) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: true, bevelSize: 0.0014, bevelThickness: 0.0014, bevelSegments: 2 })
const merge = (list: Geo[]) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q }))!
const frame = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, at: THREE.Vector3) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(at)

/** Many copies of one small part, each with its own tone. */
function copies(g: Geo, m: THREE.Material, list: THREE.Matrix4[], tones?: THREE.Color[]) {
  const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => { im.setMatrixAt(i, q); if (tones) im.setColorAt(i, tones[i]) }); return im
}

/** Every scale and every cord is a real piece: lacquered scales in rows, hung from each other by silk. The lowest row is cross-stitched. */
function laced(panels: Panel[], mats: { scale: THREE.Material; silk: THREE.Material; rim: THREE.Material }) {
  const scales: THREE.Matrix4[] = [], cords: THREE.Matrix4[] = [], tones: THREE.Color[] = [], knots: THREE.Matrix4[] = [], rims: Geo[] = [], r = rng(3)
  for (const p of panels) for (let j = 0; j < p.rows; j++) {
    const v = j * ROW, edge = along(48, (k) => p.at(k, v + 0.03)), length = edge.reduce((s, q, i) => (i ? s + q.distanceTo(edge[i - 1]) : 0), 0), n = Math.max(3, Math.round(length / PITCH)), last = j === p.rows - 1
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, a = p.at(u, v), b = p.at(u, v + ROW * 1.35), side = p.at(Math.min(1, u + 0.01), v).sub(p.at(Math.max(0, u - 0.01), v)).normalize(), down = b.sub(a).normalize(), out = V(0, 0, 0).crossVectors(down, side).normalize()
      const lean = down.clone().addScaledVector(out, 0.1 + 0.02 * r()).normalize(), face = V(0, 0, 0).crossVectors(lean, side).normalize(), at = (x: number, y: number, z: number) => a.clone().addScaledVector(side, x).addScaledVector(lean, y).addScaledVector(out, z), up = lean.clone().negate()
      scales.push(frame(side, up, face, at(0, 0.034, 0.002 + 0.0008 * (i % 2))))
      if (!last || !p.stitched) for (const s of [-0.0031, 0.0031]) { cords.push(frame(side, up, face, at(s, 0.036, 0.0062))); tones.push(new THREE.Color(RED).multiplyScalar(lerp(0.72, 1.12, r()))) }
      else for (const y of [0.026, 0.046]) for (const s of [-1, 1]) knots.push(frame(side.clone().addScaledVector(up, s * 0.8).normalize(), up.clone().addScaledVector(side, -s * 0.8).normalize(), face, at(0, y, 0.0062 + 0.0006 * s)))
    }
    if (j === 0 && !p.bare) rims.push(line(along(24, (k) => p.at(k, 0.002)), 0.0036, 90, 6))
  }
  const scale = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.0075, -0.034], [0.0075, -0.034], [0.0075, 0.03], [0.004, 0.035], [-0.004, 0.035], [-0.0075, 0.03]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.0016, bevelEnabled: true, bevelSize: 0.0007, bevelThickness: 0.0007, bevelSegments: 1 }), cord = new THREE.CylinderGeometry(0.0028, 0.0028, ROW * 0.92, 6, 3)
  { const P = cord.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * 0.8 + 0.0028 * Math.cos((P.getY(i) / ROW) * Math.PI)); cord.computeVertexNormals() }
  const bone = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.75 })
  return new THREE.Group().add(copies(scale, mats.scale, scales), copies(cord, mats.silk, cords, tones), copies(new THREE.CapsuleGeometry(0.0017, 0.011, 2, 5).rotateZ(Math.PI / 2), bone, knots), new THREE.Mesh(merge(rims), mats.rim))
}

/** Riveted iron rings, drawn once: the mail that joins the plates of the sleeves. */
function mail() {
  const N = 64, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d')!; c.fillStyle = '#050505'; c.fillRect(0, 0, N, N); c.lineWidth = 6
  for (const [x, y] of [[0, 0], [N, 0], [0, N], [N, N], [N / 2, N / 2]]) { c.strokeStyle = '#8a8580'; c.beginPath(); c.arc(x, y, 20, 0, TAU); c.stroke() }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(70, 26); t.anisotropy = 8; return t
}

/** Horn outline, shared by the plate and its engraving (metres, one side). */
const HORN: [number, number][] = [[0.021, 0], [0.036, 0.06], [0.066, 0.125], [0.098, 0.19], [0.118, 0.255]]
/** What the metalworker cut into the crest: a scrolling vine up each horn and three commas (mitsudomoe) in the disc. Dark where cut. Laid out in metres, as the plates' own coordinates. */
function engraving() {
  const S = 3000, X = 0.18, cv = document.createElement('canvas'); cv.width = 2 * X * S; cv.height = 0.32 * S; const c = cv.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.setTransform(S, 0, 0, -S, X * S, cv.height); c.lineCap = 'round'; c.strokeStyle = c.fillStyle = '#54452e'
  const C = new THREE.SplineCurve(HORN.map(([x, y]) => new THREE.Vector2(x, y)))
  for (const s of [-1, 1]) {
    const at = (k: number, o: number) => { const p = C.getPoint(k), d = C.getTangent(k); return [s * (p.x - d.y * o), p.y + d.x * o] as const }, path = (f: (k: number) => readonly [number, number], n: number, w: number) => { c.lineWidth = w; c.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); i ? c.lineTo(x, y) : c.moveTo(x, y) } c.stroke() }, wide = (k: number) => 0.0055 + 0.012 * k ** 1.6
    for (const e of [-1, 1]) path((k) => at(0.05 + 0.93 * k, e * (wide(0.05 + 0.93 * k) - 0.0008)), 60, 0.0007) // border line
    path((k) => at(0.06 + 0.9 * k, 0.42 * wide(k) * Math.sin(k * 26)), 160, 0.0009)
    for (let i = 0; i < 8; i++) { const k = 0.12 + i * 0.108, side = i % 2 ? 1 : -1, r = 0.42 * wide(k); path((q) => { const [x, y] = at(k, side * r * 0.75), a = q * 9.5; return [x + r * (1 - q * 0.85) * Math.cos(a), y + r * (1 - q * 0.85) * Math.sin(a)] }, 40, 0.0008) } // tendrils
  }
  for (let i = 0; i < 3; i++) { c.save(); c.translate(0, 0.066); c.rotate((i / 3) * TAU); c.beginPath(); c.arc(0.0115, 0, 0.0066, 0, TAU); c.fill(); c.lineWidth = 0.0036; c.beginPath(); c.arc(0, 0, 0.0165, 0.12, 1.55); c.stroke(); c.restore() }
  c.lineWidth = 0.0008; c.beginPath(); c.arc(0, 0.066, 0.0245, 0, TAU); c.stroke()
  const t = new THREE.CanvasTexture(cv); t.repeat.set(1 / (2 * X), 1 / 0.32); t.offset.set(0.5, 0); t.anisotropy = 8; return t
}

/** The face guard as a height field over an oval: v runs from under the eyes (0) to the chin (1). */
const bump = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2))
const lipLine = (th: number) => 0.625 + 0.42 * th * th, MOUTH = { w: 0.35, h: 0.062 }
function face(th: number, v: number, lift = 0) {
  const a = Math.abs(th), nose = ss(v, -0.1, 0.36) * 0.034 * bump(th, 0, lerp(0.1, 0.15, clamp(v / 0.36, 0, 1))) * (1 - ss(v, 0.37, 0.47)) + 0.015 * bump(a, 0.17, 0.075) * bump(v, 0.37, 0.075) - 0.012 * bump(a, 0.09, 0.045) * bump(v, 0.455, 0.03)
  const fold = (o: number, h: number) => h * bump(a - (0.24 + o) - 0.62 * Math.max(0, v - 0.34) ** 0.8, 0, 0.045) * ss(v, 0.26, 0.4) * (1 - ss(v, 0.7, 0.86)) // creases from the nose round the mouth
  const cheek = 0.014 * bump(a, 0.62, 0.24) * bump(v, 0.24, 0.17), brow = 0.006 * bump(v, 0, 0.05) * ss(a, 0.12, 0.3)
  const lips = 0.007 * bump(th, 0, 0.42) * bump(v, lipLine(th), 0.14), chin = 0.019 * bump(th, 0, 0.27) * bump(v, 0.9, 0.1) - 0.006 * bump(th, 0, 0.3) * bump(v, 0.77, 0.04)
  const d = nose + fold(0, 0.0085) + fold(0.15, 0.005) + fold(0.28, 0.0035) + cheek + brow + lips + chin + lift
  const top = 1.652 - 0.02 * bump(a, 0.42, 0.2) + 0.004 * bump(th, 0, 0.12) - 0.02 * ss(a, 0.8, 1.3), y = lerp(top, 1.505 + 0.035 * ss(a, 0.35, 1.25), v)
  return V((0.1 - 0.03 * v ** 2 + d) * Math.sin(th), y, (0.108 - 0.012 * v + d) * Math.cos(th) + 0.008)
}

export function suit(t: Record<'silk_n' | 'linen_n', THREE.Texture>) {
  const D = THREE.DoubleSide, r = rng(8), std = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: D, ...o })
  const lac = new THREE.MeshPhysicalMaterial({ color: '#100c0b', roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.13, side: D }), gold = std('#a87c36', { metalness: 1, roughness: 0.36 }), crest = std('#a5762f', { metalness: 1, roughness: 0.46, map: engraving(), bumpMap: engraving(), bumpScale: 2.2 }), dull = std('#0f0c0b', { roughness: 0.6 }), iron = std('#3a3431', { metalness: 0.9, roughness: 0.42 })
  const silk = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62 }), red = std(RED, { roughness: 0.66 }), bone = std(BONE, { roughness: 0.82, normalMap: t.linen_n }), rope = std(BONE, { roughness: 0.75 }), cloth = std('#141110', { roughness: 1, normalMap: t.linen_n }), lined = std('#4a1610', { roughness: 0.95, normalMap: t.linen_n }), leather = std('#33231a', { roughness: 0.66 }), lips = std('#4a150e', { roughness: 0.5 }), redLac = new THREE.MeshPhysicalMaterial({ color: '#5f0d08', roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.2, side: D })
  const g = new THREE.Group(), bag = new Map<THREE.Material, Geo[]>(), put = (m: THREE.Material, ...x: Geo[]) => { bag.set(m, [...(bag.get(m) ?? []), ...x]) }
  const tassel = (m: THREE.Material, p: THREE.Vector3, len: number, wide: number) => { // a knot with a skirt of loose threads
    put(m, new THREE.SphereGeometry(wide * 0.62, 12, 8).scale(1, 1.25, 1).translate(p.x, p.y, p.z))
    for (let i = 0; i < 60; i++) { const a = i * 2.4, w = Math.sqrt((i + 0.5) / 60) * wide, b = p.clone().add(V(Math.cos(a) * w * 0.5, 0, Math.sin(a) * w * 0.5)); put(m, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(b, b.clone().add(V(Math.cos(a) * w * 0.7, -len * 0.4, Math.sin(a) * w * 0.7)), b.clone().add(V(Math.cos(a) * w, -len * lerp(0.86, 1, r()), Math.sin(a) * w))), 4, wide * 0.05, 3)) }
  }

  // --- body, skirt, shoulders, neck and throat, all laced
  const torso = (th: number, y: number) => { const k = clamp((1.36 - y) / 0.35, 0, 1.2), w = 1 + 0.05 * Math.sin(Math.min(1, k) * 2.8) - 0.15 * ss(k, 0.35, 1.1); return ring(0.207 * w, 0.16 * w, th, y) }
  const body: Panel = { rows: 7, at: (u, v) => torso(u * TAU + Math.PI, 1.36 - v) }
  const skirt: Panel[] = Array.from({ length: 7 }, (_, i) => ({ rows: 5, stitched: true, at: (u, v) => { const th = (i / 7) * TAU + (u - 0.5) * 0.84, slope = lerp(0.3, 0.74, 0.5 + 0.5 * Math.cos((i / 7) * TAU)); return ring(0.188, 0.15, th, 0.91 - v * Math.sqrt(1 - slope * slope)).add(away(th, v * slope)) } }))
  const sode: Panel[] = [-1, 1].map((s) => ({ rows: 6, stitched: true, bare: true, at: (u, v) => { const z = (u - 0.5) * 0.27 * s; return V(s * (0.292 - z * z * 1.9 + v * 0.17), 1.435 - v * 0.98, -z) } }))
  const neck: Panel = { rows: 4, stitched: true, bare: true, at: (u, v) => { const th = Math.PI + (u - 0.5) * 4.1; return ring(0.139, 0.153, th, 1.7 - v * 0.8).add(away(th, v * 0.6)) } }
  const throat: Panel = { rows: 3, stitched: true, at: (u, v) => { const th = (u - 0.5) * 2.3; return ring(0.08, 0.112, th, 1.515 + 0.02 * ss(Math.abs(th), 0.4, 1.15) - v * 0.86).add(away(th, v * 0.5)) } }
  g.add(laced([body, ...skirt, ...sode, neck, throat], { scale: new THREE.MeshPhysicalMaterial({ color: '#0f0b0a', roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.45, side: D }), silk, rim: gold }))
  // the skirt hangs from the body on open lacing
  { const list: THREE.Matrix4[] = []; for (const p of skirt) for (let i = 0; i < 22; i++) { const b = p.at((i + 0.5) / 22, 0), th = Math.atan2(b.x / 0.188, b.z / 0.15), a = torso(th, 1.0), y = a.clone().sub(b); list.push(frame(V(1, 0, 0), y.clone(), V(0, 0, 1), a.add(b).multiplyScalar(0.5).add(away(th, 0.004)))) } g.add(copies(new THREE.CylinderGeometry(0.0029, 0.0029, 1, 5), rope, list)) }
  // breast and back plates over the top row, joined by padded shoulder straps with toggles
  const yoke = (mid: number, half: number, h: number, dip: number) => { const top = (k: number) => h - dip * Math.abs(k * 2 - 1) ** 2.4; put(lac, surface((u, v) => torso(mid + (u - 0.5) * 2 * half, 1.358 + v * top(u)).add(away(mid + (u - 0.5) * 2 * half, 0.005)), 48, 5)); put(gold, line(along(30, (k) => torso(mid + (k - 0.5) * 2 * half, 1.358 + top(k)).add(away(mid + (k - 0.5) * 2 * half, 0.005))), 0.0042, 90)) }
  yoke(0, 0.95, 0.062, 0.03); yoke(Math.PI, 1.02, 0.115, 0.06)
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.098, 1.4, -0.166), V(s * 0.102, 1.468, -0.125), V(s * 0.108, 1.492, -0.02), V(s * 0.104, 1.455, 0.09), V(s * 0.094, 1.375, 0.172)]), at: At = (u, v) => c.getPoint(v).add(V((u - 0.5) * 0.06, -0.012 * (2 * u - 1) ** 2, 0))
    put(lac, surface(at, 8, 40)); for (const e of [0, 1]) put(gold, line(along(20, (k) => at(e, k)), 0.0032, 60))
    for (const x of [-0.012, 0.012]) put(rope, line([V(s * 0.094 + x, 1.383, 0.176), V(s * 0.093 + x, 1.35, 0.186), V(s * 0.092 + x, 1.33, 0.182)], 0.0035, 12)); put(gold, new THREE.CapsuleGeometry(0.0058, 0.03, 4, 10).rotateZ(Math.PI / 2).translate(s * 0.093, 1.362, 0.188))
    // the shoulder guard: a lacquered top plate, tied to the strap; its cord ends in a tassel on the breast
    const top: At = (u, v) => sode[s < 0 ? 0 : 1].at(u, 0.012).add(V(-s * 0.006 * v, v * 0.042, 0)); put(lac, surface(top, 24, 4)); put(gold, line(along(20, (k) => top(k, 1)), 0.004, 60))
    for (const [a, b] of [[0.075, 0.07], [0, 0], [-0.075, -0.08]]) { const A = V(s * 0.117, 1.484, b * 0.8), B = V(s * 0.276, 1.474, a) // each cord runs through a ring at both ends and is knotted on itself
      put(red, line([A, V(s * 0.2, 1.507, (a + b) / 2), B], 0.0046, 18)); for (const [p, d] of [[A, 1], [B, -1]] as const) { put(gold, new THREE.TorusGeometry(0.0085, 0.0021, 8, 24).rotateY(0.35).translate(p.x, p.y - 0.002, p.z)); put(red, new THREE.SphereGeometry(1, 12, 9).scale(0.0082, 0.0068, 0.0074).translate(p.x + s * d * 0.013, p.y + 0.0035, p.z), line([V(p.x + s * d * 0.013, p.y + 0.003, p.z + 0.003), V(p.x + s * d * 0.015, p.y - 0.004, p.z + 0.011), V(p.x + s * d * 0.018, p.y - 0.017, p.z + 0.012)], 0.0034, 10)) } }
    put(gold, new THREE.CapsuleGeometry(0.0052, 0.02, 4, 10).rotateX(Math.PI / 2).translate(s * 0.128, 1.476, 0.066)); put(red, line([V(s * 0.128, 1.47, 0.07), V(s * 0.142, 1.42, 0.13), V(s * 0.14, 1.35, 0.163), V(s * 0.138, 1.305, 0.168)], 0.0045, 24)); tassel(red, V(s * 0.138, 1.298, 0.169), 0.07, 0.015)
  }
  // back: the ring and the great bow (agemaki) with its two tassels
  { const z = -0.187, k = (x: number, y: number, d = 0) => V(x, y, z - d); put(gold, new THREE.TorusGeometry(0.015, 0.003, 8, 28).translate(0, 1.4, z + 0.002), new THREE.SphereGeometry(0.007, 10, 8).translate(0, 1.415, z + 0.004))
    for (const x of [-0.006, 0.006]) put(red, line([k(x, 1.39, 0.004), k(x, 1.33, 0.002), k(-x, 1.275, 0.006)], 0.0055, 20))
    for (const s of [-1, 1]) { put(red, line([k(0, 1.268, 0.004), k(s * 0.05, 1.281), k(s * 0.105, 1.279, -0.006), k(s * 0.122, 1.262, -0.01), k(s * 0.105, 1.246, -0.006), k(s * 0.05, 1.246), k(0, 1.256, 0.004)], 0.0055, 60), line([k(s * 0.006, 1.262, 0.004), k(s * 0.012, 1.2, 0.002), k(s * 0.02, 1.135, 0.004)], 0.0055, 24)); tassel(red, k(s * 0.021, 1.125, 0.006), 0.115, 0.022) }
    for (const [a, b] of [[1, 1], [1, -1]]) for (const o of [-0.007, 0.007]) put(red, line([k(-0.018 * a + o, 1.262 - 0.018 * b, 0.004), k(o, 1.262, 0.011), k(0.018 * a + o, 1.262 + 0.018 * b, 0.004)], 0.005, 14)) }
  // sash over the lower edge, tied in front
  { const wrap: At = (u, v) => { const th = u * TAU, q = torso(th, 1.03 - v * 0.05); return q.add(away(th, 0.014 + 0.004 * Math.sin(v * 9 + Math.sin(th * 2)) + 0.003 * Math.sin(th * 9 + v * 4))) }; put(bone, surface(wrap, 120, 12))
    const F = torso(0.12, 1.005).add(away(0.12, 0.026)), loop = (a: number, L: number, w: number): At => (u, v) => { const k = Math.sin(v * Math.PI), d = V(Math.cos(a), Math.sin(a), 0.12); return F.clone().addScaledVector(d, L * k).add(V(-Math.sin(a) * (u - 0.5) * w * (0.35 + k), Math.cos(a) * (u - 0.5) * w * (0.35 + k), 0.012 * Math.cos(v * TAU / 2) + 0.006 * Math.sin(u * 7))) }, end = (x: number, L: number): At => (u, v) => F.clone().add(V(x * v + (u - 0.5) * 0.034 * (0.6 + v * 0.6), -L * v, 0.01 + 0.06 * v - 0.03 * v * v + 0.005 * Math.sin(u * 6 + v * 5)))
    put(bone, new THREE.SphereGeometry(1, 16, 12).scale(0.019, 0.017, 0.014).translate(F.x, F.y, F.z + 0.004), surface(loop(0.25, 0.055, 0.034), 6, 24), surface(loop(Math.PI - 0.2, 0.055, 0.034), 6, 24), surface(end(0.045, 0.11), 6, 16), surface(end(-0.03, 0.13), 6, 16)) }
  // the stand, dressed in dark cloth, so nothing is seen through the gaps
  { const S = [[0.5, 0.15, 0.13], [0.9, 0.165, 0.128], [1.05, 0.168, 0.128], [1.25, 0.192, 0.146], [1.38, 0.182, 0.13], [1.45, 0.13, 0.1], [1.49, 0.07, 0.074], [1.56, 0.058, 0.066]]; put(cloth, surface((u, v) => { const k = v * (S.length - 1), i = Math.min(S.length - 2, Math.floor(k)), f = k - i, q = S[i].map((x, n) => lerp(x, S[i + 1][n], f)); return ring(q[1], q[2], u * TAU, q[0]) }, 48, 42), new THREE.SphereGeometry(1, 32, 20).scale(0.09, 0.12, 0.098).translate(0, 1.655, -0.004)) }

  // --- sleeves: mail on cloth, plates on the upper arm, splints on the forearm, a plate over the back of the hand
  const mailed = new THREE.MeshStandardMaterial({ map: mail(), bumpMap: mail(), bumpScale: 1.5, metalness: 0.7, roughness: 0.5, color: '#b5aca2' }), tiles: THREE.Matrix4[] = []
  for (const s of [-1, 1]) {
    const arm = new THREE.CatmullRomCurve3([V(s * 0.1, 1.425, 0), V(s * 0.19, 1.408, -0.004), V(s * 0.254, 1.28, -0.012), V(s * 0.272, 1.1, 0.03), V(s * 0.236, 0.958, 0.13), V(s * 0.168, 0.858, 0.226)]), thick = (k: number) => 0.047 - 0.013 * k + 0.004 * bump(k, 0.62, 0.12), sleeve = new THREE.TubeGeometry(arm, 70, 1, 22), P = sleeve.attributes.position
    for (let i = 0; i < P.count; i++) { const k = Math.floor(i / 23) / 70, c = arm.getPointAt(k); P.setXYZ(i, c.x + (P.getX(i) - c.x) * thick(k), c.y + (P.getY(i) - c.y) * thick(k), c.z + (P.getZ(i) - c.z) * thick(k)) } sleeve.computeVertexNormals(); g.add(new THREE.Mesh(sleeve, mailed))
    const on = (k: number, a: number, d: number) => { const c = arm.getPointAt(k), T = arm.getTangentAt(k), n = V(s, 0.3, 0.1).projectOnPlane(T).normalize().applyAxisAngle(T, a); return { p: c.addScaledVector(n, thick(k) + d), n, T, S: V(0, 0, 0).crossVectors(T, n) } }
    for (let j = 0; j < 6; j++) for (let i = -3; i <= 3; i++) { const q = on(0.35 + j * 0.043, i * 0.42 + (j % 2) * 0.21, 0.002); tiles.push(frame(q.S, q.T.clone().negate(), q.n, q.p)) }
    for (let i = -3; i <= 3; i++) put(lac, surface((u, v) => { const q = on(0.66 + v * 0.27, i * 0.36 + (u - 0.5) * 0.28, 0.004 + 0.003 * Math.sin(u * Math.PI)); return q.p }, 5, 18))
    for (const k of [0.655, 0.8, 0.94]) put(red, line(along(28, (q) => on(k, q * TAU, 0.0035).p), 0.0026, 60, 6))
    { const q = on(0.55, 0.15, 0.004); const M = frame(q.S, q.T.clone().negate(), q.n, q.p.clone().addScaledVector(q.n, -0.003)); put(dull, new THREE.SphereGeometry(0.03, 24, 12, 0, TAU, 0, 1.2).rotateX(Math.PI / 2).translate(0, 0, -0.0109).scale(0.86, 1, 0.55).applyMatrix4(M)); put(gold, new THREE.TorusGeometry(0.028, 0.002, 6, 40).scale(0.86, 1, 1).applyMatrix4(M)) } // elbow
    const W = arm.getPointAt(1), F = V(-s * 0.06, -0.73, 0.68).normalize(), N = V(s * 0.24, 0.7, 0.66).projectOnPlane(F).normalize(), X = V(0, 0, 0).crossVectors(N, F), hand = (x: number, y: number, z: number) => W.clone().addScaledVector(X, x).addScaledVector(F, y).addScaledVector(N, z)
    const back: At = (u, v) => { const q = 2 * u - 1, w = 0.04 * (0.86 + 0.18 * Math.sin(v * 2.4)) * Math.sqrt(1 - 0.75 * ss(v, 0.72, 1) ** 2); return hand(q * w, -0.012 + v * 0.105, 0.03 - q * q * 0.016 - 0.03 * v ** 2.2 + 0.0035 * ss(v, 0.6, 0.72) * Math.cos(q * 9) * (1 - ss(v, 0.9, 1))) }
    put(lac, surface(back, 24, 24)); put(gold, line([...along(12, (k) => back(0, k)), ...along(8, (k) => back(k, 1)).slice(1), ...along(12, (k) => back(1, 1 - k)).slice(1)], 0.0021, 120, 6))
    const thumb: At = (u, v) => { const q = 2 * u - 1; return hand(-s * (0.034 + v * 0.028) + q * 0.013 * (1 - 0.4 * v * v), 0.012 + v * 0.05, 0.014 - q * q * 0.006 - 0.02 * v * v) }; put(lac, surface(thumb, 10, 12))
    put(leather, new THREE.SphereGeometry(1, 20, 14).scale(0.034, 0.05, 0.015).applyMatrix4(frame(X, F, N, hand(0, 0.036, 0.006)))); put(red, line([hand(-0.036, 0.004, 0.012), hand(-0.02, 0.006, -0.012), hand(0.02, 0.006, -0.012), hand(0.036, 0.004, 0.012)], 0.0028, 24, 6))
    { const q = back(0.5, 0.42); put(gold, new THREE.CylinderGeometry(0.0085, 0.0095, 0.003, 24).applyMatrix4(frame(X, N, F.clone().negate(), q.addScaledVector(N, 0.001)))) }
  }
  g.add(copies(new THREE.BoxGeometry(0.0145, 0.02, 0.0022), dull, tiles))

  // --- legs: thigh guards spread over the chest, shin guards standing in front of it
  const quilt: THREE.Matrix4[] = []
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(0, 0.845, 0.18), V(0, 0.745, 0.29), V(0, 0.64, 0.345), V(0, 0.5, 0.36), V(0, 0.36, 0.352)]), flap: At = (u, v) => c.getPointAt(v).add(V(s * (0.022 + 0.13 * v + u * (0.17 + 0.05 * v)), 0.035 * u * v, -0.07 * u * u - 0.05 * u * v))
    put(lined, surface(flap, 20, 36)); put(leather, line([...along(14, (k) => flap(0, k)), ...along(8, (k) => flap(k, 1)).slice(1), ...along(14, (k) => flap(1, 1 - k)).slice(1)], 0.0052, 150, 7))
    for (let j = 0; j < 9; j++) for (let i = 0; i < 7; i++) { const u = (i + 0.5 + (j % 2) * 0.24) / 7.4, v = 0.42 + j * 0.0625, p = flap(u, v), S = flap(Math.min(1, u + 0.02), v).sub(flap(u - 0.02, v)).normalize(), U = flap(u, v - 0.02).sub(flap(u, Math.min(1, v + 0.02))).normalize(), N = V(0, 0, 0).crossVectors(S, U).normalize(); if (N.z < 0) { N.negate(); S.negate() } quilt.push(frame(S, V(0, 0, 0).crossVectors(N, S), N, p.addScaledVector(N, 0.005 + 0.001 * (i % 2)))) }
    const X = s * 0.078, shin = (th: number, y: number, d = 0) => { const q = 0.05 + 0.007 * bump(y, 0.2, 0.09) - 0.006 * (1 - ss(y, 0, 0.08)) + d; return V(X + q * Math.sin(th), y, 0.335 + q * 1.1 * Math.cos(th)) }
    put(lined, surface((u, v) => shin((u - 0.5) * 3.3, 0.33 - v * 0.325), 30, 16))
    for (let i = -3; i <= 3; i++) put(lac, surface((u, v) => shin(i * 0.42 + (u - 0.5) * 0.34, 0.295 - v * 0.285, 0.005 + 0.003 * Math.sin(u * Math.PI)), 5, 14))
    const knee = (th: number, v: number, d = 0) => shin(th * (1 - 0.22 * v), 0.3 + v * 0.1 * Math.sqrt(1 - (th / 1.5) ** 2 * 0.75), 0.004 - 0.012 * v * v + d); put(leather, surface((u, v) => knee((u - 0.5) * 2.9, v), 26, 10)); put(rope, line(along(24, (k) => knee((k - 0.5) * 2.9, 1)), 0.0032, 80))
    { const hex = new THREE.CylinderGeometry(0.0078, 0.0085, 0.003, 6).rotateX(Math.PI / 2); for (let j = 0; j < 4; j++) for (let i = -4; i <= 4; i++) { const th = (i + (j % 2) * 0.5) * 0.29; if (Math.abs(th) > 1.25) continue; const p = knee(th, 0.14 + j * 0.23, 0.002), n = away(th, 1).setY(0.15).normalize(), S = V(Math.cos(th), 0, -Math.sin(th)); put(lac, hex.clone().applyMatrix4(frame(S, V(0, 0, 0).crossVectors(n, S), n, p))) } }
    for (const y of [0.262, 0.05]) { put(bone, surface((u, v) => shin((u - 0.5) * 3.5, y - v * 0.018, 0.0105 + 0.0015 * Math.sin(v * 7)), 26, 4)); put(bone, new THREE.SphereGeometry(1, 10, 8).scale(0.008, 0.009, 0.006).translate(shin(s * 1.25, y - 0.009, 0.013).x, y - 0.009, shin(s * 1.25, y - 0.009, 0.013).z), line([shin(s * 1.25, y - 0.01, 0.014), shin(s * 1.35, y - 0.03, 0.02), shin(s * 1.32, y - 0.055, 0.017)], 0.0035, 12)) }
  }
  g.add(copies(new THREE.BoxGeometry(0.0255, 0.0245, 0.0028), dull, quilt))

  // --- helmet: ribbed bowl standing in its rim, peak, neck guard whose top row folds out beside the face, horns in a socket
  const RIB = 32, bowl = (u: number, v: number, lift = 0) => { const th = u * TAU, a = (v * Math.PI) / 2, rib = Math.abs(((u * RIB) % 1) - 0.5) * 2, q = Math.sin(a) ** 0.84 * (1 + 0.02 * rib ** 10) + lift, back = 1 + 0.03 * Math.sin(a * 2) * Math.max(0, -Math.cos(th)); return V(0.137 * q * Math.sin(th), 1.716 + 0.135 * Math.cos(a) ** 0.82 * (1 + lift), 0.151 * q * Math.cos(th) * back) }
  put(lac, surface((u, v) => bowl(u, 0.02 + v * 0.98), 384, 28), surface((u, v) => ring(0.138 + 0.003 * v, 0.152 + 0.003 * v, u * TAU, 1.72 - v * 0.034), 72, 3)); put(gold, line(along(48, (k) => ring(0.1395, 0.1535, k * TAU, 1.716)), 0.0038, 120, 7), line(along(48, (k) => ring(0.142, 0.156, k * TAU, 1.687)), 0.0028, 120, 7))
  for (const i of [-2, 0, 2]) put(gold, surface((u, v) => { const k = lerp(0.2, i ? 0.72 : 0.8, v), q = bowl((i + RIB) / RIB + (u - 0.5) * 0.026 * (1 - v ** 3), k, 0.022 + 0.01 * Math.sin(u * Math.PI)); return q }, 6, 20)) // three gilt blades running down the brow
  for (const [a, b, y] of [[0.03, 0.005, 1.853], [0.022, 0.0045, 1.859], [0.013, 0.004, 1.865]]) put(gold, new THREE.TorusGeometry(a, b, 8, 32).rotateX(Math.PI / 2).translate(0, y, 0)); for (let i = 0; i < 16; i++) put(gold, new THREE.SphereGeometry(1, 8, 6).scale(0.0045, 0.0028, 0.012).translate(0, 0, 0.033).rotateY((i / 16) * TAU).translate(0, 1.849, 0))
  for (let i = 0; i < 48; i++) put(iron, new THREE.SphereGeometry(0.0026, 6, 5).translate(...ring(0.1405, 0.1545, (i / 48) * TAU, 1.703).toArray()))
  const peak: At = (u, v) => { const th = (u - 0.5) * 2.24, k = Math.cos(th * 1.38); return ring(0.1405, 0.1545, th, 1.7 - 0.021 * v - 0.012 * v * v).add(away(th, 0.052 * v * (0.35 + 0.65 * k))) }
  put(lac, surface(peak, 50, 8)); put(redLac, surface((u, v) => peak(u, v).add(V(0, -0.0022, 0)), 50, 8)); put(gold, line(along(40, (k) => peak(k, 1)), 0.0036, 120)); for (const u of [0.24, 0.5, 0.76]) put(gold, new THREE.SphereGeometry(0.0052, 12, 8).translate(...peak(u, 0.12).toArray()))
  for (const s of [-1, 1]) {
    const E = s > 0 ? 0 : 1, sign = s > 0 ? -1 : 1, R = 0.014, turn = 2.35, fold: At = (u, v) => { // follows the front edge of the neck guard, then rolls outwards and back
      const d = v * 0.092, b = neck.at(E, d), T = neck.at(E + sign * -0.02, d).sub(b).normalize().negate(), Y = neck.at(E, d + 0.01).sub(b).normalize(), N = V(0, 0, 0).crossVectors(T, Y).multiplyScalar(s > 0 ? 1 : -1).normalize(); if (N.dot(away(Math.atan2(b.x, b.z), 1)) < 0) N.negate()
      const L = u * (R * turn + 0.062 + 0.012 * Math.sin(v * 3)), a = Math.min(L / R, turn), rest = Math.max(0, L - R * turn); return b.addScaledVector(N, 0.006 + R * (1 - Math.cos(a)) + rest * Math.sin(turn)).addScaledVector(T, R * Math.sin(a) + rest * Math.cos(turn)).add(V(0, 0.012 * u * u * (1 - v), 0)) }
    put(leather, surface(fold, 30, 12)); put(gold, line([...along(10, (k) => fold(k, 0)), ...along(6, (k) => fold(1, k)).slice(1), ...along(10, (k) => fold(1 - k, 1)).slice(1)], 0.0032, 110)); { const p = fold(0.74, 0.5), S = fold(0.84, 0.5).sub(fold(0.64, 0.5)).normalize(), Y = fold(0.74, 0.35).sub(fold(0.74, 0.65)).normalize(), N = V(0, 0, 0).crossVectors(S, Y); if (N.z < 0) N.negate(); put(gold, new THREE.CylinderGeometry(0.0125, 0.0135, 0.004, 28).applyMatrix4(frame(S, N, V(0, 0, 0).crossVectors(S, N), p.addScaledVector(N, 0.0015)))) }
  }
  { // flat horns with split tips, held by a socket plate; a sun disc stands between them
    const M = new THREE.Matrix4().makeRotationX(-0.2).setPosition(0, 1.728, 0.168), half = [0.0068, 0.0082, 0.0115, 0.0175, 0.024], C = new THREE.SplineCurve(HORN.map(([x, y]) => new THREE.Vector2(x, y))), W = new THREE.SplineCurve(half.map((w, i) => new THREE.Vector2(i / 4, w)))
    const L: [number, number][] = [], Q: [number, number][] = []; for (let i = 0; i <= 24; i++) { const p = C.getPoint(i / 24), d = C.getTangent(i / 24), w = W.getPoint(i / 24).y; L.push([p.x - d.y * w, p.y + d.x * w]); Q.push([p.x + d.y * w, p.y - d.x * w]) }
    const tip: [number, number][] = [[0.104, 0.302], [0.112, 0.276], [0.12, 0.27], [0.129, 0.276], [0.163, 0.292], [0.155, 0.27]], horn = [...L, ...tip, ...Q.reverse()], right = plate(horn, 0.0018), left = plate(horn.map(([x, y]) => [-x, y] as [number, number]).reverse(), 0.0018)
    put(crest, right.applyMatrix4(M), left.applyMatrix4(M), plate(along(48, (k) => V(0.0305 * Math.cos(k * TAU), 0.066 + 0.0305 * Math.sin(k * TAU), 0)).map((p) => [p.x, p.y] as [number, number]), 0.003).translate(0, 0, 0.002).applyMatrix4(M))
    put(gold, new THREE.TorusGeometry(0.031, 0.0026, 8, 48).translate(0, 0.066, 0.006).applyMatrix4(M), new THREE.BoxGeometry(0.012, 0.04, 0.005).translate(0, 0.02, 0.002).applyMatrix4(M), plate([[-0.056, 0.004], [-0.046, 0.019], [-0.034, 0.013], [-0.022, 0.024], [0, 0.017], [0.022, 0.024], [0.034, 0.013], [0.046, 0.019], [0.056, 0.004], [0.03, -0.013], [0, -0.019], [-0.03, -0.013]], 0.0034).translate(0, 0, 0.0025).applyMatrix4(M)); for (const x of [-0.021, 0.021]) put(gold, new THREE.BoxGeometry(0.019, 0.018, 0.009).translate(x, 0.004, 0.003).applyMatrix4(M))
  }
  // --- face guard: open mouth with teeth, lips, creased cheeks, hair rooted along the upper lip
  { const m = surface((u, v) => face((u - 0.5) * 2.7, v), 190, 130), I = m.index!, U = m.attributes.uv, keep: number[] = [], inside = (i: number) => { const th = (U.getX(i) - 0.5) * 2.7, v = 1 - U.getY(i); return (th / MOUTH.w) ** 2 + ((v - lipLine(th)) / MOUTH.h) ** 2 < 0.94 }
    for (let i = 0; i < I.count; i += 3) { const a = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (!a.some(inside)) keep.push(...a) } m.setIndex(keep)
    g.add(new THREE.Mesh(m, new THREE.MeshPhysicalMaterial({ color: '#33201a', roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.24, side: D })))
    const rim = (a: number, d: number) => { const th = MOUTH.w * Math.cos(a) * 1.02; return face(th, lipLine(th) + MOUTH.h * 1.04 * Math.sin(a), d) }; put(lips, line(along(40, (k) => rim(k * TAU, 0.001)).slice(0, 40), 0.0042, 140, 9, true))
    put(lac, line([...along(24, (k) => face((k - 0.5) * 2.7, 0)), ...along(10, (k) => face(1.35, k)).slice(1), ...along(24, (k) => face((0.5 - k) * 2.7, 1)).slice(1), ...along(10, (k) => face(-1.35, 1 - k)).slice(1, 10)], 0.0026, 240, 6, true))
    const tooth = new THREE.CapsuleGeometry(0.0041, 0.0045, 4, 8).scale(1, 1, 0.62); for (const [n, o, k] of [[9, -0.036, 1], [8, 0.037, 0.86]]) for (let i = 0; i < n; i++) { const th = ((i + 0.5) / n - 0.5) * 0.56, p = face(th, lipLine(th) + o, -0.0055); put(gold, tooth.clone().scale(k, k, k).rotateY(th).translate(p.x, p.y, p.z)) }
    const hair: Geo[] = []; for (let i = 0; i < 640; i++) { const s = i % 2 ? 1 : -1, k = r(), th = s * (0.035 + 0.27 * k), v = lipLine(th) - MOUTH.h - 0.012 - 0.048 * r(), a = face(th, v, -0.001), n = away(th, 1), L = lerp(0.02, 0.036, r()) * (0.75 + 0.5 * k); hair.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, a.clone().addScaledVector(n, 0.0075).add(V(s * L * 0.45, 0.001, 0)), a.clone().addScaledVector(n, 0.004).add(V(s * L, -L * lerp(0.25, 0.7, k * 0.6 + 0.4 * r()), -0.006 * k))), 5, 0.00062, 3)) } g.add(new THREE.Mesh(merge(hair), std('#cfc5b4', { roughness: 0.6 })))
    // the helmet cord runs down the cheeks and is tied under the chin
    for (const s of [-1, 1]) for (const o of [0, 0.007]) put(rope, line([V(s * 0.128, 1.695, 0.052), V(s * (0.122 - o * 0.3), 1.62, 0.066 + o), V(s * (0.1 - o), 1.545, 0.088 + o), V(s * 0.045, 1.506 - o, 0.132), V(0, 1.499 - o, 0.146)], 0.0037, 44))
    put(rope, new THREE.SphereGeometry(1, 14, 10).scale(0.012, 0.011, 0.009).translate(0, 1.494, 0.151)); for (const s of [-1, 1]) { put(rope, line([V(0, 1.494, 0.153), V(s * 0.02, 1.47, 0.172), V(s * 0.024, 1.43, 0.192)], 0.0036, 20), line([V(0, 1.495, 0.153), V(s * 0.026, 1.502, 0.158), V(s * 0.03, 1.486, 0.163), V(0, 1.491, 0.156)], 0.0033, 24)); tassel(rope, V(s * 0.0245, 1.424, 0.194), 0.024, 0.006) }
  }

  // --- the chest it is carried in: overhanging lid, six splayed legs, gilt fittings
  { const chest = new Map(bag); bag.clear(); const box = (w: number, h: number, d: number, y: number) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0); put(lac, box(0.46, 0.33, 0.33, 0.27), box(0.5, 0.062, 0.37, 0.462), surface((u, v) => V((u - 0.5) * 0.5, 0.493 + 0.012 * Math.cos((v - 0.5) * 2.9) ** 0.7, (v - 0.5) * 0.37), 2, 14)); put(gold, box(0.505, 0.006, 0.375, 0.433), box(0.465, 0.006, 0.335, 0.112))
    const leg = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0.43], [0.02, 0.43], [0.021, 0.2], [0.03, 0.09], [0.054, 0], [0.026, 0], [0.006, 0.1], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.052, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 }).translate(0, 0, -0.026), shoe = new THREE.BoxGeometry(0.036, 0.022, 0.058).translate(0.04, 0.012, 0)
    for (const [x, z, a] of [[-0.14, 0.165, -Math.PI / 2], [0.14, 0.165, -Math.PI / 2], [-0.14, -0.165, Math.PI / 2], [0.14, -0.165, Math.PI / 2], [0.23, 0, 0], [-0.23, 0, Math.PI]]) { put(lac, leg.clone().rotateY(a).translate(x, 0, z)); put(gold, shoe.clone().rotateY(a).translate(x, 0, z)) }
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(gold, new THREE.BoxGeometry(0.03, 0.064, 0.03).translate(x * 0.237, 0.462, z * 0.172))
    const mark = [new THREE.TorusGeometry(0.052, 0.006, 8, 48), ...[-0.016, 0.016].map((x) => new THREE.BoxGeometry(0.0135, 0.09, 0.008).translate(x, 0, 0))]; for (const [x, z, a] of [[0, -0.169, Math.PI]]) put(gold, ...mark.map((m) => m.clone().rotateY(a).translate(x, 0.29, z)))
    for (const s of [-1, 1]) { put(red, line([V(s * 0.253, 0.46, 0.06), V(s * 0.262, 0.4, 0.062), V(s * 0.256, 0.33, 0.065)], 0.005, 20), line([V(s * 0.253, 0.46, -0.06), V(s * 0.262, 0.4, -0.062), V(s * 0.256, 0.33, -0.065)], 0.005, 20)); for (const z of [0.065, -0.065]) tassel(red, V(s * 0.256, 0.325, z), 0.05, 0.011) }
    for (const [m, list] of bag) { for (const x of list) x.scale(1, 1.24, 1); chest.set(m, [...(chest.get(m) ?? []), ...list]) } bag.clear(); for (const [m, list] of chest) bag.set(m, list) }
  for (const [m, list] of bag) g.add(new THREE.Mesh(merge(list), m))
  g.traverse((o) => { o.castShadow = o.receiveShadow = true }); return g
}
