import * as THREE from 'three'
import { Assets, disposeTree } from './assets'
import { Embers, Petals, Sky } from './atmosphere'
import { enrich, gust, shared } from './materials'
import { Post, warm } from './post'
import { Shield, lantern } from './props'

export type HallState = 'ready' | 'running' | 'broke' | 'held' | 'stopped'
const { damp } = THREE.MathUtils

/** Practice hall: a dark wooden room, a round window with the red sun in it, and the shield on its stand. */
export class Hall {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200)
  shield!: Shield; shot = 0; state: HallState = 'ready'; mended = false; still: boolean
  private assets = new Assets(); private post = new Post(); private sky: Sky; private petals = new Petals(90, 0); private embers = new Embers(26); private aim = new THREE.Vector2(); private t = 0; private warm!: THREE.PointLight; private slow = 0; private seen = 0; private tier = 0; private box = [1, 1]
  constructor(canvas: HTMLCanvasElement, still: boolean) {
    this.still = still; const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }))
    r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap; this.sky = new Sky(r); this.scene.fog = new THREE.FogExp2('#2b2523', 0.03)
  }
  async load() {
    const [t, env] = await Promise.all([this.assets.textures(['planks_c', 'planks_n', 'stone_c', 'stone_n', 'paper_c', 'silk_c', 'silk_n', 'tatami_c', 'tatami_n', 'wood_n'], 8), this.assets.env('mist')]), s = this.scene
    s.environment = env; s.environmentIntensity = 0.13
    const rep = (x: THREE.Texture, u: number, v: number) => { const c = x.clone(); c.repeat.set(u, v); return c }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 8), new THREE.MeshStandardMaterial({ map: rep(t.tatami_c, 4, 3.5), normalMap: rep(t.tatami_n, 4, 3.5), color: '#7d7468', roughness: 0.78 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
    // back wall with a round window; the wall is one shape with a hole, so the sun really shines through it
    const wall = new THREE.Shape([[-4.5, 0], [4.5, 0], [4.5, 4.4], [-4.5, 4.4]].map(([x, y]) => new THREE.Vector2(x, y))), hole = new THREE.Path().absarc(0, 1.5, 1.12, 0, Math.PI * 2, true); wall.holes.push(hole)
    const wood = enrich(new THREE.MeshStandardMaterial({ map: t.planks_c, normalMap: t.planks_n, color: '#4a3d35', roughness: 0.85 }), { tri: 0.7 }), back = new THREE.Mesh(new THREE.ExtrudeGeometry(wall, { depth: 0.14, bevelEnabled: false, curveSegments: 90 }), wood); back.position.z = -2.6
    const lac = new THREE.MeshPhysicalMaterial({ color: '#120a08', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 }), ring = new THREE.Mesh(new THREE.TorusGeometry(1.13, 0.05, 20, 120), lac); ring.position.set(0, 1.5, -2.46)
    const bars: THREE.Mesh[] = []; for (const x of [-0.42, 0.42]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2 * Math.sqrt(1.12 ** 2 - x * x), 0.035), lac); b.position.set(x, 1.5, -2.55); bars.push(b) }
    for (const x of [-2.3, 2.3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.4, 0.2), wood); p.position.set(x, 2.2, -2.3); bars.push(p) }
    const side = [-1, 1].map((d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.4, 8), wood); m.position.set(d * 4, 2.2, 0); return m })
    this.shield = new Shield(t, 96); this.shield.scale.setScalar(1.12); const l = lantern(t); l.scale.setScalar(0.62); l.position.set(-1.75, 0, -1.2)
    s.add(floor, back, ring, ...bars, ...side, this.shield, l, this.sky, this.petals, this.embers); for (const m of [back, ring, ...bars]) m.castShadow = m.receiveShadow = true
    const sun = new THREE.DirectionalLight('#ff4a26', 9); sun.position.set(0.5, 3.9, -7); sun.target.position.set(0, 0.4, 0.6); sun.castShadow = true; sun.shadow.mapSize.setScalar(1024); sun.shadow.normalBias = 0.01; sun.shadow.radius = 16; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 14 })
    const fill = new THREE.DirectionalLight('#efe6dc', 1.5); fill.position.set(-3, 3.4, 5); this.warm = new THREE.PointLight('#ff9a4a', 2.2, 6); this.warm.position.set(-1.6, 1, -0.9); s.add(sun, sun.target, fill, this.warm)
    this.sky.material.uniforms.uSun.value.set(0, 0.03, -1).normalize(); this.post.sun.set(0, 0.03, -1).normalize(); this.petals.position.set(0, 0, 0.6)
    await warm(this.renderer, s, this.camera, this.post)
  }
  resize(w: number, h: number) { if (!w || !h) return; this.box = [w, h]; const r = Math.min(devicePixelRatio, [1.5, 1.2, 1, 0.8][this.tier]); this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false); this.post.samples = this.tier > 1 ? 0 : 4 - this.tier * 2; this.post.effects.ao = this.tier < 2; this.post.resize(Math.round(w * r), Math.round(h * r)); this.camera.aspect = w / h; this.camera.fov = w / h < 1.1 ? 37 : 30; this.camera.updateProjectionMatrix() }
  point(x: number, y: number) { this.aim.set(x, y) }
  frame(dt: number) {
    if (!this.still) { this.t += dt; if (dt < 0.12) { this.slow += dt; if (++this.seen >= 45) { if (this.slow / 45 > 0.027 && this.tier < 3) { this.tier++; this.resize(this.box[0], this.box[1]) } this.slow = this.seen = 0 } } }
    const c = this.camera, u = this.shield.u, k = this.still ? 1000 : 1, T = this.still ? 11 : this.t; shared.uTime.value = T; const wind = gust(T); shared.uGust.value = wind.now
    c.position.x = damp(c.position.x, this.still ? 0 : this.aim.x * 0.22, 3 * k, dt); c.position.y = damp(c.position.y, 1.02 + (this.still ? 0 : this.aim.y * 0.08), 3 * k, dt); c.position.z = 4.9; c.lookAt(0, 0.98, 0); c.updateMatrixWorld()
    u.uShot.value = damp(u.uShot.value, this.shot, 9 * k, dt); u.uSettle.value = damp(u.uSettle.value, this.state === 'running' ? 0 : 1, 6 * k, dt); u.uCrack.value = damp(u.uCrack.value, this.state === 'broke' || this.mended ? 1 : 0, 5 * k, dt); u.uMend.value = damp(u.uMend.value, this.mended ? 1 : 0, 3 * k, dt); this.warm.intensity = damp(this.warm.intensity, this.state === 'held' ? 7 : 2.2, 3 * k, dt)
    this.sky.position.copy(c.position); this.sky.update(T); this.petals.u.uTime.value = wind.carried; this.petals.u.uAmount.value = 0.7; const e = this.embers.material.uniforms; e.uTime.value = T; e.uPx.value = this.renderer.domElement.height * 1.8; e.uAmount.value = this.state === 'broke' ? 1 : 0.4
    this.post.render(this.renderer, this.scene, c)
  }
  dispose() { this.post.dispose(); disposeTree(this.scene); this.assets.dispose(); this.renderer.dispose() }
}
