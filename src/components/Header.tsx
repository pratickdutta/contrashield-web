import { useEffect, useRef, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Menu } from '@base-ui/react/menu'
import { List, Pause, Play, SpeakerHigh, SpeakerSlash, X } from '@phosphor-icons/react'
import { brand, chapters } from '../content/story'
import { motionOff, setMotionOff } from '../motion'
import { muted, ring, setMuted } from '../sound'
import { Ja, Mark, shine } from './ui'

export type PageId = 'home' | 'trials' | 'armour' | 'notes' | '404'
const pages: [PageId, string, string][] = [['trials', 'Trials', '/trials/'], ['armour', 'Armour', '/armour/'], ['notes', 'Notes', '/notes/']]

export function Header({ page }: { page: PageId }) {
  const [paused, setPaused] = useState(false), [quiet, setQuiet] = useState(false), [open, setOpen] = useState(false), bar = useRef<HTMLElement>(null), home = page === 'home' ? '' : '/'
  useEffect(() => {
    setPaused(motionOff()); setQuiet(muted()); let last = scrollY; const heard = (e: Event) => setQuiet((e as CustomEvent<boolean>).detail); addEventListener('soundchange', heard)
    const f = () => { const y = scrollY, h = bar.current; if (!h) return; h.classList.toggle('solid', y > 80); if (Math.abs(y - last) > 6) { h.classList.toggle('away', y > last && y > 300); last = y } }
    addEventListener('scroll', f, { passive: true }); f(); return () => { removeEventListener('scroll', f); removeEventListener('soundchange', heard) }
  }, [])
  const toggle = () => { setMotionOff(!paused); setPaused(!paused) }
  const pause = (<button type="button" className="link" onClick={toggle} aria-pressed={paused} title={paused ? 'Resume motion' : 'Pause motion'}>{paused ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}<span className="label" style={{ marginLeft: 8 }}>{paused ? 'Resume motion' : 'Pause motion'}</span></button>)
  const sound = page === 'home' && ((cls: string) => <button type="button" className={cls} onClick={() => { setMuted(!quiet); if (quiet) void ring() }} title={quiet ? 'Turn sound on' : 'Turn sound off'}>{quiet ? <SpeakerSlash size={20} aria-hidden /> : <SpeakerHigh size={20} aria-hidden />}<span className="label" style={{ marginLeft: 8 }}>{quiet ? 'Sound is off' : 'Sound is on'}</span></button>)
  return (
    <header className="top" ref={bar}>
      <a className="skip" href="#main">Skip to content</a>
      <a className="brand" href="/" aria-current={page === 'home' ? 'page' : undefined}><Mark />{brand.name}</a>
      <nav aria-label="Main">
        <Menu.Root orientation="horizontal" modal={false}>
          <Menu.Trigger className="link">Story</Menu.Trigger>
          <Menu.Portal><Menu.Positioner sideOffset={12} style={{ zIndex: 50 }}>
            <Menu.Popup className="noren" data-lenis-prevent>
              {chapters.map((c) => <Menu.LinkItem key={c.id} href={`${home}#${c.id}`} closeOnClick render={<a data-chapter={c.id} />}><Ja>{c.ja}</Ja>{c.en}</Menu.LinkItem>)}
              <Menu.LinkItem href="/notes/" className="text">Read the story as text</Menu.LinkItem>
            </Menu.Popup>
          </Menu.Positioner></Menu.Portal>
        </Menu.Root>
        {pages.map(([id, label, href]) => <a key={id} className="link" href={href} aria-current={page === id ? 'page' : undefined}>{label}</a>)}
        {sound && sound('link')}
        {pause}
      </nav>
      {page !== 'trials' && <a className="btn" href="/trials/" onPointerMove={shine}>Run a trial</a>}
      <span className="burger">
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger className="icon" aria-label="Open menu"><List size={24} aria-hidden /></Dialog.Trigger>
          <Dialog.Portal><Dialog.Popup className="sheet" data-lenis-prevent>
            <header><Dialog.Title style={{ font: 'inherit' }}>Story</Dialog.Title><Dialog.Close className="icon" aria-label="Close menu"><X size={24} aria-hidden /></Dialog.Close></header>
            <nav aria-label="Story and pages">
              {chapters.map((c) => <a key={c.id} href={`${home}#${c.id}`} onClick={() => setOpen(false)}><Ja>{c.ja}</Ja>{c.en}</a>)}
              {pages.map(([id, label, href]) => <a key={id} href={href}>{label}</a>)}
            </nav>
            <div className="row" style={{ marginTop: 20 }}><a className="btn" href="/trials/">Run a trial</a><button type="button" className="btn quiet" onClick={toggle}>{paused ? 'Resume motion' : 'Pause motion'}</button>{sound && sound('btn quiet')}</div>
          </Dialog.Popup></Dialog.Portal>
        </Dialog.Root>
      </span>
    </header>
  )
}
export function Footer() {
  return (
    <footer className="foot">
      <a className="brand" href="/"><Mark />{brand.name}</a>
      <nav aria-label="Footer"><a href="/">Home</a>{pages.map(([id, label, href]) => <a key={id} href={href}>{label}</a>)}<a href="/notes/#credits">Credits</a></nav>
      <span><Ja>矛盾</Ja> mujun, contradiction</span>
      <p className="dim">{brand.legal}</p>
    </footer>
  )
}
