import { Fragment, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Footer, Header } from '../components/Header'
import { Ja } from '../components/ui'
import { useScene } from '../components/useScene'
import { parts, type PartId } from '../content/armour'

export function Armour() {
  const canvas = useRef<HTMLCanvasElement>(null), held = useRef<[number, number] | null>(null), [part, setPart] = useState<PartId | 'all'>('all'), now = useRef(part)
  const { scene, wake } = useScene(canvas, async (c, still) => { const { Museum } = await import('../world/armour'); return new Museum(c, still) }, (s) => { if (now.current !== 'all') s.choose(now.current) })
  const choose = (p: PartId | 'all') => { now.current = p; setPart(p); scene.current?.choose(p); wake.current(); requestAnimationFrame(() => document.getElementById(`${p}-text`)?.parentElement!.scrollIntoView({ block: 'nearest' })) } // on phones the model covers the top of the page
  useEffect(() => { const f = () => { const id = location.hash.slice(1); if (parts.some((p) => p.id === id)) choose(id as PartId) }; f(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const turn = (deg: number) => { scene.current?.turn(deg); wake.current() }
  const move = (e: PointerEvent) => { if (!held.current) return; scene.current?.drag(e.clientX - held.current[0], e.pointerType === 'mouse' ? e.clientY - held.current[1] : 0); held.current = [e.clientX, e.clientY]; wake.current() }, drop = () => { held.current = null }
  return (<>
    <Header page="armour" />
    <main id="main">
      <div className="hall flip">
        <div className="panel"><div><h1>Armour and spear</h1><p style={{ marginTop: 14 }}>Four parts of the armour, one spear. Each stands for one question about a rule.</p></div>
          <ul className="parts">{parts.map((p) => <li key={p.id}><button type="button" aria-expanded={part === p.id} aria-controls={`${p.id}-text`} onClick={() => choose(part === p.id ? 'all' : p.id)}><Ja>{p.ja}</Ja><strong>{p.name}, {p.en}</strong></button><p id={`${p.id}-text`} hidden={part !== p.id}><b>{p.title}</b>{p.text}</p></li>)}</ul>
          <p className="small dim">A coded model made for this site, in the style of laced armour (gusoku). The way its pieces join was checked against photographs of three armours in The Met: objects {[22020, 24975, 894753].map((n, i) => <Fragment key={n}>{i > 0 && (i < 2 ? ', ' : ' and ')}<a href={`https://www.metmuseum.org/art/collection/search/${n}`}>{n}</a></Fragment>)}. It is not a copy of one piece.</p></div>
        <div className="view"><div className="stand"><img src="/assets/stills/suit.webp" alt="" /><canvas ref={canvas} className="grab" tabIndex={0} role="img" aria-label="A suit of red-laced Japanese armour on its box, with a spear. Use the left and right arrow keys to turn it."
            onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turn(e.key === 'ArrowLeft' ? -15 : 15) } }}
            onPointerDown={(e) => { held.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} /></div>
          <div className="turn"><button type="button" className="btn quiet" onClick={() => turn(-15)}>Turn left</button><button type="button" className="btn quiet" onClick={() => turn(15)}>Turn right</button></div></div>
      </div>
      <section className="wide-text"><div><h2>Why a standing shield</h2><p>A tate (<span lang="ja">楯</span>) was a wooden shield that stood on its own, so the people behind it had both hands free. A test suite should do the same.</p><p className="small dim"><span lang="ja">盾</span> and <span lang="ja">楯</span> are both read tate, shield. <span lang="ja">盾</span> is the everyday character and the one in <span lang="ja">矛盾</span>. <span lang="ja">楯</span> is often used for the standing plank kind.</p></div><img src="/assets/stills/hall.webp" alt="A plank shield standing on its own in front of a round window" loading="lazy" /></section>
    </main><Footer /></>)
}
