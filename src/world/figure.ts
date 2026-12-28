import * as THREE from 'three'
import { adoptMasks, figureMaterials } from './materials'
import type { Textures } from './assets'
import { Emaki } from './props'
import { Rig, act, unrolled } from './rig'
import { Strands, type Tie } from './strands'

/** The coded ronin stands turned towards screen left. Must match YAW in scripts/standins/ronin.mjs. */
export const YAW = -0.8
/** NECK: pivot of the head. EYE: height of the eyes. BOW: how far he bows his head at rest. */
const NECK = new THREE.Vector3(0, 1.5, 0.012), EYE = 1.64, BOW = 0.36
const { clamp, lerp } = THREE.MathUtils, UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3()

/** Critically damped spring: starts from rest, so a turn gathers speed before it slows down, and never overshoots. v[i] keeps the speed. */
const ease = (x: number, to: number, w: number, v: number[], i: number, dt: number) => { const o = x - to, q = (v[i] + w * o) * dt, e = Math.exp(-w * dt); v[i] = (v[i] - w * q) * e; return to + (o + q) * e }

/** Splits the model into body and head, and turns both after the cursor within natural limits. */
export class Figure extends THREE.Group {
  readonly head = new THREE.Group()
  readonly body: THREE.Group
  private aim = new THREE.Vector2(); private live = 0
  /** 1 = follows the cursor fully. Scenes that align page text to the scroll lower the body part. */
  follow = 1; bodyFollow = 1
  /** Heading of the body before it follows anything. */
  rest = YAW
  /** Present when the model brings its joints; a plain model simply stands. */
  readonly rig: Rig | null; private scroll: Emaki | null = null
  private strands: Strands | null = null; private readonly mats: Record<string, THREE.Material>
  private yaw = 0; private pitch = 0; private turn = 0; private v = [0, 0, 0]

  constructor(gltf: THREE.Group, t: Textures) {
    super(); this.body = gltf
    const M = (this.mats = figureMaterials(t)), meshes: THREE.Mesh[] = []
    gltf.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh) })
    const joint = (n: string) => gltf.getObjectByName(`joint_${n}`)!; this.rig = joint('katana') ? new Rig(joint) : null
    this.head.position.copy(NECK); gltf.add(this.head)
    gltf.updateMatrixWorld(true)
    for (const m of meshes) {
      const name = (m.material as THREE.Material).name
      adoptMasks(m.geometry); m.material = M[name] ?? m.material; m.castShadow = m.receiveShadow = true; m.frustumCulled = false
      if (m.name.startsWith('head_')) { this.head.attach(m); m.layers.set(1) }
      if (m.name.startsWith('oni_')) { this.head.attach(m); m.layers.set(2) }
    }
    this.head.scale.setScalar(0.95) // a slightly smaller head makes the body read bigger
    this.add(gltf); this.rotation.y = YAW; this.scale.setScalar(1.05)
  }
  /** Gives him the scroll, kept inside his robe until he draws it, and everything that hangs loose from him. */
  carry(e: Emaki) {
    this.scroll = e; e.matrixAutoUpdate = false; e.visible = false; this.add(e); if (!this.rig) return
    const on = (n: string) => this.body.getObjectByName(`joint_${n}`)!, ties: Tie[] = [...((on('body').userData.ties ?? []) as Tie[]), ...e.ends.map((_, i) => ({ on: `scroll${i}`, kind: 'redCord' as const, p: [0, Emaki.FOOT, 0] as [number, number, number], len: 0.24, wide: 0.003, lift: 0.8, seed: 1.3 + 2 * i }))]
    this.updateMatrixWorld(true); this.strands = new Strands(ties, (t) => (t.on === 'body' ? this.body : t.on === 'head' ? this.head : t.on === 'saya' ? on('saya') : e.ends[+t.on.slice(6)]), this.body, this.mats); this.add(this.strands)
  }
  /** Direction of the wind for his present heading: always from his front right, as his robe was draped. */
  blow(o: THREE.Vector3) { return o.set(1, 0.06, -0.12).normalize().applyAxisAngle(UP, this.rest - YAW) }
  /** Moves everything that hangs loose. Call after update() and perform(). */
  fly(T: number, dt: number, still: boolean) {
    if (!this.strands || !this.rig || !this.visible) return
    const { shoulders: s, elbows: e, wrists: w } = this.rig; this.updateMatrixWorld(true)
    this.strands.step(T, dt, this.blow(DIR), this, [[s.R, e.R], [e.R, w.R], [s.L, e.L], [e.L, w.L]], still)
  }
  /** Puts arms, sword and scroll where they are at moment t of the act (see rig.ts). Returns how far the scroll is open. */
  perform(t: number, time: number, wind: number) {
    const k = unrolled(t), e = this.scroll; if (!this.rig || !e) return 0
    e.open(k, time, wind); const x = act(t, this.rest, this.rig.drawn, e.outer); this.rig.pose(x); e.visible = t > 1.41; e.matrix.copy(x.scroll); // inside his robe until his hand closes on it
    e.matrixWorldNeedsUpdate = true; return k
  }
  /** ndc in -1..1, y up. Pass null when there is no pointer: he returns to his own gaze. */
  look(ndc: THREE.Vector2 | null) { if (ndc) this.aim.copy(ndc); this.live = ndc ? 1 : 0 }

  update(dt: number, camera: THREE.PerspectiveCamera) {
    const k = this.live * this.follow, e = this.getWorldPosition(new THREE.Vector3()), dx = camera.position.x - e.x, dz = camera.position.z - e.z
    const front = Math.atan2(dx, dz), slope = Math.atan2(e.y + EYE * this.scale.y - camera.position.y, Math.hypot(dx, dz)) // slope: how steeply the camera looks up at his eyes
    const world = front + lerp(-0.42, clamp(this.aim.x * 0.62 - 0.1, -0.7, 0.5), k)
    this.turn = ease(this.turn, clamp(this.aim.x, -1, 1) * 0.12 * k * this.bodyFollow, 3.2, this.v, 0, dt)
    this.yaw = ease(this.yaw, clamp(world - this.rest - this.turn, -0.8, 1.15), 6, this.v, 1, dt)
    // The front brim sits 1 degree above his eye line. He always bows further than the camera looks up, so the hat hides his eyes.
    const off = Math.cos(this.rest + this.turn + this.yaw - front), least = (Math.max(0, slope) + 0.13) / Math.max(0.6, off)
    this.pitch = Math.max(ease(this.pitch, clamp(Math.max(BOW - this.aim.y * 0.07 * k, least), 0.28, 0.7), 6, this.v, 2, dt), Math.min(least, 0.7))
    this.rotation.y = this.rest + this.turn
    this.head.rotation.set(this.pitch, this.yaw, -this.yaw * 0.05, 'YXZ')
  }
  /** Current head yaw against the body and pitch, for checks. */
  get pose() { return { turn: this.turn, yaw: this.yaw, pitch: this.pitch } }
}
