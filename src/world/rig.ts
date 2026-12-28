import * as THREE from 'three'

// He draws, sheathes, takes the scroll and opens it. The whole act follows from one number, so it runs backwards as well:
// 0 blade drawn, 1 sheathed, 2 closed scroll held in front, 3 scroll open.
const { clamp, lerp, smoothstep: ss } = THREE.MathUtils
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), Z = V(0, 0, 1)
type Side = 'L' | 'R'
/** A fist round a rod: rod centre, direction of the thumb along the rod, where the elbow should point, 0 closed to 1 open. */
interface Hold { p: THREE.Vector3; thumb: THREE.Vector3; pole: THREE.Vector3; open: number }
export interface Act { saya: THREE.Matrix4; katana: THREE.Matrix4; scroll: THREE.Matrix4; R: Hold; L: Hold }

/** Length of the blade, and how strongly blade and scabbard curve (y = -CURVE z²). Same numbers as sword() in scripts/standins/ronin.mjs. */
const BLADE = 0.735, CURVE = 0.0416, WRIST = V(0.022, 0.029, -0.15).multiplyScalar(1.14)
/** How far apart the rollers are once both hands hold one. The scroll stays shut until then. */
const TAB = 0.084

const put = (p: THREE.Vector3, z: THREE.Vector3, up = UP) => { const c = z.clone().normalize(), a = V(0, 0, 0).crossVectors(up, c).normalize(); return new THREE.Matrix4().makeBasis(a, V(0, 0, 0).crossVectors(c, a), c).setPosition(p) }
const turn = (m: THREE.Matrix4) => new THREE.Quaternion().setFromRotationMatrix(m), at = (m: THREE.Matrix4) => V(0, 0, 0).setFromMatrixPosition(m)
const mix = (a: THREE.Matrix4, b: THREE.Matrix4, t: number) => new THREE.Matrix4().compose(at(a).lerp(at(b), t), turn(a).slerp(turn(b), t), V(1, 1, 1))
/** Quadratic curves through a guide in the middle, for hands and for directions. */
const curve = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, t: number) => a.clone().lerp(b, t).lerp(b.clone().lerp(c, t), t)
const swing = (a: THREE.Quaternion, b: THREE.Quaternion, c: THREE.Quaternion, t: number) => a.clone().slerp(b, t).slerp(b.clone().slerp(c, t), t)
const aim = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize()), t)).normalize()
/** The sword pulled `s` metres out of the scabbard, along their common curve. */
const pulled = (saya: THREE.Matrix4, s: number) => saya.clone().multiply(new THREE.Matrix4().makeRotationX(2 * CURVE * s).setPosition(0, -CURVE * s * s, s))

/** The scabbard as he wears it (WORN.empty in scripts/standins/ronin.mjs), and with its mouth turned to meet the blade. */
const BELT = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.42, -0.35, 0.12, 'YXZ')).setPosition(0.165, 0.965, 0.205), SAYA = [BELT, put(V(0.2, 0.995, 0.1), V(-0.86, 0.15, 0.49)), BELT]
const ALIGN = pulled(SAYA[1], BLADE + 0.025), SWEEP = turn(put(V(0, 0, 0), V(-0.35, -0.6, -0.4), V(0.9, 0.1, 0.1))), HILT = V(0, 0, 0.062)
/** Scroll frame: y along the rollers towards his grip, x the way it opens, z towards the reader. */
const tucked = (p: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) => { const b = y.clone().normalize(), a = V(0, 0, 0).crossVectors(b, z).normalize(); return new THREE.Matrix4().makeBasis(a, b, V(0, 0, 0).crossVectors(a, b)).setPosition(p) }
const HIP = tucked(V(-0.2, 0.97, 0.15), V(-0.1, 0.95, 0.3), V(0, -0.3, 0.95)), OUT = tucked(V(-0.42, 1.12, 0.4), V(-0.08, 0.9, 0.42), V(0, -0.42, 0.9)), RAISED = tucked(V(-0.46, 1.15, 0.38), UP, Z)
const POLE = { drawn: V(-0.35, -0.1, -0.93), align: V(-0.55, -0.8, -0.2), worn: V(-0.8, -0.55, 0.35), hip: V(-0.55, -0.3, -0.8), front: V(-0.7, -0.7, -0.15), saya: V(0.65, -0.1, -0.75), left: V(0.7, -0.7, -0.15) }

/** How far the paper is unrolled, 0 to 1. */
export const unrolled = (t: number) => (t < 2 ? TAB * ss(t, 1.84, 1.96) : lerp(TAB, 1, ss(t, 2, 3)))

/** Everything he holds, for one moment. yaw: heading of the body, so the open scroll faces the reader. far: the outer roller in the scroll's frame. */
export function act(t: number, yaw: number, drawn: THREE.Matrix4, far: THREE.Vector3): Act {
  // sword and scabbard
  const a = ss(t, 0, 0.5), b = clamp((t - 0.5) * 2, 0, 1), saya = t < 0.5 ? mix(SAYA[0], SAYA[1], a) : mix(SAYA[1], SAYA[2], ss(b, 0.12, 0.84))
  let katana: THREE.Matrix4
  if (t < 0.5) { const q = swing(turn(drawn), SWEEP, turn(ALIGN), a), p = curve(HILT.clone().applyMatrix4(drawn), V(-0.6, 0.95, 0.4), HILT.clone().applyMatrix4(ALIGN), a); katana = new THREE.Matrix4().compose(p.sub(HILT.clone().applyQuaternion(q)), q, V(1, 1, 1)) }
  else katana = pulled(saya, (BLADE + 0.025) * (1 - 0.95 * ss(b, 0, 0.86) - 0.05 * ss(b, 0.94, 1))) // a short rest, then the guard clicks home
  // scroll
  const c = clamp(t - 1, 0, 1), scene = new THREE.Matrix4().makeRotationY(-yaw), front = scene.clone().multiply(new THREE.Matrix4().setPosition(-far.x / 2, 1.13, 0.43))
  const pull = ss(c, 0.5, 0.72), scroll = c < 0.72 ? mix(HIP, OUT, pull).setPosition(curve(at(HIP), V(-0.34, 1.06, 0.36), at(OUT), pull)) : c < 0.86 ? mix(OUT, RAISED, ss(c, 0.72, 0.86)) : mix(RAISED, front, ss(c, 0.86, 1))
  // right hand: hilt, then scroll
  const hilt = HILT.clone().applyMatrix4(katana), tip = V(0, 0, -1).transformDirection(katana), top = at(scroll), up = V(0, 1, 0).transformDirection(scroll), go = ss(c, 0.1, 0.42)
  const poleR = t < 0.5 ? POLE.drawn.clone().normalize().lerp(POLE.align, a) : t < 1 ? POLE.align.clone().lerp(POLE.worn, ss(b, 0.3, 0.8)) : c < 0.5 ? POLE.worn.clone().lerp(POLE.hip, go) : POLE.hip.clone().lerp(POLE.front, ss(c, 0.62, 0.95))
  const R: Hold = { p: c < 0.42 ? curve(hilt, V(-0.2, 1.0, 0.46), top, go) : top, thumb: c < 0.42 ? aim(aim(tip, UP, go), aim(UP, up, go), go) : up, // the hand turns over, thumb up on the way
    pole: poleR, open: ss(c, 0, 0.1) * (1 - ss(c, 0.42, 0.5)) }
  // left hand: scabbard, then the outer roller
  const koi = V(0, 0, -lerp(0.29, 0.06, ss(t, 0, 0.36))).applyMatrix4(saya), mouth = V(0, 0, 1).transformDirection(saya), roller = far.clone().applyMatrix4(scroll), come = ss(c, 0.58, 0.94)
  const L: Hold = { p: c < 0.94 ? curve(koi, V(0.42, 1.08, 0.46), roller, come) : roller, thumb: c < 0.94 ? aim(mouth, up, come) : up, pole: POLE.saya.clone().lerp(POLE.left, come), open: ss(c, 0.5, 0.58) * (1 - ss(c, 0.93, 1)) }
  return { saya, katana, scroll, R, L }
}

/** Arm axis, the side that faces down, and the third axis. `hang` keeps the second axis vertical, for loose cloth. "Down" leans inwards and back, a direction no arm takes here, so sleeves never spin. */
function frame(q: Side, dir: THREE.Vector3, hang: boolean) {
  const d = dir.clone().normalize(), down = V(q === 'L' ? -0.4 : 0.4, -1, -0.4).normalize(), s = down.dot(d), n = down.addScaledVector(d, -s); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize()
  const side = V(0, 0, 0).crossVectors(d, n), k = clamp(s, -0.835, 0.835); return new THREE.Matrix4().makeBasis(d, hang ? n.multiplyScalar(Math.sqrt(1 - k * k)).addScaledVector(d, k) : n, side)
}
interface Arm { q: Side; S: THREE.Vector3; a: number; b: number; inv: THREE.Matrix4[]; mid: THREE.Matrix4; tip: THREE.Matrix4; thumb: THREE.Matrix4 }

/** Two-bone arms solved from the hands: the hand always sits on what it holds, the arm follows. */
export class Rig {
  readonly drawn: THREE.Matrix4
  /** Metres by which the last pose was out of reach; the tests keep it at zero. */
  miss = 0
  readonly elbows: Record<Side, THREE.Vector3> = { L: V(0, 0, 0), R: V(0, 0, 0) }; readonly wrists: Record<Side, THREE.Vector3> = { L: V(0, 0, 0), R: V(0, 0, 0) }; readonly shoulders: Record<Side, THREE.Vector3> = { L: V(0, 0, 0), R: V(0, 0, 0) }
  private arms: Arm[]; private bone: (n: string) => THREE.Object3D
  constructor(bone: (name: string) => THREE.Object3D) {
    this.bone = bone; const rest = (n: string) => { const o = bone(n); o.updateMatrix(); return o.matrix.clone() }; this.drawn = rest('katana')
    this.arms = (['L', 'R'] as const).map((q) => {
      const H = rest(`${q}_hand`), S = at(rest(`${q}_upper`)), E = at(rest(`${q}_fore`)), W = this.wrist(q).applyMatrix4(H), u = E.clone().sub(S), f = W.clone().sub(E), local = (n: string) => H.clone().invert().multiply(rest(`${q}_${n}`))
      return { q, S, a: u.length(), b: f.length(), inv: [frame(q, u, false), frame(q, f, false), frame(q, u, true), frame(q, f, true)].map((m) => m.invert()), mid: local('mid'), tip: rest(`${q}_mid`).invert().multiply(rest(`${q}_tip`)), thumb: local('thumb') }
    })
    for (const n of ['body', 'saya', 'katana', ...['L', 'R'].flatMap((q) => ['upper', 'fore', 'upperH', 'foreH', 'hand', 'mid', 'tip', 'thumb'].map((k) => `${q}_${k}`))]) bone(n).matrixAutoUpdate = false
  }
  private wrist(q: Side) { const w = WRIST.clone(); if (q === 'R') w.x *= -1; return w }
  pose(x: Act) {
    const set = (n: string, m: THREE.Matrix4) => { const o = this.bone(n); o.matrix.copy(m); o.matrixWorldNeedsUpdate = true }; this.miss = 0
    set('saya', x.saya); set('katana', x.katana)
    for (const arm of this.arms) {
      const { q } = arm, h = x[q], reach = h.p.clone().sub(arm.S), S = arm.S.clone().addScaledVector(reach.clone().setY(reach.y * 0.3).normalize(), 0.06 * ss(reach.length(), 0.5, 0.74)) // the shoulder follows a long reach
      let E = S.clone().add(h.pole.clone().setLength(arm.a)), W = E, H = new THREE.Matrix4(); const X = h.thumb.clone().normalize().multiplyScalar(q === 'L' ? -1 : 1)
      for (let i = 0; i < 12; i++) { // the wrist hangs on the forearm and the forearm on the wrist: a few rounds settle it
        const z = h.p.clone().sub(E), c = z.addScaledVector(X, -z.dot(X)).normalize(); H = new THREE.Matrix4().makeBasis(X, V(0, 0, 0).crossVectors(c, X), c).setPosition(h.p); W = this.wrist(q).applyMatrix4(H)
        const d = W.clone().sub(S), l = d.length(), m = (arm.a + arm.b) * 0.998, D = Math.min(l, m); d.normalize(); if (i === 11) this.miss = Math.max(this.miss, l - m)
        const k = (arm.a ** 2 - arm.b ** 2 + D * D) / (2 * D), n = h.pole.clone().addScaledVector(d, -h.pole.dot(d)).normalize(); E = S.clone().addScaledVector(d, k).addScaledVector(n, Math.sqrt(Math.max(0, arm.a ** 2 - k * k)))
      }
      this.elbows[q].copy(E); this.wrists[q].copy(W); this.shoulders[q].copy(S)
      const u = E.clone().sub(S), f = W.clone().sub(E); [['upper', u, S, false], ['fore', f, E, false], ['upperH', u, S, true], ['foreH', f, E, true]].forEach(([n, d, p, hang], i) => set(`${q}_${n}`, frame(q, d as THREE.Vector3, hang as boolean).multiply(arm.inv[i]).setPosition(p as THREE.Vector3)))
      const o = h.open, bend = (r: number) => new THREE.Matrix4().makeRotationX(r), M = H.clone().multiply(arm.mid).multiply(bend(-0.4 * o))
      set(`${q}_hand`, H); set(`${q}_mid`, M); set(`${q}_tip`, M.clone().multiply(arm.tip).multiply(bend(-0.95 * o))); set(`${q}_thumb`, H.clone().multiply(arm.thumb).multiply(bend(-0.55 * o)))
    }
  }
}
