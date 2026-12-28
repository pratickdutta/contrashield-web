// Geometry helpers for the stand-in models. Units are metres, Y is up, figures face +Z.
import * as THREE from 'three'
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { meshopt, prune, reorder, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { stat, rename } from 'node:fs/promises'

export { THREE, BGU }
export const V = (x, y, z) => new THREE.Vector3(x, y, z)
export const { clamp, lerp, smoothstep, degToRad: rad } = THREE.MathUtils
export const TAU = Math.PI * 2

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
export function noise(x, y = 0, z = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const f = (t) => t * t * (3 - 2 * t), fx = f(x - ix), fy = f(y - iy), fz = f(z - iz)
  const c = (a, b, d) => hash(ix + a, iy + b, iz + d), l = lerp
  return l(l(l(c(0, 0, 0), c(1, 0, 0), fx), l(c(0, 1, 0), c(1, 1, 0), fx), fy), l(l(c(0, 0, 1), c(1, 0, 1), fx), l(c(0, 1, 1), c(1, 1, 1), fx), fy), fz) * 2 - 1
}
export const fbm = (x, y, z, o = 4) => { let a = 0.5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5 } return s }

/** Parametric surface. f(u, v) returns [x, y, z]. uv is in metres when su and sv are lengths. */
export function surf(f, nu, nv, su = 1, sv = 1, flip = false) {
  const pos = [], uv = [], idx = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv)); uv.push((i / nu) * su, (j / nv) * sv) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c)
  }
  return make(pos, uv, idx)
}
export function make(pos, uv, idx) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return smooth(g)
}

/** Vertex normals that ignore uv seams: coincident vertices share one normal. */
export function smooth(g) {
  g.computeVertexNormals()
  const p = g.attributes.position, n = g.attributes.normal, map = new Map()
  const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`
  for (let i = 0; i < p.count; i++) { const k = key(i), v = map.get(k) ?? map.set(k, V(0, 0, 0)).get(k); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i) }
  for (let i = 0; i < p.count; i++) { const v = map.get(key(i)), l = v.length() || 1; n.setXYZ(i, v.x / l, v.y / l, v.z / l) }
  return g
}
/** Hard edges above the crease angle, for lacquer, wood and stone. */
export const crease = (g, deg = 35) => BGU.mergeVertices(BGU.toCreasedNormals(g.index ? g.toNonIndexed() : g, rad(deg)), 1e-5)

/** A plate with thickness: front follows f, back sits t behind it along the normal. */
export function slab(f, nu, nv, t, su = 1, sv = 1, deg = 40) {
  const front = surf(f, nu, nv, su, sv), n = front.attributes.normal, p = front.attributes.position
  const back = front.clone(), bp = back.attributes.position
  for (let i = 0; i < p.count; i++) bp.setXYZ(i, p.getX(i) - n.getX(i) * t, p.getY(i) - n.getY(i) * t, p.getZ(i) - n.getZ(i) * t)
  const fi = Array.from(front.index.array)
  back.setIndex(fi.map((_, k) => fi[k - (k % 3) + [0, 2, 1][k % 3]]))
  const W = nu + 1, ring = []
  for (let i = 0; i < nu; i++) ring.push(i)
  for (let j = 0; j < nv; j++) ring.push(j * W + nu)
  for (let i = nu; i > 0; i--) ring.push(nv * W + i)
  for (let j = nv; j > 0; j--) ring.push(j * W)
  const pos = [], uv = [], idx = [], u = front.attributes.uv
  ring.push(ring[0])
  ring.forEach((k, i) => {
    pos.push(p.getX(k), p.getY(k), p.getZ(k), bp.getX(k), bp.getY(k), bp.getZ(k))
    uv.push(u.getX(k), u.getY(k), u.getX(k) + t, u.getY(k) + t)
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
  })
  return crease(BGU.mergeGeometries([front, back, make(pos, uv, idx)]), deg)
}

/** Tube along points with a radius function; uv.x runs round the tube, uv.y is metres along it. */
export function tube(points, radius, nr = 10, { closedEnds = true, flat = 1, samples } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
  const n = samples ?? Math.max(4, points.length * 4), fr = curve.computeFrenetFrames(n, false), L = curve.getLength()
  const pos = [], uv = [], idx = []
  for (let j = 0; j <= n; j++) {
    const t = j / n, c = curve.getPointAt(t), r = typeof radius === 'function' ? radius(t) : radius
    for (let i = 0; i <= nr; i++) {
      const a = (i / nr) * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r * flat, N = fr.normals[j], B = fr.binormals[j]
      pos.push(c.x + N.x * x + B.x * y, c.y + N.y * x + B.y * y, c.z + N.z * x + B.z * y)
      uv.push(i / nr, t * L)
    }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, c = a + nr + 1; idx.push(a, a + 1, c, a + 1, c + 1, c) }
  if (closedEnds) for (const [row, flip] of [[0, true], [n, false]]) {
    const c = curve.getPointAt(row / n), k = pos.length / 3
    pos.push(c.x, c.y, c.z); uv.push(0.5, 0)
    for (let i = 0; i < nr; i++) { const a = row * (nr + 1) + i; flip ? idx.push(k, a + 1, a) : idx.push(k, a, a + 1) }
  }
  return make(pos, uv, idx)
}

/** profile: [[r, y], ...] from bottom to top; shape(angle, r, y) may bend it into a new [r, y]. */
export function lathe(profile, seg = 48, shape = null) {
  const L = [0]; for (let i = 1; i < profile.length; i++) L.push(L[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]))
  const pos = [], uv = [], idx = [], rm = Math.max(...profile.map((p) => p[0]))
  profile.forEach(([r0, y0], j) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, [r, y] = shape ? shape(a, r0, y0) : [r0, y0]; pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push((i / seg) * TAU * rm, L[j]) } })
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, c = a + seg + 1; idx.push(a, a + 1, c, a + 1, c + 1, c) }
  return make(pos, uv, idx)
}
export function box(w, h, d, bevel = 0.004) {
  const s = new THREE.Shape(), x = w / 2 - bevel, y = h / 2 - bevel
  s.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1 })
  g.translate(0, 0, -d / 2 + bevel)
  return BGU.mergeVertices(BGU.toCreasedNormals(g, rad(50)), 1e-5)
}
export const merge = (list) => BGU.mergeGeometries(list.filter(Boolean).map((g) => {
  const c = new THREE.BufferGeometry()
  for (const k of ['position', 'normal', 'uv']) c.setAttribute(k, new THREE.BufferAttribute(new Float32Array(g.attributes[k].array), g.attributes[k].itemSize))
  c.setIndex(g.index ? Array.from(g.index.array) : [...Array(g.attributes.position.count).keys()])
  return c
}))
export const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => g.clone().applyMatrix4(new THREE.Matrix4().compose(
  V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s)))

/** Ray-traced occlusion per vertex, stored in COLOR_0 red. groups(part) picks which parts can shade it. */
export function bakeAO(parts, { rays = 40, dist = 0.7, floor = null, seed = 1, groups = () => parts } = {}) {
  if (process.env.FAST) rays = 3
  const r = rng(seed), dirs = []
  for (let i = 0; i < rays; i++) { const u = (i + 0.5) / rays, a = i * 2.399963, s = Math.sqrt(u); dirs.push(V(Math.cos(a) * s, Math.sin(a) * s, Math.sqrt(1 - u))) }
  const bvhs = new Map(), ray = new THREE.Ray(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), Z = V(0, 0, 1), n = V(0, 0, 0)
  for (const part of parts) {
    const sees = groups(part).filter((p) => !p.noOcclude), k = sees.map((p) => p.name).join()
    const bvh = bvhs.get(k) ?? bvhs.set(k, new MeshBVH(merge(sees.map((p) => p.geometry)))).get(k)
    const P = part.geometry.attributes.position, N = part.geometry.attributes.normal, c = new Float32Array(P.count * 3)
    for (let i = 0; i < P.count; i++) {
      n.fromBufferAttribute(N, i); q.setFromUnitVectors(Z, n); spin.setFromAxisAngle(n, r() * TAU)
      let o = 0
      for (const dir of dirs) {
        ray.direction.copy(dir).applyQuaternion(q).applyQuaternion(spin)
        ray.origin.fromBufferAttribute(P, i).addScaledVector(n, 0.0015)
        const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, dist)
        let t = h ? h.distance : Infinity
        if (floor !== null && ray.direction.y < 0) t = Math.min(t, Math.max(0, (floor - ray.origin.y) / ray.direction.y))
        if (t < dist) o += 1 - (t / dist) ** 0.6 * 0.8
      }
      c.fill(clamp(1 - o / rays, 0.02, 1), i * 3, i * 3 + 3)
    }
    part.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3))
  }
  return parts
}

/** parts: {name, geometry, material, morphs?}. Writes a meshopt GLB whose materials are only names. */
export async function writeGLB(file, parts, textures = {}, joints = null, extras = {}) {
  await MeshoptEncoder.ready
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), mats = new Map()
  const tex = (name, image) => doc.createTexture(name).setImage(image).setMimeType('image/webp')
  let tris = 0
  const names = Object.keys(joints ?? {}), rig = joints && doc.createSkin('rig')
  if (rig) { for (const n of names) { const node = doc.createNode(`joint_${n}`).setMatrix(joints[n].toArray()); if (n === 'body') node.setExtras(extras); scene.addChild(node); rig.addJoint(node) } rig.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(new Float32Array(names.flatMap((n) => joints[n].clone().invert().toArray()))).setBuffer(buf)) }
  if (Object.keys(textures).length) doc.createExtension(EXTTextureWebP).setRequired(true)
  for (const { name, geometry: g, material, morphs, skin } of parts) {
    if (!mats.has(material)) {
      const m = doc.createMaterial(material).setRoughnessFactor(0.6).setMetallicFactor(0), t = textures[material]
      if (t?.map) m.setBaseColorTexture(tex(`${material}_map`, t.map))
      if (t?.normal) m.setNormalTexture(tex(`${material}_normal`, t.normal))
      if (t?.orm) m.setMetallicRoughnessTexture(tex(`${material}_orm`, t.orm)).setRoughnessFactor(1)
      mats.set(material, m)
    }
    const prim = doc.createPrimitive().setMaterial(mats.get(material))
    const acc = (a, type) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf)
    prim.setAttribute('POSITION', acc(new Float32Array(g.attributes.position.array), 'VEC3'))
    prim.setAttribute('NORMAL', acc(new Float32Array(g.attributes.normal.array), 'VEC3'))
    prim.setAttribute('TEXCOORD_0', acc(new Float32Array(g.attributes.uv.array), 'VEC2'))
    if (g.attributes.color) prim.setAttribute('COLOR_0', acc(new Float32Array(g.attributes.color.array), 'VEC3'))
    if (skin) { // up to four joints per point
      const P = g.attributes.position, J = new Uint8Array(P.count * 4), Q = new Float32Array(P.count * 4)
      for (let i = 0; i < P.count; i++) skin(P.getX(i), P.getY(i), P.getZ(i)).forEach(([n, w], k) => { if (w > 0) { J[i * 4 + k] = names.indexOf(n); Q[i * 4 + k] = w } })
      prim.setAttribute('JOINTS_0', acc(J, 'VEC4')).setAttribute('WEIGHTS_0', acc(Q, 'VEC4'))
    }
    prim.setIndices(acc(new Uint32Array(g.index.array), 'SCALAR'))
    for (const [k, arr] of Object.entries(morphs ?? {})) prim.addTarget(doc.createPrimitiveTarget(k).setAttribute('POSITION', acc(arr, 'VEC3')))
    const mesh = doc.createMesh(name).addPrimitive(prim)
    if (morphs) mesh.setWeights(Object.keys(morphs).map(() => 0)).setExtras({ targetNames: Object.keys(morphs) })
    scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin ? rig : null)); tris += g.index.count / 3
  }
  await doc.transform(weld(), prune({ keepAttributes: true, keepLeaves: true }), reorder({ encoder: MeshoptEncoder }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeNormal: 10, quantizeTexcoord: 13 }))
  const part = file.replace(/\.glb$/, '.part.glb') // written whole, then swapped in, so a running dev server never reads half a file
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(part, doc)
  await rename(part, file)
  console.log(file.split(/[\\/]/).pop().padEnd(18), `${Math.round(tris)} tris`, `${((await stat(file)).size / 1e6).toFixed(2)} MB`)
}
