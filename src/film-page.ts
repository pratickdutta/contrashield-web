import Lenis from 'lenis'
import { CALLS, log, sections, type SectionId } from './content/story'
import { hasWebGL, motionOff, reduced } from './motion'
import { hush, ring } from './sound'
import type { Stage } from './world/stage'
import type { Overlay } from './world/film'

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const ids = sections.map((s) => s.id) as SectionId[], at = (id: SectionId) => ids.indexOf(id)

/** One frame loop for the home page: Lenis first, then the text, then the scene. Everything follows from the scroll position. */
export function startFilm(root: HTMLElement, on: { load(p: number): void; ready(): void }) {
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!, all = <T extends HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)], html = document.documentElement
  const calm = reduced(), canvas = $<HTMLCanvasElement>('.scene canvas'), poster = $<HTMLImageElement>('.scene img'), veil = $('.veil'), paper = $('.paper')
  html.classList.toggle('calm', calm)
  const lenis = new Lenis({ autoRaf: false, lerp: 0.09, anchors: { offset: 2 }, stopInertiaOnNavigate: true })
  const acts = ids.map((id) => $(`#${id}`)), beats = all('.beat').map((el) => ({ el, sec: ids.indexOf(el.closest<HTMLElement>('.act')!.id as SectionId), from: +el.dataset.from!, to: +el.dataset.to! }))
  const count = $('[data-count]'), lines = [...$('[data-log]').children] as HTMLElement[], radios = all<HTMLInputElement>('input[name=mend]'), fix = { before: $('[data-line=before]'), after: $('[data-line=after]') }, slips = all('#trace .slip'), stones = all('.wide')
  let box: { top: number; h: number }[] = [], vw = innerWidth, vh = innerHeight, tops = 0
  let stage: Stage | null = null, film: typeof import('./world/film') | null = null, raf = 0, last = performance.now(), dead = false, choice: 'before' | 'after' | null = null, still = motionOff() || calm, dirty = 40, lastG = -1, src = 'top', held = true, closed: boolean | null = null
  lenis.stop() // until the opening screen lifts

  const measure = () => { vw = innerWidth; vh = innerHeight; const y = scrollY; box = acts.map((a) => { const r = a.getBoundingClientRect(); return { top: r.top + y, h: r.height } }); tops = html.scrollHeight; stage?.resize(vw, vh); dirty = 40 }
  /** Section index plus progress inside it. */
  const progress = (y: number) => { const q = calm ? y + vh * 0.5 : y; let i = 0; while (i < box.length - 1 && q >= box[i + 1].top) i++; return i + clamp((q - box[i].top) / box[i].h, 0, 0.9999) }

  const text = (g: number) => {
    for (const b of beats) { const p = g - b.sec, on = !held && p >= b.from && p < b.to; if (b.el.classList.contains('on') !== on) b.el.classList.toggle('on', on) }
    const n = Math.round(CALLS * clamp((g - at('trials') - 0.08) / 0.56)), s = calm ? CALLS : n; const label = s.toLocaleString('en'); if (count.textContent !== label) { count.textContent = label; lines.forEach((l, i) => { l.textContent = log[(Math.floor(s / 97) + i) % log.length] }) }
    const m = g - at('mend'); if (m < 0 || m >= 1) choice = null
    const after = choice ? choice === 'after' : m > 0.44 || calm; if (fix.after.hidden === after) { fix.after.hidden = !after; fix.before.hidden = after; radios.forEach((r) => { r.checked = (r.value === 'after') === after }) }
    if (stage) { const u = stage.shield.u.uMend, to = m < 0 && g < at('mend') ? 0 : choice ? (after ? 1 : 0) : calm ? 1 : smooth(m, 0.24, 0.52); u.value += (to - u.value) * (choice ? 0.09 : 1); if (Math.abs(to - u.value) > 0.002) dirty = 4 }
  }
  /** The track plays again when he opens the scroll: once per opening, armed again only when the scroll is shut. */
  const unrolls = (k: number) => { if (closed === null) closed = k < 0.09; else if (closed && k > 0.15) { closed = false; void ring() } else if (!closed && k < 0.09) { closed = true; hush() } }
  const lay = (o: Overlay) => {
    if (!held) unrolls(o.unrolled)
    if (calm) return
    const s = o.scroll; paper.style.visibility = s && s.open > 0.004 ? 'visible' : 'hidden'
    paper.style.opacity = s && s.ink < 1 ? s.ink.toFixed(2) : ''
    if (s?.scale) { paper.style.transform = `matrix(${s.scale.map((n) => n.toFixed(5)).join()},${s.x.toFixed(1)},${s.y.toFixed(1)})`; paper.style.clipPath = `inset(0 ${(100 - s.open * 100).toFixed(2)}% 0 0)` }
    else if (s?.width) { paper.style.width = `${s.width.toFixed(1)}px`; paper.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)`; paper.style.clipPath = `inset(0 ${(100 - s.open * 100).toFixed(2)}% -40px 0)` }
    else if (s) { paper.style.transform = 'none'; paper.style.clipPath = `inset(-40px ${(50 - s.open * 50).toFixed(2)}% -40px ${(50 - s.open * 50).toFixed(2)}%)` }
    veil.style.visibility = o.veil > 0 && o.veil < 4 && o.veil !== 2 ? 'visible' : 'hidden'
    const v = o.veil, y = v <= 1 ? 105 - 118 * v : v <= 2 ? -13 + 125 * (v - 1) : -13 - 132 * (v - 3); veil.style.transform = `translateY(${y.toFixed(1)}vh)`
    o.kept.forEach(([x, q], i) => { slips[i].style.transform = `translate(${clamp(x - 90, 12, vw - 230).toFixed(0)}px,${(q - 96).toFixed(0)}px)` })
    if (vw >= 720) o.stones.forEach(([x, q], i) => { stones[i].style.cssText = `position:absolute;left:0;top:0;transform:translate(${clamp(x, 32, vw - 32).toFixed(0)}px,${q.toFixed(0)}px)` })
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop); lenis.raf(now); if (html.scrollHeight !== tops) measure()
    const dt = (now - last) / 1000; last = now
    let g = progress(lenis.animatedScroll); text(g); const i = Math.floor(g)
    if (calm || !stage) { const id = ids[i] === 'armour' ? 'bridge' : ids[i]; if (calm && film) g = at(id) + film.stillAt[id]; if (!stage && html.classList.contains('flatfilm') && src !== id) { src = id; poster.parentElement!.querySelector('source')!.srcset = `/assets/stills/${id}-m.webp`; poster.src = `/assets/stills/${id}-d.webp` } }
    if (!stage || !film || document.hidden) { if (!stage) lay({ unrolled: 0, scroll: g >= at('seal') && g < at('seal') + 1 ? { x: 0, y: 0, scale: null, width: 0, open: 1, ink: 1 } : null, veil: 0, stones: [], kept: [] }); return }
    if (ids[i] === 'armour' && g - i > 0.25 && g - i < 0.6 && !calm) return // the plates cover the scene: rest the graphics card
    if (Math.abs(g - lastG) > 1e-5) dirty = still ? 3 : 1
    if ((still || held) && dirty <= 0) return
    dirty--; lastG = g; const measured = film.direct(stage, g, vw, vh, still ? 11 : now / 1000 % 3600); stage.frame(dt); lay(measured())
  }
  const point = (e: PointerEvent) => { if (stage) { stage.point((e.clientX / vw) * 2 - 1, 1 - (e.clientY / vh) * 2); dirty = Math.max(dirty, 1) } }, leave = () => stage?.point(null)
  const pause = (e: Event) => { still = (e as CustomEvent<boolean>).detail || calm; if (stage) stage.still = still; dirty = 3 }
  const focus = (e: FocusEvent) => { const b = beats.find((q) => q.el.contains(e.target as Node)); if (!b || calm || b.el.classList.contains('on')) return; const { top, h } = box[b.sec]; lenis.scrollTo(top + h * (Math.max(0, b.from) + 0.04), { immediate: true, force: true }) }
  const pick = (e: Event) => { const r = e.target as HTMLInputElement; if (r.name === 'mend') { choice = r.value as 'before' | 'after'; dirty = 60 } }

  measure(); const ro = new ResizeObserver(measure); ro.observe(document.body)
  addEventListener('pointermove', point, { passive: true }); addEventListener('pointerdown', point, { passive: true }); html.addEventListener('pointerleave', leave); addEventListener('motionchange', pause); root.addEventListener('focusin', focus); root.addEventListener('change', pick)
  raf = requestAnimationFrame(loop)
  const flat = () => { if (!dead) { on.ready(); html.classList.add('flatfilm'); html.classList.remove('live'); stage?.dispose(); stage = null; } }
  let lost = 0
  ;(async () => {
    setTimeout(on.ready, 25000) // a stalled download must not keep the visitor out: the still pictures stand in until the scene arrives
    if (!hasWebGL()) return flat()
    try {
      await Promise.all([document.fonts.load('40px "Zen Antique"', '矛盾'), new Promise((r) => setTimeout(r, 60))])
      const [{ Stage }, f] = await Promise.all([import('./world/stage'), import('./world/film')]); if (dead) return
      const st = new Stage(canvas, vw < 720 || matchMedia('(pointer: coarse)').matches ? 'low' : 'high', still, on.load)
      await st.load(); if (dead) return st.dispose()
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (++lost > 1) flat() })
      st.resize(vw, vh); film = f; f.direct(st, progress(lenis.animatedScroll), vw, vh, 11); st.frame(0.016); stage = st; dirty = 40; html.classList.add('live'); on.ready()
      Object.assign(window, { __ready: true, ...(import.meta.env.DEV ? { stage: st, lenis, film: f } : {}) })
    } catch (e) { console.error('The 3D scene could not start, showing still pictures instead.', e); flat() }
  })()
  return {
    /** Lifts the hold of the opening screen: text comes in, scrolling and motion start. */
    open() { held = false; last = performance.now(); lenis.start(); dirty = 3 },
    knock(i: number) { if (stage) { const p = stage.bridge.slabs[i].getWorldPosition(stage.shield.position.clone()); stage.water.ring(p.x, p.z + 0.9, 1.6, stage.water.u.uTime.value); dirty = still ? 3 : 1 } },
    stop() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); lenis.destroy(); hush(); removeEventListener('pointermove', point); removeEventListener('pointerdown', point); html.removeEventListener('pointerleave', leave); removeEventListener('motionchange', pause); root.removeEventListener('focusin', focus); root.removeEventListener('change', pick); stage?.dispose(); stage = null; html.classList.remove('live') },
  }
}
