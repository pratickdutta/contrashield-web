import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Gate } from '../components/Gate'
import { Footer, Header } from '../components/Header'
import { Beat, Choice, Ja, Rise, copy, shine } from '../components/ui'
import { parts } from '../content/armour'
import { brand, calls, contract, copy as t, guilty, log, rules, sections, type SectionId } from '../content/story'
import { startFilm } from '../film-page'

const len = Object.fromEntries(sections.map((s) => [s.id, s.len])) as Record<SectionId, number>
const Act = ({ id, pic, children }: { id: SectionId; pic: string; children: ReactNode }) => (
  <section className="act" id={id} style={{ '--len': len[id] } as CSSProperties}><div className="pin"><p className="sr">Picture: {pic}</p>{children}</div></section>
)
const Code = () => (<pre tabIndex={0} data-lenis-prevent-horizontal aria-label="Example contract in Rust">{contract.split(/(mint|transfer)(?=\()/).map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s))}</pre>)

export function Home() {
  const root = useRef<HTMLDivElement>(null), slips = useRef<HTMLOListElement>(null), [said, setSaid] = useState('Copy the two calls'), [knock, setKnock] = useState(-1), film = useRef<ReturnType<typeof startFilm>>(null), bar = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false)
  useEffect(() => {
    const page = root.current!; page.inert = true // set here, not in the markup, so the page still works without scripts
    film.current = startFilm(page, { load: (p) => bar.current?.style.setProperty('--load', (p * 0.97).toFixed(3)), ready: () => { bar.current?.style.setProperty('--load', '1'); setReady(true) } })
    return () => film.current?.stop()
  }, [])
  const open = () => { root.current!.inert = false; film.current?.open() }
  const copyCalls = async () => { setSaid(await copy(calls.join('\n'), slips.current)); setTimeout(() => setSaid('Copy the two calls'), 2000) }
  return (<>
    <Gate bar={bar} ready={ready} onOpen={open} />
    <div ref={root}>
      <div className="scene" aria-hidden="true"><picture><source media="(max-width: 719px)" srcSet="/assets/stills/top-m.webp" /><img src="/assets/stills/top-d.webp" alt="" fetchPriority="high" /></picture><canvas /></div>
      <div className="veil" aria-hidden="true" />
      <Header page="home" />
      <main id="main">
        <Act id="top" pic={t.top.pic}>
          <h1><Beat as="span" from={-1} to={0.62} className="one"><Rise text={t.top.h[0]} /></Beat> <Beat as="span" from={-1} to={0.62} className="two"><Rise text={t.top.h[1]} /></Beat></h1>
          <Beat from={-1} to={0.62} className="l b"><p>{t.top.p}</p><div className="row"><a className="btn" href="/trials/" onPointerMove={shine}>Run a trial</a><a className="btn quiet" href="#mujun">Follow the story</a></div></Beat>
          <Beat from={-1} to={0.62} className="note"><p className="small">{brand.note}</p></Beat>
        </Act>
        <Act id="mujun" pic={t.mujun.pic}>
          <Beat from={0.08} to={0.62} className="l said"><p><Ja>矛</Ja> hoko, spear</p><p>{t.mujun.left}</p></Beat>
          <Beat from={0.16} to={0.62} className="r said"><p><Ja>盾</Ja> tate, shield</p><p>{t.mujun.right}</p></Beat>
          <Beat from={0.66} to={0.97} className="end"><h2>{t.mujun.h}</h2><p>{t.mujun.p}</p><p className="small dim">{t.mujun.s}</p></Beat>
        </Act>
        <Act id="seal" pic={t.seal.pic}>
          <Beat from={0.5} to={0.95} className="t"><h2><Rise text={t.seal.h} /></h2><p>{t.seal.p}</p></Beat>
          <figure className="paper"><Code /><figcaption>{t.seal.cap}</figcaption><Beat from={0.7} to={1} className="stamp"><Ja>合格</Ja>Passed</Beat></figure>
        </Act>
        <Act id="vow" pic={t.vow.pic}><Beat from={0.14} to={0.93}><div><h2 style={{ fontSize: 'var(--t-3)' }}><Rise text={t.vow.h} /></h2><p className="rule">{t.vow.rule}</p></div><p>{t.vow.p}</p></Beat></Act>
        <Act id="trials" pic={`${t.trials.pic} ${t.trials.pic2}`}>
          <Beat from={0.05} to={0.7} className="l count"><h2><Rise text={t.trials.h} /></h2><p>{t.trials.p}</p><p className="num" data-count>12,415</p><p className="small">{t.trials.cap}</p><div className="code log" data-log aria-hidden="true">{log.slice(0, 3).map((l) => <div key={l}>{l}</div>)}</div></Beat>
          <Beat from={0.8} to={0.985} className="look"><p>{t.trials.tell}</p></Beat>
        </Act>
        <Act id="yokai" pic={t.yokai.pic}>
          <Beat from={0.2} to={0.95} className="say"><h2><Rise text={t.yokai.h} /></h2><p>{t.yokai.p}</p><p className="slip">{guilty.before}</p></Beat>
          <Beat from={0.5} to={0.95} className="sums"><div><p>Sum of balances</p><p className="num bad">140</p></div><div><p>Total supply</p><p className="num">100</p></div></Beat>
        </Act>
        <Act id="trace" pic={t.trace.pic}>
          <Beat from={0.08} to={0.95} className="say"><h2><Rise text={t.trace.h} /></h2><p>{t.trace.p}</p><button type="button" className="btn quiet" onClick={copyCalls} aria-live="polite">{said}</button></Beat>
          <Beat from={0.5} to={0.95} className="kept"><ol ref={slips}>{calls.map((c, i) => <li key={c} className="slip">{c}<small>supply 100, balances {i ? 140 : 100}</small></li>)}</ol></Beat>
        </Act>
        <Act id="mend" pic={t.mend.pic}>
          <Beat from={0.13} to={0.95} className="say"><h2><Rise text={t.mend.h} /></h2><p>{t.mend.p}</p><Choice legend="Show the line" name="mend" options={[['before', 'Before'], ['after', 'After']]} />
            <div className="fix" tabIndex={0} data-lenis-prevent-horizontal><span data-line="before">{'write(&e, &to, '}<mark>b</mark>{' + amt);'}</span><span data-line="after" hidden>{'write(&e, &to, '}<ins>{'read(&e, &to)'}</ins>{' + amt);'}</span></div></Beat>
          <Beat from={0.7} to={0.97} className="stamp"><Ja>試験済</Ja>Tested</Beat>
        </Act>
        <Act id="bridge" pic={t.bridge.pic}>
          <Beat from={0.06} to={0.96} className="say"><h2>{t.bridge.h}</h2><p>{t.bridge.p}</p></Beat>
          <Beat from={0.06} to={0.96} className="verse"><Ja>石橋を叩いて渡る</Ja><span className="small">ishibashi o tataite wataru</span></Beat>
          <Beat from={0.12} to={0.96} className="stones"><div className="knocks">{rules.map((r, i) => <span className="wide" key={r}><button type="button" className="knock" aria-label={`Knock on stone ${i + 1}`} aria-pressed={knock === i} onClick={() => { setKnock(i); film.current?.knock(i) }}>{i + 1}</button></span>)}</div><p role="status" className="ja" style={{ fontSize: 'var(--t-3)', minHeight: '1.6em' }}>{knock < 0 ? '' : rules[knock]}</p><p className="small">{t.bridge.cap}</p></Beat>
        </Act>
        <section className="act flat" id="armour"><h2>{t.armour.h}</h2>
          <div className="plates">{parts.map((a) => <a key={a.id} className="plate" href={`/armour/#${a.id}`}><span className="name">{a.name}, {a.en}</span><p>{a.title} {a.text}</p><Ja>{a.ja}</Ja></a>)}</div>
          <a className="btn quiet" href="/armour/">{t.armour.link}</a></section>
        <Act id="evidence" pic={t.evidence.pic}><Beat from={0.02} to={1} className="say"><h2><Rise text={t.evidence.h} /></h2><p>{t.evidence.p}</p><a className="btn" href="/trials/" onPointerMove={shine}>Run a trial</a></Beat></Act>
      </main>
      <Footer />
    </div>
  </>)
}
