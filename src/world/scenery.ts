import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { enrich } from './materials'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const TAU = Math.PI * 2
export const rng = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const hash = (x: number, y: number, z = 0) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h) }
const noise = (x: number, y: number, z = 0) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(X, Y, z), hash(X + 1, Y, z), u), lerp(hash(X, Y + 1, z), hash(X + 1, Y + 1, z), u), v) * 2 - 1 }
const fbm = (x: number, y: number, z = 0, o = 4) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z + i); x *= 2.03; y *= 2.03; a *= 0.5 } return s }
/** Nearest-cell value: gives rock its split, blocky planes. */
const blocks = (x: number, y: number, z: number) => { let d = 9, v = 0; const X = Math.floor(x), Y = Math.floor(y); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = X + i, b = Y + j, q = Math.hypot(a + hash(a, b, z) - x, b + hash(a, b, z + 5) - y); if (q < d) { d = q; v = hash(a, b, z + 9) + (hash(a, b, z + 3) - 0.5) * (x - a) * 0.8 + (hash(a, b, z + 4) - 0.5) * (y - b) * 0.8 } } return v }

export const LAKE_Y = -2.1
/** Height of the crag's top near the feet is 0; this is where flowers and props stand. */
export function cragPoint(angle: number, rho: number): THREE.Vector3 {
  const th = angle > Math.PI ? angle - TAU : angle // the noise is not periodic, so its seam goes to the back where no camera looks
  const s = Math.sin(th), c = Math.cos(th), reach = 1.45 + 0.55 * Math.max(0, Math.cos(th - 1.25)) + 0.45 * Math.max(0, Math.cos(th - 3.6)) + 0.24 * fbm(s * 2 + 4, c * 2, 1)
  const lip = 0.62, out = rho < lip ? (rho / lip) * reach * 0.84 : reach * (0.84 + 0.62 * ((rho - lip) / (1 - lip)) ** 1.25), down = Math.max(0, (rho - lip) / (1 - lip))
  let x = out * s, z = out * c * 0.86
  const flat = smoothstep(Math.hypot(x, z * 1.1), 0.34, 0.95)
  let y = flat * (0.2 * blocks(x * 1.7, z * 1.7, 2) - 0.12 + 0.1 * fbm(x * 2.4, z * 2.4, 3) + 0.13 * Math.max(0, x) - 0.1 * Math.max(0, -x)) + 0.014 * fbm(x * 9, z * 9, 7) * (0.4 + flat)
  const step = (blocks(th * 3.1, down * 4.4, 11) - 0.5) * 0.4 + (blocks(th * 7.3, down * 11, 17) - 0.5) * 0.17 + 0.05 * fbm(th * 14, down * 22, 5), k = smoothstep(down, 0, 0.12)
  x += s * step * k; z += c * step * k; y -= 2.9 * down ** 0.86 + 0.08 * blocks(th * 5, down * 5, 23) * k
  return new THREE.Vector3(x, y, z)
}
export function crag(t: { stone_c: THREE.Texture; stone_n: THREE.Texture; stone_o: THREE.Texture }, fine: boolean) {
  const NU = fine ? 260 : 180, NV = fine ? 120 : 84, pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const p = cragPoint((i / NU) * TAU - Math.PI + (i === 0 ? 1e-6 : 0), j / NV), side = j / NV > 0.64; pos.push(p.x, p.y, p.z); side ? uv.push((i / NU) * 5, p.y * 0.55) : uv.push(p.x * 0.55, p.z * 0.55) }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, c = a + NU + 1; idx.push(a, c, a + 1, a + 1, c, c + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  const m = enrich(new THREE.MeshStandardMaterial({ map: t.stone_c, color: '#6a6462', normalMap: t.stone_n, normalScale: new THREE.Vector2(1.25, 1.25), roughness: 0.82 }), { wet: true, tri: 0.75, moss: 0.35, disp: { map: t.stone_o, amount: 0.16 } })
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'crag'
  return mesh
}

/** Flat strip through points; w(t) is its width. */
function ribbon(pts: THREE.Vector3[], w: (t: number) => number, face: THREE.Vector3) {
  const pos: number[] = [], idx: number[] = [], tone: number[] = [], n = pts.length - 1
  pts.forEach((p, i) => {
    const d = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]), s = d.cross(face).normalize().multiplyScalar(w(i / n) / 2)
    pos.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z); tone.push(i / n, i / n)
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tone.flatMap((v) => [0.5, v]), 2)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
/** One red spider lily head (higanbana): narrow petals that curl right back, and long upswept stamens. */
function lily(full: boolean, seed: number) {
  const r = rng(seed), list: THREE.BufferGeometry[] = [], florets = full ? 7 : 6, up = new THREE.Vector3(0, 1, 0)
  for (let f = 0; f < florets; f++) {
    const a = (f / florets) * TAU + r() * 0.4, axis = new THREE.Vector3(Math.cos(a), 0.55 + 0.3 * r(), Math.sin(a)).normalize(), side = new THREE.Vector3().crossVectors(axis, up).normalize(), other = new THREE.Vector3().crossVectors(side, axis)
    const base = axis.clone().multiplyScalar(0.02), seg = full ? 5 : 3
    for (let k = 0; k < 6; k++) {
      const b = (k / 6) * TAU + r() * 0.3, o = side.clone().multiplyScalar(Math.cos(b)).addScaledVector(other, Math.sin(b)), L = lerp(0.052, 0.068, r()), pts: THREE.Vector3[] = []
      for (let i = 0; i <= seg; i++) { const t = i / seg, c = t * 3.5; pts.push(base.clone().addScaledVector(axis, (Math.sin(c) / 3.5) * L * 1.15).addScaledVector(o, ((1 - Math.cos(c)) / 3.5) * L * 1.35 + 0.003)) }
      list.push(ribbon(pts, (t) => 0.0085 * (0.6 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.6) * (full ? 1 : 1.5), axis))
    }
    if (full) for (let k = 0; k < 5; k++) {
      const b = (k / 5) * TAU + r(), o = side.clone().multiplyScalar(Math.cos(b)).addScaledVector(other, Math.sin(b)), L = lerp(0.085, 0.115, r()), pts: THREE.Vector3[] = []
      for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(base.clone().addScaledVector(axis, L * t).addScaledVector(o, 0.022 * t).addScaledVector(up, 0.05 * t * t)) }
      list.push(ribbon(pts, (t) => (t > 0.9 ? 0.0036 : 0.0013), o))
    }
  }
  return mergeGeometries(list)!
}
/** Renders one full flower into a small texture, used as an alpha-masked card for the distant ones. */
function lilyCard(r: THREE.WebGLRenderer, red: THREE.Material) {
  const rt = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), s = new THREE.Scene(), c = new THREE.OrthographicCamera(-0.15, 0.15, 0.2, -0.1, 0.1, 4), was = r.getClearAlpha()
  s.add(new THREE.Mesh(lily(true, 3), red), new THREE.HemisphereLight('#fff', '#400', 2.2)); c.position.set(0, 0.25, 2); c.lookAt(0, 0.03, 0)
  r.setClearAlpha(0); r.setRenderTarget(rt); r.clear(); r.render(s, c); r.setRenderTarget(null); r.setClearAlpha(was)
  const q = new THREE.PlaneGeometry(0.3, 0.3).translate(0, 0.05, 0), g = mergeGeometries([q, q.clone().rotateY(Math.PI / 2)])!
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7, emissive: '#ffffff', emissiveMap: rt.texture, emissiveIntensity: 0.12 }))
}
export function lilies(near: number, far: number, renderer: THREE.WebGLRenderer) {
  const group = new THREE.Group(), r = rng(17), stalkG = ribbon([0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(0.03 * t * t, t, 0)), () => 0.03, new THREE.Vector3(0, 0, 1))
  const red = enrich(new THREE.MeshStandardMaterial({ color: '#c00a05', roughness: 0.55, side: THREE.DoubleSide, emissive: '#5a0301', emissiveIntensity: 0.7 }), { through: 0.9 }), green = new THREE.MeshStandardMaterial({ color: '#1d2417', roughness: 0.8, side: THREE.DoubleSide }), card = lilyCard(renderer, red)
  const o = new THREE.Object3D(), spots: { p: THREE.Vector3; h: number; s: number; rot: number }[] = []
  for (let guard = 0; spots.length < near + far && guard < 20000; guard++) {
    const th = r() * TAU, rho = lerp(0.2, 0.7, r() ** 0.8), p = cragPoint(th, rho), d = Math.hypot(p.x, p.z)
    const right = smoothstep(p.x, -0.4, 0.9), keep = 0.12 + 0.88 * right + 0.35 * smoothstep(-p.z, 0.4, 1)
    if (d < 0.52 || (p.z > 0.1 && Math.abs(p.x) < 0.42) || r() > keep || noise(p.x * 1.8, p.z * 1.8, 31) < -0.25) continue
    spots.push({ p, h: lerp(0.04, 0.2, r() ** 1.4) * lerp(0.7, 1.15, right), s: lerp(0.75, 1.3, r()), rot: r() * TAU })
  }
  spots.sort((a, b) => b.p.z - a.p.z)
  const place = (g: THREE.BufferGeometry, m: THREE.Material, list: typeof spots, stalk: boolean) => {
    const im = new THREE.InstancedMesh(g, m, list.length)
    list.forEach((q, i) => { o.position.copy(q.p).y += stalk ? -0.03 : q.h; o.rotation.set((q.s - 1) * 0.5, q.rot, (q.h - 0.15) * 0.8); stalk ? (o.rotation.x = 0, o.rotation.z = 0, o.scale.set(0.35, q.h + 0.04, 0.35)) : o.scale.setScalar(q.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix) })
    im.castShadow = !stalk; im.receiveShadow = true; group.add(im)
  }
  place(lily(true, 3), red, spots.slice(0, near), false); place(card.geometry, card.material, spots.slice(near), false); place(stalkG, green, spots, true)
  return group
}

/** A card of maple leaves drawn once on a canvas; the alpha channel is the mask. */
let leafCard: THREE.CanvasTexture | undefined
function mapleLeaves() {
  if (leafCard) return leafCard
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d')!, r = rng(12), lobes = [0.45, 0.8, 1, 0.8, 0.45]
  for (let k = 0; k < 13; k++) {
    const s = lerp(46, 78, r()), a0 = r() * TAU, d = 170 * Math.sqrt(r()); c.save(); c.translate(N / 2 + Math.cos(k * 2.4) * d, N / 2 + Math.sin(k * 2.4) * d); c.rotate(a0)
    c.beginPath(); c.moveTo(0, s * 0.2)
    lobes.forEach((l, i) => { const a = lerp(-1.95, 1.95, i / 4), b = lerp(-1.95, 1.95, (i + 0.5) / 4), w = 0.17; c.quadraticCurveTo(Math.sin(a - w * 1.6) * l * 0.62 * s, -Math.cos(a - w * 1.6) * l * 0.62 * s, Math.sin(a) * l * s, -Math.cos(a) * l * s); c.quadraticCurveTo(Math.sin(a + w * 1.6) * l * 0.62 * s, -Math.cos(a + w * 1.6) * l * 0.62 * s, i < 4 ? Math.sin(b) * 0.3 * s : 0, i < 4 ? -Math.cos(b) * 0.3 * s : s * 0.2) })
    const v = lerp(0.55, 1, r()); c.fillStyle = `rgb(${255 * v},${225 * v},${215 * v})`; c.fill(); c.strokeStyle = `rgb(${120 * v},${90 * v},${84 * v})`; c.lineWidth = 2; c.beginPath(); for (const [i, l] of lobes.entries()) { const a = lerp(-1.95, 1.95, i / 4); c.moveTo(0, 0); c.lineTo(Math.sin(a) * l * s * 0.85, -Math.cos(a) * l * s * 0.85) } c.moveTo(0, 0); c.lineTo(0, s * 0.62); c.stroke(); c.restore()
  }
  leafCard = new THREE.CanvasTexture(cv); leafCard.colorSpace = THREE.SRGBColorSpace; leafCard.anisotropy = 4; return leafCard
}
/** Height of the crag at a point of its flat top. */
function ground(x: number, z: number) {
  const th = Math.atan2(x, z / 0.86), want = Math.hypot(x, z / 0.86); let lo = 0, hi = 0.62
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2, p = cragPoint(th, mid); if (Math.hypot(p.x, p.z / 0.86) < want) lo = mid; else hi = mid }
  return cragPoint(th, lo).y
}
/** An old maple rooted on the crag. The crown is grown by one rule applied to its own result: every limb bends, thins and splits into smaller copies of itself. */
export function maple(t: { planks_c: THREE.Texture; stone_n: THREE.Texture }, o: { seed: number; at: [number, number]; cards: number }) {
  const r = rng(o.seed), tree = new THREE.Group(), crown = new THREE.Group(), wood: THREE.BufferGeometry[] = [], tubes: THREE.BufferGeometry[] = [], tips: THREE.Vector3[] = [], X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  /** Tube with its own thickness along the way; `knots` twists ribs of old wood round it. */
  const limb = (pts: THREE.Vector3[], rad: (k: number) => number, seg: number, rs: number, knots = 0) => {
    const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, 1, rs), P = g.attributes.position, a = V(0, 0, 0)
    for (let i = 0; i < P.count; i++) { const k = Math.floor(i / (rs + 1)) / seg, q = ((i % (rs + 1)) / rs) * TAU; c.getPointAt(k, a); const w = rad(k) * (1 + knots * (0.5 * Math.sin(q * 3 + k * 7) + 0.3 * Math.sin(q * 5 - k * 11 + 1) + 0.5 * noise(k * 9 + Math.cos(q) * 1.5, Math.sin(q) * 1.5, o.seed))); P.setXYZ(i, a.x + (P.getX(i) - a.x) * w, a.y + (P.getY(i) - a.y) * w, a.z + (P.getZ(i) - a.z) * w) }
    g.computeVertexNormals(); return g
  }
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
    const n = 5, pts = [p.clone()], dirs = [d.clone()], q = p.clone(), v = d.clone()
    for (let i = 0; i < n; i++) { v.add(V((r() - 0.5) * 0.5, (r() - 0.5) * 0.45 - v.y * 0.1, (r() - 0.5) * 0.5)).normalize(); q.addScaledVector(v, len / n); pts.push(q.clone()); dirs.push(v.clone()); if (depth < 2) tips.push(q.clone()) }
    tubes.push(limb(pts, (k) => rad * lerp(1, depth ? 0.56 : 0.12, k), depth > 1 ? 10 : 5, depth > 1 ? 8 : 4, depth > 1 ? 0.14 : 0))
    if (!depth) return
    const kids = depth > 2 ? 3 : 4
    for (let k = 0; k < kids; k++) { const last = k === kids - 1, j = last ? n : Math.min(n - 1, 1 + Math.floor((k / kids) * (n - 1) + r())), e = dirs[j].clone().applyAxisAngle(Z, (r() - 0.5) * (last ? 0.3 : 1.4)).applyAxisAngle(X, (r() - 0.5) * (last ? 0.3 : 1.4)).normalize(); grow(pts[j], e, len * lerp(0.5, 0.72, r()), rad * (last ? 0.56 : lerp(0.4, 0.52, r())), depth - 1) }
  }
  const [x, z] = o.at, y = ground(x, z), fork = V(-0.08, 1.62 - y, 0.06), path = [V(-0.05, -0.2, 0), V(-0.02, 0.06, 0), V(0.1, 0.36, -0.04), V(0.11, 0.62, -0.02), V(-0.05, 0.88, 0.04), V(-0.12, 1.12, 0.07), V(-0.05, 1.38, 0.05), fork]
  wood.push(limb(path, (k) => (lerp(0.1, 0.058, k) + 0.085 * (1 - smoothstep(k, 0.05, 0.3))) * (1 + 0.16 * noise(k * 8, 3)), 72, 22, 0.24))
  for (let i = 0; i < 7; i++) { // roots grip the rock and follow its shape
    const a = (i / 7) * TAU + (r() - 0.5) * 0.5, L = lerp(0.26, 0.5, r()), pts = [V(Math.cos(a) * 0.05, 0.17, Math.sin(a) * 0.05)]; let b = a
    for (let k = 1; k <= 5; k++) { b += (r() - 0.5) * 0.7; const q = pts[k - 1].clone().add(V((Math.cos(b) * L) / 5, 0, (Math.sin(b) * L) / 5)); q.y = ground(x + q.x, z + q.z) - y + lerp(0.075, -0.03, k / 5); pts.push(q) }
    wood.push(limb(pts, (k) => lerp(0.062, 0.014, k), 16, 9, 0.2))
  }
  for (const [from, d, len, rad] of [[-0.03, V(0.62, 1, 0.2), 1.0, 0.043], [-0.2, V(-1, 0.72, 0.12), 1.15, 0.046], [-0.09, V(-0.3, 1, -0.3), 0.92, 0.036]] as const) grow(V(-0.1 * from, from, 0), d.clone().normalize(), len, rad, 3)
  const bark = enrich(new THREE.MeshStandardMaterial({ map: t.planks_c, color: '#43322b', normalMap: t.stone_n, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.92 }), { tri: 2.6, moss: 0.25 })
  const trunk = new THREE.Mesh(mergeGeometries(wood)!, bark), twigs = new THREE.Mesh(mergeGeometries(tubes)!, bark); trunk.castShadow = trunk.receiveShadow = true
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1, 2, 2), enrich(new THREE.MeshStandardMaterial({ map: mapleLeaves(), alphaTest: 0.42, alphaToCoverage: true, roughness: 0.6, side: THREE.DoubleSide }), { through: 0.9, flutter: true }), o.cards), h = new THREE.Object3D(), c = new THREE.Color(), dark = new THREE.Color('#1c0202'), card = 0.24, j = 0.45 * card
  { const P = im.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, -0.35 * (P.getX(i) ** 2 + P.getY(i) ** 2)); im.geometry.computeVertexNormals() }
  const open = tips.filter((p) => { const X = p.x + fork.x + x, Y = p.y + fork.y + y; return Y > (X > -0.75 ? 2.2 : 1.88) }) // clear of his hat and of the headline
  for (let i = 0; i < o.cards; i++) { h.position.copy(open[Math.floor(r() * open.length)]).add(V((r() - 0.5) * j * 2, (r() - 0.55) * j * 1.4, (r() - 0.5) * j * 2)); h.rotation.set((r() - 0.5) * 1.5 - 0.3, (r() - 0.5) * 2.2, r() * TAU); h.scale.setScalar(card * lerp(0.65, 1.25, r())); h.updateMatrix(); im.setMatrixAt(i, h.matrix); im.setColorAt(i, c.set('#a80f07').lerp(dark, r() ** 0.8 * 0.92)) }
  crown.position.copy(fork); crown.add(twigs, im); tree.add(trunk, crown); tree.position.set(x, y, z)
  return { tree, crown }
}

/** Five-storey pagoda, lit from inside. Far away, so detail stays at the level fog lets through. */
export function pagoda() {
  const roof: THREE.BufferGeometry[] = [], wall: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [], box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
  let y = 0.35; wall.push(box(3.9, 0.7, 3.9, 0, 0, 0)); const r = rng(5), glow = new THREE.Color(), room = (g: THREE.BufferGeometry, k: number) => { glow.setRGB(2.4, lerp(0.72, 0.98, r()), lerp(0.1, 0.24, r())).multiplyScalar(k); const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => glow.toArray()).flat(), 3)); return g }
  for (let i = 0; i < 5; i++) {
    const w = 2.5 - i * 0.24, h = 0.86 - i * 0.05, e = w / 2 + 0.78 - i * 0.04
    wall.push(box(w, h, w, 0, y + h / 2, 0), box(w + 0.5, 0.07, w + 0.5, 0, y + 0.03, 0))
    // No two paper screens are alike: some rooms are dark, some screens stand half open, lamps burn brighter or lower.
    for (let q = 0; q < 4; q++) for (let k = -1; k <= 1; k++) {
      const dim = r(), open = r() < 0.3 ? lerp(0.45, 0.7, r()) : 1, W = w * 0.2, x = k * w * 0.29, z = w / 2 + 0.012, turn = (q * Math.PI) / 2, H = h * lerp(0.44, 0.52, r())
      lit.push(room(box(W * open, H, 0.05, x + (r() < 0.5 ? -1 : 1) * W * (1 - open) * 0.5, y + h * 0.5, z).rotateY(turn), dim < 0.24 ? 0.07 : lerp(0.4, 1, dim)))
      for (const b of [-0.17, 0.17]) wall.push(box(0.022, H, 0.012, x + b * W, y + h * 0.5, z + 0.03).rotateY(turn)); wall.push(box(W, 0.02, 0.012, x, y + h * 0.56, z + 0.03).rotateY(turn))
    }
    for (let q = 0; q < 4; q++) for (let k = -3; k <= 3; k++) wall.push(box(0.03, 0.2, 0.03, (k * (w + 0.44)) / 6, y + 0.14, w / 2 + 0.23).rotateY((q * Math.PI) / 2))
    y += h // hipped roof with a sagging slope and lifted corners
    const N = 12, M = 6, pos: number[] = [], idx: number[] = []
    for (let q = 0; q < 4; q++) { const b = pos.length / 3, C = Math.cos((q * Math.PI) / 2), S = Math.sin((q * Math.PI) / 2); for (let v = 0; v <= M; v++) for (let u = 0; u <= N; u++) { const t = v / M, a = (u / N) * 2 - 1, R = lerp(i === 4 ? 0.06 : (w - 0.24) / 2, e, t), X = a * R, Y = y + (i === 4 ? 0.75 : 0.42) * (1 - t) ** 1.6 + 0.17 * Math.abs(a) ** 3.2 * t * t; pos.push(X * C + R * S, Y, -X * S + R * C) } for (let v = 0; v < M; v++) for (let u = 0; u < N; u++) { const a = b + v * (N + 1) + u, c = a + N + 1; idx.push(a, c, a + 1, a + 1, c, c + 1) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); roof.push(g)
    y += i === 4 ? 0.7 : 0.36
  }
  wall.push(new THREE.CylinderGeometry(0.03, 0.05, 1.9, 8).translate(0, y + 0.9, 0)); for (let i = 0; i < 7; i++) wall.push(new THREE.CylinderGeometry(0.14 - i * 0.008, 0.14 - i * 0.008, 0.035, 12).translate(0, y + 0.45 + i * 0.16, 0))
  const g = new THREE.Group(), add = (l: THREE.BufferGeometry[], m: THREE.Material) => g.add(new THREE.Mesh(mergeGeometries(l.map((x) => (x.index ? x : x)))!, m))
  add(roof, new THREE.MeshStandardMaterial({ color: '#1a2026', roughness: 0.75, side: THREE.DoubleSide })); add(wall, new THREE.MeshStandardMaterial({ color: '#3a0d09', roughness: 0.8 })); add(lit, new THREE.MeshBasicMaterial({ vertexColors: true }))
  return g
}
void clamp
