import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Rig, act, unrolled } from '../src/world/rig.ts'
// @ts-expect-error plain script without types
import { buildJoints } from '../scripts/standins/ronin.mjs'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const bones = Object.fromEntries(Object.entries(buildJoints() as Record<string, THREE.Matrix4>).map(([n, m]) => { const o = new THREE.Object3D(); m.decompose(o.position, o.quaternion, o.scale); return [n, o] }))
const rig = new Rig((n) => bones[n]!)
const moment = (t: number) => { const far = V(unrolled(t) * 1.14 + 0.012, 0, 0.03), x = act(t, -0.3, rig.drawn, far); rig.pose(x); return { x, far } }
const steps = Array.from({ length: 301 }, (_, i) => i / 100)
/** Distance from a point to the line through a frame's origin along one of its axes. */
const off = (p: THREE.Vector3, m: THREE.Matrix4, axis: THREE.Vector3, shift = V(0, 0, 0)) => { const o = shift.clone().applyMatrix4(m), d = axis.clone().transformDirection(m), q = p.clone().sub(o); return q.addScaledVector(d, -q.dot(d)).length() }
const Y = V(0, 1, 0), Z = V(0, 0, 1)

test('both arms reach every pose', () => { for (const t of steps) { moment(t); assert.ok(rig.miss <= 1e-6, `out of reach by ${rig.miss} at ${t}`) } })
test('hands stay on hilt, scabbard and scroll', () => {
  for (const t of steps) {
    const { x, far } = moment(t), hand = (q: string) => V(0, 0, 0).setFromMatrixPosition(bones[`${q}_hand`]!.matrix)
    if (t <= 1) assert.ok(off(hand('R'), x.katana, Z) < 0.001, `right hand off the hilt at ${t}`)
    if (t <= 1.5) assert.ok(off(hand('L'), x.saya, Z) < 0.001, `left hand off the scabbard at ${t}`)
    if (t >= 1.5) assert.ok(off(hand('R'), x.scroll, Y) < 0.001, `right hand off the scroll at ${t}`)
    if (t >= 1.95) assert.ok(off(hand('L'), x.scroll, Y, far) < 0.001, `left hand off the outer roller at ${t}`)
  }
})
test('the blade enters the scabbard along its curve and the guard ends on the mouth', () => {
  for (const t of steps.filter((q) => q >= 0.5 && q <= 1)) { const { x } = moment(t), rel = x.saya.clone().invert().multiply(x.katana), tip = V(0, -0.0416 * 0.735 ** 2, -0.735).applyMatrix4(rel); assert.ok(Math.abs(tip.x) < 1e-6 && Math.abs(tip.y + 0.0416 * tip.z ** 2) < 0.002, `tip leaves the scabbard at ${t}`) }
  const { x } = moment(1); assert.ok(V(0, 0, 0).setFromMatrixPosition(x.katana).distanceTo(V(0, 0, 0).setFromMatrixPosition(x.saya)) < 1e-6)
})
test('nothing jumps between neighbouring moments', () => { let last: number[] | null = null; for (const t of steps) { moment(t); const now = ['L_hand', 'R_hand', 'L_fore', 'R_fore', 'katana', 'saya'].flatMap((n) => V(0, 0, 0).setFromMatrixPosition(bones[n]!.matrix).toArray()); if (last) assert.ok(Math.max(...now.map((v, i) => Math.abs(v - last![i]!))) < 0.075, `jump at ${t}`); last = now } })
