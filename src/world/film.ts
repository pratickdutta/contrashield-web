import * as THREE from 'three'
import { sections, type SectionId } from '../content/story'
import { Emaki } from './props'
import { YAW } from './figure'
import type { Shot, Stage } from './stage'

const { smoothstep: ss, lerp, clamp } = THREE.MathUtils
type V3 = [number, number, number]
/** at: progress inside the section. d: desktop. m: phone, taller and further away so he stays whole and centred. */
interface Key { s: SectionId; at: number; d: Shot; m: Shot; cut?: boolean }
const S = (p: V3, t: V3, f: number): Shot => ({ p, t, f })
const HERO = S([0, 0.62, 6.4], [0, 0.98, 0], 28), HERO_M = S([0, 0.75, 10.2], [0, 1.02, 0], 32)
/** Camera path. State is worked out from progress alone, so scrolling back, jumping and reloading all give the same picture. */
const keys: Key[] = [
  { s: 'top', at: 0, d: HERO, m: HERO_M }, { s: 'top', at: 0.5, d: HERO, m: HERO_M },
  { s: 'mujun', at: 0.12, d: S([0, 0.85, 7.6], [0, 1.0, 0], 29), m: S([0, 0.9, 10.5], [0, 0.75, 0], 32) }, { s: 'mujun', at: 0.9, d: S([0, 0.8, 7.1], [0, 0.92, 0], 29), m: S([0, 0.9, 10.2], [0, 0.5, 0], 32) },
  // he sheathes, takes the scroll and opens it: close enough to see the hands, then back to read
  { s: 'seal', at: 0.07, d: S([0, 0.92, 4.7], [0, 1.08, 0], 28), m: S([0, 0.95, 6.4], [0, 1.1, 0], 32) }, { s: 'seal', at: 0.23, d: S([0.05, 0.98, 3.6], [0.05, 1.12, 0.1], 28), m: S([0, 1, 5.2], [0, 1.08, 0], 32) }, { s: 'seal', at: 0.42, d: S([0, 1, 4.0], [0, 1.12, 0], 28), m: S([0, 1, 5.8], [0, 1.05, 0], 32) },
  { s: 'seal', at: 0.62, d: S([0.12, 1.08, 3.8], [0.12, 1.22, 0.3], 28), m: S([0, 1.05, 7.2], [0, 0.98, 0], 32) }, { s: 'seal', at: 0.92, d: S([0.12, 1.08, 3.75], [0.12, 1.22, 0.3], 28), m: S([0, 1.05, 7.1], [0, 0.98, 0], 32) },
  { s: 'vow', at: 0.25, d: S([0, 1.42, 2.15], [0, 1.58, 0], 25), m: S([0, 1.42, 3.2], [0, 1.42, 0], 30) }, { s: 'vow', at: 0.85, d: S([0, 1.44, 1.95], [0, 1.6, 0], 25), m: S([0, 1.44, 3], [0, 1.45, 0], 30) },
  { s: 'trials', at: 0.12, d: S([0.45, 0.72, 6.0], [0.35, 0.9, 0], 29), m: S([0.62, 0.8, 8.4], [0.62, 0.3, 0], 32) }, { s: 'trials', at: 0.68, d: S([0.6, 0.75, 5.5], [0.5, 0.92, 0], 29), m: S([0.7, 0.8, 7.6], [0.7, 0.3, 0], 32) },
  // a long lens from far back: only this angle puts his mirror image in front of the mirrored sun
  { s: 'trials', at: 0.86, d: S([0, 0.4, 26], [0, -4.45, 0], 11.5), m: S([0, 0.4, 26], [0, -4.4, 0], 13) }, { s: 'trials', at: 1, d: S([0, 0.4, 25], [0, -4.6, 0], 11), m: S([0, 0.4, 25], [0, -4.4, 0], 12.5) },
  { s: 'yokai', at: 0.09, d: S([0, 0.5, 5.6], [0, 1.0, 0], 28), m: S([0, 0.7, 8.6], [0, 0.72, 0], 32), cut: true }, { s: 'yokai', at: 0.4, d: S([0, 0.5, 5.4], [0, 1.0, 0], 28), m: S([0, 0.7, 8.4], [0, 0.72, 0], 32) },
  { s: 'yokai', at: 0.66, d: S([0, 0.2, 27], [0, -1.95, 0], 21), m: S([0, 0.2, 27], [0, -1.6, 0], 23) }, { s: 'yokai', at: 0.94, d: S([0, 0.2, 26], [0, -1.95, 0], 21), m: S([0, 0.2, 26], [0, -1.6, 0], 23) },
  { s: 'trace', at: 0.12, d: S([5.6, 0.7, 8.6], [5.7, -1.5, 0], 34), m: S([1.6, 1.5, 7.4], [6.4, -2.9, 0.8], 42) }, { s: 'trace', at: 0.92, d: S([8.0, 0.4, 8.4], [7.9, -1.45, 0], 34), m: S([2.4, 1.3, 7], [7.0, -2.8, 0.7], 42) },
  { s: 'mend', at: 0.06, d: S([1.75, 0.92, 2.5], [1.02, 0.72, 0.42], 28), m: S([1.5, 0.9, 3.6], [1.5, 0.45, 0.42], 30), cut: true }, { s: 'mend', at: 0.62, d: S([1.7, 0.86, 2.35], [1.02, 0.66, 0.42], 28), m: S([1.5, 0.9, 3.5], [1.5, 0.45, 0.42], 30) },
  { s: 'mend', at: 0.95, d: S([0.1, 0.62, 6.6], [0.1, 0.96, 0], 28), m: S([0.2, 0.7, 9.4], [0.2, 0.6, 0], 32) },
  { s: 'bridge', at: 0.1, d: S([-14.1, -0.65, 5.6], [-14.1, -1.1, -5], 34), m: S([-15, 0.4, 7.5], [-15, -1.9, -5], 46), cut: true }, { s: 'bridge', at: 0.95, d: S([-14.3, -0.75, 4.9], [-14.3, -1.15, -5], 34), m: S([-15, 0.3, 6.9], [-15, -1.9, -5], 46) },
  // the last look is from low on the ground, up at him against the sun
  { s: 'armour', at: 0.5, d: S([0, -0.28, 5.2], [0, 1.18, 0], 32), m: S([0, -0.35, 8], [0, 0.15, 0], 34), cut: true }, { s: 'evidence', at: 0, d: S([0, -0.28, 5.2], [0, 1.18, 0], 32), m: S([0, -0.35, 8], [0, 0.15, 0], 34) }, { s: 'evidence', at: 1, d: S([0, -0.2, 6.0], [0, 1.3, 0], 32), m: S([0, -0.25, 9], [0, 0.3, 0], 34) },
]
export const order = sections.map((s) => s.id)
const G = keys.map((k) => order.indexOf(k.s) + k.at)
/** One calm picture per section, used for reduced motion and for the stills. */
export const stillAt: Record<SectionId, number> = { top: 0, mujun: 0.9, seal: 0.46, vow: 0.7, trials: 0.66, yokai: 0.86, trace: 0.94, mend: 0.6, bridge: 0.5, armour: 0, evidence: 0.5 }

const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]
const blend = (a: Shot, b: Shot, k: number): Shot => ({ p: mix3(a.p, b.p, k), t: mix3(a.t, b.t, k), f: lerp(a.f, b.f, k) })

/** Moment of the act (rig.ts) for each stretch of the story, as [section, progress, moment]. Sword out to fight, put away to read and once the shield holds. */
const ACT: [SectionId, number, number][] = [['top', 0, 0], ['seal', 0.03, 0], ['seal', 0.24, 1], ['seal', 0.27, 1], ['seal', 0.46, 2], ['seal', 0.64, 3], ['vow', 0.02, 3], ['vow', 0.4, 1], ['trials', 0.02, 1], ['trials', 0.15, 0], ['mend', 0.0599, 0], ['mend', 0.06, 1]]
export const moment = (g: number) => { const x = ACT.map(([s, p]) => order.indexOf(s) + p); let n = 0; while (n < ACT.length - 1 && x[n + 1] <= g) n++; return n === ACT.length - 1 ? ACT[n][2] : lerp(ACT[n][2], ACT[n + 1][2], (g - x[n]) / (x[n + 1] - x[n])) }

/** What the page draws on top of the scene. */
export interface Overlay { unrolled: number; scroll: { x: number; y: number; scale: number[] | null; width: number; open: number; ink: number } | null; veil: number; stones: [number, number][]; kept: [number, number][] }
const v = new THREE.Vector3(), grip = new THREE.Vector3()

/** Sets the whole scene for global progress g (section index + progress inside it). Call the result after drawing: it measures where things ended up. */
export function direct(st: Stage, g: number, w: number, h: number, time: number): () => Overlay {
  const aspect = w / h, wide = clamp((aspect - 0.75) / 0.65, 0, 1), i = clamp(Math.floor(g), 0, order.length - 1), id = order[i], p = g - i
  const at = (s: SectionId) => clamp(g - order.indexOf(s), 0, 1), past = (s: SectionId, x: number) => g >= order.indexOf(s) + x
  // camera
  let n = 0; while (n < keys.length - 1 && G[n + 1] <= g) n++
  const a = keys[n], b = keys[Math.min(n + 1, keys.length - 1)], pick = (k: Key) => blend(k.m, k.d, wide), span = b.cut ? 0 : ss(g, G[n], G[Math.min(n + 1, G.length - 1)])
  st.shot = blend(pick(a), pick(b), span)
  st.clear = clamp(8 / Math.hypot(...st.shot.p.map((q, n) => q - st.shot.t[n])), 0.3, 1)
  // states
  const under = past('yokai', 0.09) && !past('mend', 0.06), behind = past('armour', 0.5), river = id === 'bridge' || (id === 'armour' && !behind), tell = past('trials', 0.72) && !past('yokai', 0.09)
  st.heads = under ? [2, 1] : tell ? [1, 2] : [1, 1]
  st.lake = past('trials', 0.7) && !past('mend', 0.06) || river
  const portrait = aspect < 0.95, t3 = moment(g), facing = YAW + (-0.25 - YAW) * ss(t3, 1.6, 2.2) // he turns to the reader to show the scroll
  st.figure.rest = behind ? facing + Math.PI : facing; st.figure.follow = behind ? 0.25 : 1; st.figure.visible = !river
  st.tree.visible = !river
  if (portrait && t3 > 2) { // upright screens: come close enough that the open scroll is as wide as the text that lies on it
    const d = Emaki.L * 1.05 / 0.87 / (2 * Math.tan((16 * Math.PI) / 180) * aspect), half = d * Math.tan((16 * Math.PI) / 180), top = 1.12 + half * (2 * 0.4 - 1)
    st.shot = blend(st.shot, S([0, top + 0.1, d + 0.46], [0, top, 0.46], 32), ss(t3, 2, 2.6))
  }
  // scroll in his hand
  st.figure.bodyFollow = 1 - ss(t3, 1.4, 2)
  const k = st.figure.perform(t3, time, lerp(0.35, 0, ss(t3, 1.9, 2.15)))
  // spear and shield, and the two characters behind him
  const m = at('mujun'), show = ss(m, 0, 0.14) * (1 - ss(at('seal'), 0, 0.12)), meet = ss(m, 0.32, 0.72), x = lerp(lerp(1.75, 2.75, wide), lerp(0.78, 1.42, wide), meet)
  for (const [o, d] of [[st.hoko, -1], [st.tate, 1]] as const) { o.visible = show > 0.01; (o.material as THREE.MeshBasicMaterial).opacity = show * 0.96; o.position.x = d * x - (d < 0 ? 0.85 * wide * meet : 0); o.position.y = portrait ? 2.05 : 1.75; o.scale.setScalar(portrait ? 0.68 : 1) }
  // they come up from behind the edge for their scenes, and are out of his way in the others
  const up = clamp(ss(m, 0.02, 0.2) * (1 - ss(at('seal'), 0, 0.1)) + ss(at('trials'), 0, 0.1), 0, 1); st.shield.visible = st.spear.visible = up > 0.001 && !river && !behind
  st.shield.position.y = lerp(-1.75, -0.06, up); st.spear.position.y = lerp(-3, -0.35, up * (1 - ss(at('trials'), 0, 0.1)))
  // trials: arrows, crack, mend
  const t = at('trials')
  st.shield.u.uShot.value = past('mend', 0.06) ? 0 : clamp((t - 0.08) / 0.56, 0, 1) * 1.05
  st.shield.u.uCrack.value = ss(t, 0.62, 0.68); st.shield.u.uTime.value = time
  // stones
  st.path.visible = id === 'trace'; const sunk = ss(at('trace'), 0.16, 0.84)
  if (st.path.visible) for (const q of st.path.sink(sunk)) st.water.ring(q.x, q.z, 0.5, time)
  st.bridge.visible = river
  // light and air
  st.dusk = id === 'trace' ? lerp(1, 0.35, ss(p, 0, 0.3)) : under ? 1 : behind ? 0.45 : tell ? 0.5 : id === 'trials' ? 0.4 * ss(p, 0, 0.3) : 0
  st.amount.petals = tell ? 0 : under ? 0.25 : 1; st.amount.embers = under ? 1.6 : 1; st.amount.haze = st.amount.orbit = river || id === 'trace' ? 0 : 1
  st.amount.mist = st.lake ? 0.35 : 1; st.water.u.uMin.value = river ? 0.3 : 0.62
  // overlay
  return () => {
  const px = (q: THREE.Vector3): [number, number] => { q.project(st.camera); return [((q.x + 1) / 2) * w, ((1 - q.y) / 2) * h] }
  let scroll: Overlay['scroll'] = null
  if (t3 > (portrait ? 2.02 : 1.9)) {
    // three corners of the open paper give the slant at which the text lies on it while he still turns the scroll to the reader
    const M = st.emaki.matrixWorld, far = Emaki.L * k, [x0, y0] = px(grip.set(0, Emaki.TOP, 0.032).applyMatrix4(M)), [x1, y1] = px(v.set(far, Emaki.TOP, 0.032).applyMatrix4(M)), [x2, y2] = px(v.set(0, Emaki.TOP - Emaki.H, 0.032).applyMatrix4(M)), w1 = far * 1000, h1 = Emaki.H * 1000
    scroll = { x: x0, y: y0, scale: portrait ? null : [(x1 - x0) / w1, (y1 - y0) / w1, (x2 - x0) / h1, (y2 - y0) / h1], width: ((x1 - x0) / k) * 1.022, open: k, ink: ss(t3, 1.94, 2) }
  }
  const y = p, veil = id === 'yokai' ? y / 0.09 : id !== 'mend' ? 0 : p < 0.06 ? p / 0.06 : 3 + (p - 0.06) / 0.07 // 0..1 rising; then 1..2 falling, or 3..4 lifting off upwards. The cut happens in the instant it covers everything
  return {
    unrolled: k, scroll, veil: clamp(veil, 0, id === 'yokai' ? 2 : 4),
    stones: river ? st.bridge.slabs.map((s) => px(s.getWorldPosition(new THREE.Vector3()).add(v.set(0, 0.1, 0.35)))) : [],
    kept: id === 'trace' ? [6, 23].map((q) => px(st.path.at[q].clone())) : [],
  }
  }
}
