import { useEffect, useRef, type RefObject } from 'react'
import { hasWebGL, motionOff, reduced } from '../motion'

interface Scene { still: boolean; load(): Promise<void>; resize(w: number, h: number): void; point(x: number, y: number): void; frame(dt: number): void; dispose(): void }
/** Runs one 3D scene in one canvas: loads it lazily, draws only while visible, stops when motion is off, cleans up. */
export function useScene<T extends Scene>(canvas: RefObject<HTMLCanvasElement | null>, make: (c: HTMLCanvasElement, still: boolean) => Promise<T>, ready?: (s: T) => void) {
  const scene = useRef<T>(null), wake = useRef<() => void>(() => {})
  useEffect(() => {
    const c = canvas.current!; let dead = false, raf = 0, last = performance.now(), seen = true, left = 30, still = motionOff() || reduced(), s: T | null = null
    const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = Math.min((t - last) / 1000, 0.2); last = t; if (!s || !seen || document.hidden || (still && left-- <= 0)) return; s.frame(dt) }
    const size = () => { s?.resize(c.clientWidth, c.clientHeight); left = 3 }, ro = new ResizeObserver(size), io = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    const point = (e: PointerEvent) => { const r = c.getBoundingClientRect(); s?.point(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2) }, motion = (e: Event) => { still = (e as CustomEvent<boolean>).detail || reduced(); if (s) s.still = still; left = 3 }
    wake.current = () => { left = 3 }
    if (hasWebGL()) make(c, still).then(async (x) => { if (dead) return x.dispose(); await x.load(); if (dead) return x.dispose(); s = scene.current = x; size(); x.frame(0.016); c.classList.add('ready'); ready?.(x); Object.assign(window, { __ready: true, ...(import.meta.env.DEV ? { scene3d: x } : {}) }) }).catch((e) => console.error('The 3D scene could not start, showing a still picture instead.', e))
    else Object.assign(window, { __ready: true })
    ro.observe(c); io.observe(c); addEventListener('pointermove', point, { passive: true }); addEventListener('motionchange', motion); raf = requestAnimationFrame(loop)
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', point); removeEventListener('motionchange', motion); s?.dispose(); scene.current = null }
    // the scene is created once for the life of the page
  }, [])
  return { scene, wake }
}
