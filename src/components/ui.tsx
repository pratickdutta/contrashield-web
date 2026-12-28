import type { CSSProperties, PointerEvent, ReactNode } from 'react'

// docs/logo/mark.svg without its tile, cropped to the sun so it reads at 30px
export const Mark = () => (
  <svg viewBox="22 22 156 156" aria-hidden="true">
    <circle cx="100" cy="100" r="72" fill="#c4120a" />
    <path fill="#f3ede6" d="M70 56h18v96H70zM91 49h18v103H91zM112 56h18v96h-18z" />
    <g transform="rotate(-32 100 110)" fill="#0d0c0c" stroke="#f3ede6" strokeWidth="4" strokeLinejoin="round"><path d="M22 105h56v10H22z" /><path d="M74 110l13-13 41 13-41 13z" /></g>
  </svg>
)
/** The highlight on the lacquer follows the pointer. */
export const shine = (e: PointerEvent<HTMLElement>) => e.currentTarget.style.setProperty('--x', `${e.nativeEvent.offsetX}px`)

/** Headline that rises letter by letter. Screen readers get the plain sentence. */
export function Rise({ text }: { text: string }) {
  let n = 0; const all = text.replace(/ /g, '').length, at = (i: number) => Math.round(Math.min(320, 14 * all) * (1 - (1 - i / all) ** 1.7))
  return (<><span className="sr">{text}</span><span aria-hidden="true">{text.split(' ').map((w, i) => (<span key={i}>{i > 0 && ' '}<span style={{ whiteSpace: 'nowrap' }}>{[...w].map((c, k) => <span key={k} className="ch" style={{ '--d': `${at(n++)}ms` } as CSSProperties}>{c}</span>)}</span></span>))}</span></>)
}
/** Text that is present while the section progress is between `from` and `to`. */
export const Beat = ({ from, to, className = '', children, as: T = 'div' }: { from: number; to: number; className?: string; children: ReactNode; as?: 'div' | 'span' | 'p' }) => <T className={`beat ${className}`} data-from={from} data-to={to}>{children}</T>
export const Ja = ({ children }: { children: string }) => <span className="ja" lang="ja">{children}</span>

export function Choice<T extends string>({ legend, name, options, value, onChange }: { legend: string; name: string; options: [T, string][]; value?: T; onChange?: (v: T) => void }) {
  return (<fieldset className="choice"><legend>{legend}</legend><div>{options.map(([v, label], i) => (<label key={v}><input type="radio" name={name} value={v} {...(value === undefined ? { defaultChecked: i === 0 } : { checked: value === v })} onChange={() => onChange?.(v)} /><span>{label}</span></label>))}</div></fieldset>)
}
/** Copies text. When the browser refuses, the text gets selected and the button says what to press. */
export async function copy(text: string, source: HTMLElement | null): Promise<string> {
  try { await navigator.clipboard.writeText(text); return 'Copied' } catch {
    if (source) { const r = document.createRange(); r.selectNodeContents(source); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r) }
    return 'Press Ctrl+C to copy'
  }
}
