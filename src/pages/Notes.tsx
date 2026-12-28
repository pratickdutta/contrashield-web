import { useEffect } from 'react'
import { Footer, Header } from '../components/Header'
import { credits, libraries, made, music } from '../content/credits'
import { words } from '../content/japanese'
import { calls, contract, copy as t, guilty, rules } from '../content/story'

const story = [
  [t.top.h.join(' '), [t.top.p], t.top.pic], [t.mujun.h, [t.mujun.left, t.mujun.right, t.mujun.p, t.mujun.s], t.mujun.pic], [t.seal.h, [t.seal.p], t.seal.pic], [t.vow.h, [`${t.vow.rule}. ${t.vow.p}`], t.vow.pic],
  [t.trials.h, [t.trials.p, 'The rule breaks after 12,415 simulated calls.'], `${t.trials.pic} ${t.trials.pic2}`], [t.yokai.h, [t.yokai.p, 'Sum of balances: 140. Total supply: 100.'], t.yokai.pic], [t.trace.h, [t.trace.p, `First ${calls[0]}: supply 100, balances 100. Then ${calls[1]}: supply 100, balances 140.`], t.trace.pic],
  [t.mend.h, [t.mend.p, `Before: ${guilty.before} After: ${guilty.after}`], t.mend.pic], [t.bridge.h, [t.bridge.p, rules.join(' ')], t.bridge.pic], [t.evidence.h, [t.evidence.p], t.evidence.pic],
] as const
const Out = ({ href, children }: { href: string; children: string }) => <a href={href} rel="noreferrer">{children}</a>

export function Notes() {
  useEffect(() => { document.documentElement.style.background = '#ece2cf' }, [])
  return (<>
    <Header page="notes" />
    <main id="main"><article>
      <h1>Notes</h1>
      <h2 id="story">The story as text</h2>
      {story.map(([h, ps, pic]) => <section key={h}><h3>{h}</h3>{ps.map((p) => <p key={p}>{p}</p>)}<p className="small">Picture: {pic}</p></section>)}
      <h3>The example contract</h3><pre className="calls" tabIndex={0} style={{ background: '#f6efe1' }}>{contract}</pre>
      <h2 id="words">The words</h2>
      <dl className="words">{words.map((w) => <div key={w.ja}><dt lang="ja">{w.ja}</dt><dd><span lang="ja">{w.kana}</span>, {w.romaji}</dd><dd><strong>{w.en}</strong></dd><dd className="small">Used for: {w.where}</dd></div>)}</dl>
      <h2 id="limits">What ContraShield does and does not do</h2>
      <ul><li>The figures in the story are an illustration.</li><li>The Trials page runs a compiled Soroban token contract on the server, in the Soroban host: the sample, your own .wasm file, or the code of a testnet contract.</li><li>It checks two rules, on tokens with the standard mint, balance, transfer and allowance functions. Other kinds of contract are not supported.</li><li>It runs a fresh copy. Live balances and stored data are never read or changed.</li><li>A fresh copy needs setup values, which the runner fills itself: a test account for an address, false for a yes-or-no value, 7 for a number and "Trial" for text. A contract that behaves differently with other values is not covered.</li><li>Every signature is accepted during a trial, so missing permission checks are not detected.</li><li>A contract can tell it is in a test (the ledger number starts at 100) and behave differently there. A record says what this code did in this trial, nothing more.</li><li>The mended sample is not recorded on testnet, because it shares its code hash with the sample as written.</li><li>A rule that held is evidence, not proof.</li><li>This is not a security audit.</li></ul>
      <h2 id="privacy">Privacy</h2>
      <p>There are no accounts, cookies or analytics. The server keeps your IP address in memory for about a minute to limit how often trials run, and does not write it to disk. An uploaded contract is run and then discarded. If you connect a wallet, its public address is sent with your trial. If you sign a record, your address, the code hash, rule, seed, call count and outcome become public on Stellar testnet. The site never sees your secret key. Your browser stores your sound and motion choices.</p>
      <h2 id="credits">Credits</h2>
      <p>{made}</p>
      <p>{music}</p>
      <ul>{credits.map((c) => <li key={c.what}>{c.what}, by {c.by}. <Out href={c.url}>Source</Out>, <Out href={c.licenceUrl}>{c.licence}</Out>{c.note ? `, ${c.note}` : ''}.</li>)}</ul>
      <h3>Software</h3>
      <ul>{libraries.map(([n, u, l, lu]) => <li key={n}><Out href={u}>{n}</Out>, <Out href={lu}>{l}</Out>.</li>)}</ul>
    </article></main><Footer /></>)
}
