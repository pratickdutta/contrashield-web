import * as THREE from 'three'
import { Assets, disposeTree } from './assets'
import { enrich, shared } from './materials'
import { Post, warm } from './post'
import { rack, spear } from './props'
import { suit } from './suit'
import type { PartId } from '../content/armour'

const { damp, clamp } = THREE.MathUtils, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0)
const shots: Record<PartId | 'all', { t: [number, number, number]; d: number; turn: number; lamp: [number, number, number] }> = {
  all: { t: [0.06, 1.01, 0], d: 4.4, turn: -0.35, lamp: [0, 1.05, 0] }, kabuto: { t: [0, 1.75, 0], d: 1.6, turn: -0.45, lamp: [0, 1.76, 0] }, menpo: { t: [0, 1.6, 0.05], d: 0.92, turn: 0.3, lamp: [0, 1.56, 0.1] },
  do: { t: [0, 1.12, 0], d: 1.95, turn: 0.14, lamp: [0, 1.14, 0] }, sode: { t: [0.06, 1.28, 0], d: 1.6, turn: -0.95, lamp: [0.25, 1.28, 0] }, yari: { t: [0.5, 1.72, 0], d: 2.3, turn: 0, lamp: [0.62, 1.8, -0.1] },
}
/** Pale paper disc, lighter in the middle, with a faint grain. */
function moon() {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d')!, g = c.createRadialGradient(N * 0.5, N * 0.42, 0, N / 2, N / 2, N / 2); g.addColorStop(0, '#a89f94'); g.addColorStop(0.7, '#7b736a'); g.addColorStop(1, '#575049'); c.fillStyle = g; c.fillRect(0, 0, N, N)
  for (let i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? 'rgb(255 250 240 / .035)' : 'rgb(20 14 10 / .04)'; const a = (i * 2.4) % 6.28; c.save(); c.translate((i * 197.3) % N, (i * 331.7) % N); c.rotate(a); c.fillRect(0, 0, 6 + (i % 23), 1); c.restore() }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t
}
/** A dark room, one suit, one lamp. */
export class Museum {
  readonly renderer: THREE.WebGLRenderer; still: boolean; part: PartId | 'all' = 'all'; touched = false
  private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40); private assets = new Assets(); private post = new Post(); private suit = new THREE.Group(); private lamp = new THREE.SpotLight('#fff0df', 40, 9, 0.42, 0.8); private room = new THREE.HemisphereLight('#7a6d66', '#1a0f0c', 0.55)
  private spin = 0; private goal = 0; private vel = 0; private idle = 0; private pad = 0; private tilt = 0; private at = new THREE.Vector3(...shots.all.t); private d = shots.all.d; private base = shots.all.turn; private slow = 0; private seen = 0; private tier = 0; private box = [1, 1]
  constructor(canvas: HTMLCanvasElement, still: boolean) { this.still = still; const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })); r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap; this.post.effects.rays = false; this.post.glow = 0.45; this.scene.background = new THREE.Color('#0b0909'); this.scene.fog = new THREE.Fog('#0b0909', 6, 13) }
  async load() {
    const [t, env] = await Promise.all([this.assets.textures(['wood_n', 'silk_c', 'silk_n', 'linen_n', 'planks_c', 'planks_n'], 8), this.assets.env('mist')]), s = this.scene
    s.environment = env; s.environmentIntensity = 0.24; this.suit.add(suit(t)); const y = spear(1.78); y.position.set(0, 0.03, 0); const stand = new THREE.Group().add(y, rack()); stand.position.set(0.62, 0, -0.14); stand.rotation.y = 0.3; this.suit.add(stand)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 64), enrich(new THREE.MeshStandardMaterial({ map: t.planks_c, normalMap: t.planks_n, color: '#3a2c25', roughness: 0.42 }), { tri: 0.6 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
    const sun = new THREE.Mesh(new THREE.CircleGeometry(1.5, 96), new THREE.MeshBasicMaterial({ map: moon(), fog: false })); sun.position.set(0, 1.45, -3.2)
    this.lamp.position.set(2.1, 3.7, 2.7); this.lamp.castShadow = true; this.lamp.shadow.mapSize.setScalar(2048); this.lamp.shadow.radius = 10; this.lamp.shadow.normalBias = 0.004; this.lamp.shadow.camera.near = 1.5
    const rim = new THREE.DirectionalLight('#e6eaee', 2.4), cold = new THREE.DirectionalLight('#d9dbe0', 1.2); rim.position.set(-2.4, 2.6, -3); cold.position.set(-3, 1.4, 2.6); s.add(this.suit, floor, sun, this.lamp, this.lamp.target, this.room, rim, cold)
    shared.uWetY.value = -10; await warm(this.renderer, s, this.camera, this.post)
  }
  resize(w: number, h: number) { if (!w || !h) return; this.box = [w, h]; const r = Math.min(devicePixelRatio, [1.75, 1.25, 1][this.tier]); this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false); this.post.samples = this.tier ? 2 : 4; this.post.resize(Math.round(w * r), Math.round(h * r)); this.pad = (innerWidth < 900 ? 60 : 76) + 0.09 * h; /* room for the page header above the crest */ this.camera.aspect = w / h; this.camera.setViewOffset(w, h, 0, -this.pad / 2, w, h); this.camera.updateProjectionMatrix() }
  point() { /* the suit answers to dragging, not to the pointer */ }
  drag(dx: number, dy: number) { this.touched = true; this.goal = this.spin += dx * 0.008; this.vel = dx * 0.008 * 60; this.tilt = clamp(this.tilt + dy * 0.003, -0.2, 0.2) }
  /** Presses add up, so quick ones never fight each other. */
  turn(deg: number) { this.touched = true; this.vel = 0; this.goal += (deg * Math.PI) / 180 }
  choose(p: PartId | 'all') { this.part = p; this.touched = true; this.vel = 0; const at = this.spin + this.base - shots[p].turn; this.spin -= Math.round(at / (2 * Math.PI)) * 2 * Math.PI; this.goal = 0 } // the short way round
  frame(dt: number) {
    if (!this.still && dt < 0.12) { this.slow += dt; if (++this.seen >= 45) { if (this.slow / 45 > 0.027 && this.tier < 2) { this.tier++; this.resize(this.box[0], this.box[1]) } this.slow = this.seen = 0 } }
    const s = shots[this.part], k = this.still ? 1e3 : 7.5, c = this.camera, narrow = (c.aspect < 0.9 ? 1.25 : 1) * (1 + this.pad / this.box[1])
    if (!this.touched && !this.still) this.idle += dt; const sway = 0.22 * Math.sin(this.idle * 0.32) // before anyone touches it, it turns a little from side to side
    this.spin = damp(this.spin, this.goal, k, dt); this.goal += this.vel * dt; this.spin += this.vel * dt; this.vel *= Math.exp(-dt * 3.2)
    this.base = damp(this.base, s.turn, k, dt); this.d = damp(this.d, s.d * narrow, k, dt); for (const i of [0, 1, 2]) this.at.setComponent(i, damp(this.at.getComponent(i), s.t[i], k, dt))
    this.suit.rotation.y = this.base + this.spin + sway; const near = this.part === 'all' ? 0 : 1; this.room.intensity = damp(this.room.intensity, near ? 0.2 : 0.55, k, dt); this.lamp.intensity = damp(this.lamp.intensity, this.part === 'all' ? 40 : this.part === 'kabuto' || this.part === 'menpo' ? 13 : 30, k, dt); this.lamp.position.y = damp(this.lamp.position.y, this.part === 'menpo' ? 2.1 : 3.7, k, dt); this.lamp.angle = damp(this.lamp.angle, near ? 0.17 : 0.42, k, dt); this.lamp.target.position.lerp(V(...s.lamp).applyAxisAngle(UP, this.suit.rotation.y), this.still ? 1 : 1 - Math.exp(-k * dt))
    const goal = this.part === 'yari' ? this.at.clone().applyAxisAngle(UP, this.suit.rotation.y) : this.at; c.position.set(goal.x, goal.y + 0.12 + Math.sin(this.tilt) * this.d, goal.z + Math.cos(this.tilt) * this.d); c.lookAt(goal); c.updateMatrixWorld()
    this.post.render(this.renderer, this.scene, c)
  }
  dispose() { this.post.dispose(); disposeTree(this.scene); this.assets.dispose(); this.renderer.dispose() }
}
