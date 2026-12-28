import * as THREE from 'three'
import { Assets, disposeTree, type Textures } from './assets'
import { Embers, Haze, Mist, Petals, Sky, ridge } from './atmosphere'
import { Figure } from './figure'
import { gust, shared } from './materials'
import { Post, warm } from './post'
import { Bridge, Emaki, Path, Shield, hoko } from './props'
import { Water } from './water'
import { LAKE_Y, crag, lilies, maple, pagoda } from './scenery'

export type Quality = 'high' | 'low'
export interface Shot { p: [number, number, number]; t: [number, number, number]; f: number }

const DAY = new THREE.Color('#a39f9a'), NIGHT = new THREE.Color('#241c1d')

export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.05, 200)
  readonly assets: Assets
  figure!: Figure
  shot: Shot = { p: [0, 0.62, 6.4], t: [0, 1.0, 0], f: 28 }
  /** 0..1 amounts the page timelines write to. */
  amount = { mist: 1, petals: 1, haze: 1, orbit: 1, embers: 1 }
  readonly post = new Post()
  /** Rises by one each time the frame rate stays low; see `cheaper`. */
  private tier = 0
  private slow = 0; private seen = 0; private warmed = 0; private poor = 0; private smooth = 0; private floor = 0; private odd = false; private size = [1, 1]
  readonly sky: Sky; private haze = new Haze(); private petals: Petals; private mistNear: Mist; private mistFar: Mist; private far = new THREE.Group(); private crown!: THREE.Group; tree!: THREE.Group; private embers: Embers
  private pointer = new THREE.Vector2(); private hasPointer = false; private sway = new THREE.Vector2()
  private clock = 0
  readonly quality: Quality; still: boolean; private progress?: (p: number) => void
  // props the story moves
  emaki!: Emaki; shield!: Shield; path!: Path; bridge!: Bridge; water!: Water; hoko!: THREE.Mesh; tate!: THREE.Mesh; spear!: THREE.Group; lilies!: THREE.Group
  /** 1 calm, 2 yokai: which head stands on the rock and which one the lake shows. */
  heads: [1 | 2, 1 | 2] = [1, 1]
  lake = false; dusk = 0;
  /** Thins the air for the long lens, so distance does not grey him out. */
  clear = 1; private night = 0

  constructor(canvas: HTMLCanvasElement, quality: Quality, still: boolean, progress?: (p: number) => void) {
    this.quality = quality; this.still = still; this.progress = progress; this.assets = new Assets((p) => progress?.(0.4 * p))
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }))
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1 // keeps the vermilion pure; AgX and ACES wash it to orange
    this.sky = new Sky(r)
    r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; r.shadowMap.type = THREE.BasicShadowMap // the lookup itself is replaced by PCSS in post.ts
    this.scene.fog = new THREE.FogExp2('#a39f9a', 0.019)
    this.camera.layers.enable(1)
    this.petals = new Petals(quality === 'high' ? 260 : 120, quality === 'high' ? 46 : 22)
    this.embers = new Embers(quality === 'high' ? 70 : 30); this.post.effects.ao = this.post.effects.rays = quality === 'high'
    this.mistNear = new Mist('#c6c2bc', [{ y: -1.5, z: 1.9, w: 9, h: 1.35, d: 0.62 }, { y: -0.55, z: -0.9, w: 10, h: 1.0, d: 0.4, x: 0.6 }, { y: -0.12, z: 0.85, w: 5, h: 0.5, d: 0.26, x: -0.2, s: 4 }])
    this.mistFar = new Mist('#cfcbc5', [{ y: -5, z: -13, w: 46, h: 7, d: 0.95, s: 7 }, { y: -5, z: -24, w: 70, h: 10, d: 0.95, s: 8 }, { y: -4, z: -38, w: 110, h: 13, d: 0.8, s: 9 }])
  }

  async load() {
    const names = ['straw_c', 'straw_n', 'straw_o', 'rope_c', 'rope_n', 'linen_n', 'linen_o', 'wood_n', 'skin_c', 'skin_n', 'stone_c', 'stone_n', 'stone_o', 'planks_c', 'planks_n', 'paper_c', 'silk_c', 'silk_n', 'water_n'] as const
    const [t, env, ronin] = await Promise.all([this.assets.textures(names, 8), this.assets.env('mist'), this.assets.model('ronin')])
    const s = this.scene
    s.environment = env; s.environmentIntensity = 0.26
    // The sun stands behind him: a red key that only ever draws edges, two cold rims, and a low fill for the eye.
    const light = (c: string, i: number, x: number, y: number, z: number) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); l.target.position.set(0, 1, 0); s.add(l, l.target); return l }
    const sun = light('#ff4a26', 7.5, 0.9, 3.1, -6)
    light('#e4e2de', 3.0, -4.2, 3.4, -2.6); light('#e8d9cf', 2.2, 4.4, 2.2, -1.6); light('#dedcd8', 0.8, -1.6, 0.9, 6)
    sun.castShadow = true; sun.shadow.mapSize.setScalar(this.quality === 'high' ? 2048 : 1024); sun.shadow.normalBias = 0.014; sun.shadow.radius = this.quality === 'high' ? 26 : 13; this.post.sun.set(0.015, 0.092, -1).normalize()
    Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.4, near: 1, far: 14 })
    this.figure = new Figure(ronin.scene, t as unknown as Textures)
    s.add(this.sky, this.haze, this.figure, crag(t, this.quality === 'high'), (this.lilies = lilies(this.quality === 'high' ? 80 : 45, this.quality === 'high' ? 230 : 130, this.renderer)), this.petals, this.embers, this.mistNear, this.mistFar)
    const range = (o: Parameters<typeof ridge>[1], x: number, y: number, z: number, order: number) => { const m = ridge(this.renderer, o, LAKE_Y); m.position.set(x, y + o.h / 2, z); m.renderOrder = order; this.far.add(m); return m }
    range({ w: 120, h: 19.5, seed: 3.1, dark: '#77726e', light: '#c2bdb6', rough: 0.4, trees: 0 }, 0, -7, -72, -9)
    range({ w: 90, h: 19, seed: 9.4, dark: '#4c4947', light: '#8f8a85', rough: 0.7, trees: 0.014 }, -6, -6.5, -52, -8)
    range({ w: 34, h: 13, seed: 21.7, dark: '#191717', light: '#524e4b', rough: 1, trees: 0.062, fall: 0.66, sun: 1 }, -17, -5.6, -30, -7)
    range({ w: 30, h: 8.5, seed: 33.3, dark: '#141212', light: '#44403e', rough: 1, trees: 0.09, sun: -1 }, 15, -5, -27, -6)
    const tower = pagoda(); tower.position.set(9.1, -2.1, -37); tower.scale.setScalar(0.84); tower.rotation.y = 0.5; this.far.add(tower)
    s.add(this.far)
    { const m = maple(t, { seed: 16, at: [-1.02, -0.62], cards: this.quality === 'high' ? 900 : 700 }); this.tree = m.tree; this.crown = m.crown; s.add(m.tree) }
    this.emaki = new Emaki(t); this.figure.carry(this.emaki)
    this.shield = new Shield(t, this.quality === 'high' ? 96 : 48); this.shield.position.set(1.32, -0.06, 0.42); this.shield.rotation.y = -0.2
    this.spear = hoko(); this.spear.position.set(-1.33, -0.35, -0.1); this.spear.rotation.set(0.03, 0.4, 0.06)
    this.path = new Path(t, LAKE_Y); this.bridge = new Bridge(t); this.bridge.position.set(-15, LAKE_Y, -5)
    this.water = new Water(t.water_n, this.quality === 'high' ? 1024 : 512, LAKE_Y, '#a39f9a', [[0, 0, 2.6], ...[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((i) => [-15 + i * 1.52, -5, 0.55] as const)], [-19, -26])
    ;[this.hoko, this.tate] = ['矛', '盾'].map((c) => kanji(c)); this.hoko.position.set(-2.4, 1.6, -2.4); this.tate.position.set(2.4, 1.35, -2.4)
    s.add(this.shield, this.spear, this.path, this.bridge, this.water.mesh, this.hoko, this.tate)
    for (const o of [this.mistNear, this.mistFar, this.haze, this.petals, this.embers, this.lilies, this.hoko, this.tate]) o.traverse((x) => x.layers.set(3)) // never mirrored: not worth a second draw
    this.camera.layers.enable(3)
    await warm(this.renderer, s, this.camera, this.post, (p) => this.progress?.(0.4 + 0.6 * p))
  }
  /** ndc, y up; null when the pointer leaves. */
  point(x: number | null, y = 0) { this.hasPointer = x !== null; if (x !== null) this.pointer.set(x, y) }

  resize(w: number, h: number) {
    this.size = [w, h]; const { cap, msaa } = this.level, r = Math.min(devicePixelRatio, cap)
    this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false); this.post.resize(Math.round(w * r), Math.round(h * r)); this.post.samples = msaa
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }
  /** Quality levels from best to cheapest. Fewer pixels go first; the effects that make the picture go last. */
  private get levels() {
    const L = (cap: number, msaa: number, drop = 0) => ({ cap, msaa, drop })
    return this.quality === 'high' ? [L(1.5, 4), L(1.25, 4), L(1, 4), L(1, 2), L(0.85, 2), L(0.75, 2), L(0.75, 0, 1), L(0.7, 0, 2), L(0.65, 0, 3)] : [L(1.25, 2), L(1, 2), L(0.85, 2), L(0.75, 2), L(0.75, 0), L(0.7, 0, 3)]
  }
  private get level() { return this.levels[this.tier] }
  /** Steps to the next level that changes something on this screen, up (-1) or down (+1). */
  private step(by: 1 | -1) {
    const all = this.levels, same = (a: number, b: number) => Math.min(devicePixelRatio, all[a].cap) === Math.min(devicePixelRatio, all[b].cap) && all[a].msaa === all[b].msaa && all[a].drop === all[b].drop
    let n = this.tier + by; while (all[n] && same(n, this.tier)) n += by
    if (!all[n]) return
    this.tier = n; const e = this.post.effects, { drop } = all[n], high = this.quality === 'high'; e.ao = high && drop < 1; e.rays = high && drop < 2; e.bloom = drop < 3; this.resize(this.size[0], this.size[1])
  }
  /** Watches the frame rate. Two slow stretches in a row lower the quality; a long smooth one tries the next better level, once per level. */
  private adapt(dt: number) {
    if (dt > 0.12) return // a tab switch or a loading hitch, not the GPU
    if ((this.warmed += dt) < 3) return // shaders and textures still arrive
    this.slow += dt; if (++this.seen < 45) return
    const mean = this.slow / this.seen; this.slow = this.seen = 0
    if (mean > 0.026) { this.smooth = 0; if (++this.poor > 1) { this.poor = 0; this.floor = Math.max(this.floor, this.tier + 1); this.step(1) } return }
    this.poor = 0; if (mean < 0.0185 && ++this.smooth > 8 && this.tier > this.floor) { this.smooth = 0; this.step(-1) }
  }
  frame(dt: number) {
    if (!this.still) this.adapt(dt)
    const c = this.camera, { p, t, f } = this.shot, { damp } = THREE.MathUtils
    if (!this.still) this.clock += dt
    const T = this.still ? 11 : this.clock, on = this.hasPointer && !this.still
    this.sway.x = damp(this.sway.x, on ? this.pointer.x * 0.07 : 0, 3, dt); this.sway.y = damp(this.sway.y, on ? this.pointer.y * 0.03 : 0, 3, dt)
    c.position.set(p[0] + this.sway.x, p[1] + this.sway.y, p[2]); c.lookAt(...t); if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix() } c.updateMatrixWorld()
    this.figure.look(on ? this.pointer : null); this.figure.update(dt, c)
    const blow = this.figure.blow(shared.uWind.value).multiplyScalar(0.6); this.petals.scale.x = blow.x < 0 ? -1 : 1 // one wind for everything in the picture
    shared.uTime.value = T; const wind = gust(T); shared.uGust.value = wind.now; this.figure.fly(T, dt, this.still); shared.uKeyDir.value.set(-1.6, 0.9, 6).normalize().transformDirection(c.matrixWorldInverse)
    this.sky.position.copy(c.position); this.sky.update(T); this.haze.update(T, this.amount.haze); this.mistNear.update(T, this.amount.mist); this.mistFar.update(T, 1, this.lake ? LAKE_Y : -99)
    this.petals.u.uTime.value = wind.carried; this.petals.u.uAmount.value = this.amount.petals; this.petals.u.uOrbit.value = this.amount.orbit
    for (const m of this.far.children) { const u = ((m as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms; if (u?.uTime) u.uTime.value = T }
    this.crown.rotation.z = -0.012 - 0.014 * wind.now; this.crown.rotation.x = Math.sin(T * 0.7) * 0.01
    { const u = this.embers.material.uniforms; u.uTime.value = T; u.uAmount.value = this.amount.embers; u.uPx.value = this.renderer.domElement.height / (2 * Math.tan((c.fov * Math.PI) / 360)) }
    this.night = this.still ? this.dusk : damp(this.night, this.dusk, 5, dt)
    { const n = this.night, f = this.scene.fog as THREE.FogExp2; f.color.lerpColors(DAY, NIGHT, n); f.density = 0.019 * this.clear; this.water.u.uFog.value.copy(f.color); this.sky.material.uniforms.uTint.value.setRGB(1 - 0.72 * n, 1 - 0.8 * n, 1 - 0.78 * n); this.scene.environmentIntensity = 0.26 - 0.1 * n; this.mistNear.tint(f.color); this.mistFar.tint(f.color); for (const m of this.far.children) { const u = ((m as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms; if (u?.uDim) { u.uDim.value = 1 - 0.72 * n; u.uMist.value.copy(f.color) } } }
    c.layers.mask = 1 | 8 | (1 << this.heads[0]); this.water.mesh.visible = this.lake
    if (this.lake) { this.water.u.uTime.value = T; this.water.shows(c, this.heads[1]) }
    this.renderer.shadowMap.needsUpdate = this.odd = !this.odd // his shadow moves slowly: every other frame is enough
    this.post.focus = c.position.distanceTo(this.figure.position); this.post.render(this.renderer, this.scene, c)
  }
  dispose() { this.post.dispose(); disposeTree(this.scene); this.assets.dispose(); this.renderer.dispose() }
}

/** One brushed character on a card behind him. The font is loaded by the page before the scene is built. */
function kanji(c: string) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d')!
  g.font = '440px "Zen Antique", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(c, 256, 268)
  const m = new THREE.MeshBasicMaterial({ alphaMap: new THREE.CanvasTexture(cv), color: '#070606', transparent: true, depthWrite: false, fog: false, opacity: 0 }) // drawn after the mist, so the ink stays black
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), m); mesh.renderOrder = 7; mesh.visible = false; return mesh
}
