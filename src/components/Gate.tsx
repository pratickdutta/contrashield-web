import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'
import { hush, muted, ring, seconds, setMuted } from '../sound'
import { Ja } from './ui'

// bristles of one brushed ring: each hair starts, ends and fades a little differently
const hairs = Array.from({ length: 22 }, (_, i) => { const n = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1, to = (x: number) => +x.toFixed(2); return { r: to(86 + i * 0.86 + n(1) * 0.5), w: to(0.5 + n(2) * 1.1), len: to(0.78 + n(3) * 0.17), lag: to(n(4) * 0.12), o: to(0.35 + n(5) * 0.65), turn: to(-112 + n(6) * 7) } }) // rounded: server and browser differ in the last digits of a sine

/** Someone who follows a link into the story, or comes back from another page here, has already seen the opening. */
function inside() {
  if (location.hash.length > 1) return true
  try { return !!document.referrer && new URL(document.referrer).origin === location.origin && performance.getEntriesByType('navigation').every((n) => (n as PerformanceNavigationTiming).type !== 'reload') } catch { return false }
}
/**
 * Opening screen with real loading progress. The site starts when the track has ended and the scene is ready.
 * If the browser blocks sound, or the visitor turns it off, the same time passes in silence. Skip starts the site at once.
 */
export function Gate({ bar, ready, onOpen }: { bar: RefObject<HTMLDivElement | null>; ready: boolean; onOpen: () => void }) {
  const [phase, setPhase] = useState<'' | 'armed' | 'open' | 'gone'>(''), [played, setPlayed] = useState(false), [skipped, setSkipped] = useState(false), [on, setOn] = useState(true)
  const turn = useRef(0), start = useRef(0), wait = useRef(0)
  /** Lets the rest of the track's length pass without sound. */
  const silent = () => { turn.current++; setOn(false); clearTimeout(wait.current); wait.current = window.setTimeout(() => setPlayed(true), Math.max(0, seconds() * 1000 - (performance.now() - start.current))) }
  const play = () => { const mine = ++turn.current; clearTimeout(wait.current); start.current = performance.now(); setOn(true); void ring().then((heard) => { if (mine !== turn.current) return; if (heard) setPlayed(true); else silent() }) }
  useEffect(() => {
    setPhase('armed') // until this runs, the style sheet lifts the screen by itself after a while
    if (inside()) setPlayed(true); else if (muted()) { setOn(false); setPlayed(true) } else play()
    return () => { turn.current++; clearTimeout(wait.current) }
  }, [])
  useEffect(() => { if (!skipped && !(ready && played)) return; setPhase('open'); onOpen(); const t = setTimeout(() => setPhase('gone'), 1300); return () => clearTimeout(t) }, [ready && played, skipped])
  if (phase === 'gone') return null
  return (
    <div className={`gate ${phase} ${ready ? 'ready' : ''}`} ref={bar} inert={phase === 'open'}>
      <div className="omen" aria-hidden="true"><span className="disc" /><svg viewBox="0 0 230 230">{hairs.map((h, i) => <circle key={i} cx="115" cy="115" r={h.r} pathLength="1" transform={`rotate(${h.turn} 115 115)`} style={{ '--len': h.len, '--lag': h.lag, strokeWidth: h.w, opacity: h.o } as CSSProperties} />)}</svg><Ja>矛</Ja><Ja>盾</Ja></div>
      <p className="brandname">ContraShield</p>
      <p className="pct" role="status"><span className="sr">Loading</span></p>
      <div className="corner">
        <button type="button" onClick={() => { if (on) { setMuted(true); silent() } else { setMuted(false); setPlayed(false); play() } }}>{on ? <SpeakerHigh size={20} aria-hidden /> : <SpeakerSlash size={20} aria-hidden />}{on ? 'Sound on' : 'Sound off'}</button>
        <button type="button" onClick={() => { turn.current++; hush(); setSkipped(true) }}>Skip</button>
      </div>
    </div>
  )
}
