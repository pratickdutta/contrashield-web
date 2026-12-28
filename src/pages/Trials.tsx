import { useEffect, useRef, useState } from 'react'
import { Check, Copy, WarningCircle } from '@phosphor-icons/react'
import { Footer, Header } from '../components/Header'
import { Choice, copy, shine } from '../components/ui'
import { useScene } from '../components/useScene'
import { MAX_CALLS, MAX_SEED, MAX_WASM, MIN_CALLS, RULES, isContractId, parseSeed, say, type Broke, type Rule, type Source, type TrialReply } from '../trial/shared'

type Result = { kind: 'ready' } | { kind: 'running' } | { kind: 'broke'; broke: Broke } | { kind: 'held'; n: number } | { kind: 'stopped' } | { kind: 'error'; why: string }
const N = (n: number) => n.toLocaleString('en')
const EXPLORER = 'https://stellar.expert/explorer/testnet'
const base64 = (f: File) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(',')[1] ?? ''); r.onerror = fail; r.readAsDataURL(f) })

export function Trials() {
  const canvas = useRef<HTMLCanvasElement>(null), list = useRef<HTMLPreElement>(null), counter = useRef<HTMLParagraphElement>(null), job = useRef(0), latest = useRef<string>(undefined), call = useRef<AbortController>(null), result = useRef<HTMLDivElement>(null)
  const [rule, setRule] = useState<Rule>('token'), [from, setFrom] = useState<'sample' | 'upload' | 'testnet'>('sample'), [version, setVersion] = useState<'written' | 'mended'>('written'), [file, setFile] = useState<File | null>(null), [contractId, setContractId] = useState(''), [wallet, setWallet] = useState(''), [sending, setSending] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [chain, setChain] = useState<{ testnet: boolean; registry: string | null }>({ testnet: false, registry: null }), [proof, setProof] = useState<{ wasmHash: string; sign?: string; tx?: string; recordError?: string } | null>(null), [total, setTotal] = useState(2000), [seed, setSeed] = useState('1467'), [bad, setBad] = useState(false), [r, setR] = useState<Result>({ kind: 'ready' }), [copied, setCopied] = useState('')
  const { scene, wake } = useScene(canvas, async (c, still) => { const { Hall } = await import('../world/hall'); await document.fonts.ready; return new Hall(c, still) })
  const running = r.kind === 'running'
  const show = (shot: number, state: 'ready' | 'running' | 'broke' | 'held' | 'stopped', mended: boolean) => { const s = scene.current; if (s) { s.shot = shot; s.state = state; s.mended = mended } wake.current() }
  const halt = () => { cancelAnimationFrame(job.current); call.current?.abort() }
  useEffect(() => halt, [])
  useEffect(() => { fetch('/api/config').then((x) => x.json()).then(setChain).catch(() => {}) }, [])
  useEffect(() => { if (r.kind !== 'ready') result.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' }) }, [r.kind])
  const reset = () => { halt(); setR({ kind: 'ready' }); setCopied(''); setProof(null); setSending(''); latest.current = undefined; show(0, 'ready', false) }

  /** The server runs the trial; the hall then plays the arrows up to where it ended. */
  async function start(v = version, s = seed) {
    const value = parseSeed(s); if (value === null) { setBad(true); document.getElementById('seed')?.focus(); return }
    setBad(false); setCopied(''); setProof(null); setSending(''); latest.current = undefined; halt()
    const refuse = (why: string) => setR({ kind: 'error', why })
    if (from === 'upload' && !file) return refuse('Choose a .wasm file first.')
    if (from === 'upload' && file!.size > MAX_WASM) return refuse('The contract file is over 128 KB.')
    if (from === 'testnet' && !isContractId(contractId.trim())) return refuse('A testnet contract ID starts with C and has 56 characters.')
    setR({ kind: 'running' }); const mended = from === 'sample' && v === 'mended', abort = (call.current = new AbortController()); show(0, 'running', mended)
    let reply: TrialReply
    try {
      const source: Source = from === 'sample' ? v : from, extra = from === 'upload' ? { wasm: await base64(file!) } : from === 'testnet' ? { contractId: contractId.trim() } : {}
      const res = await fetch('/api/trials', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rule, source, calls: total, seed: value, ...(wallet && chain.registry ? { wallet } : {}), ...extra }), signal: AbortSignal.any([abort.signal, AbortSignal.timeout(70_000)]) })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) throw new Error(data?.error ?? 'The trial server is not reachable.')
      reply = data
    } catch (e) {
      if (abort.signal.aborted) return
      setR({ kind: 'error', why: e instanceof Error && e.name === 'Error' ? e.message : 'The trial server is not reachable.' }); show(0, 'ready', false); return
    }
    if (abort.signal.aborted) return
    setProof(reply)
    const end = reply.broke ? reply.broke.at : reply.held, t0 = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / 1800), n = Math.round(end * k)
      if (k < 1) { if (counter.current) counter.current.textContent = N(n); show((n / total) * 1.05, 'running', mended); job.current = requestAnimationFrame(tick); return }
      if (reply.broke) { setR({ kind: 'broke', broke: reply.broke }); show(Math.max(0.2, end / total) * 1.05, 'broke', false) } else { setR({ kind: 'held', n: end }); show(1.05, 'held', mended) }
    }
    job.current = requestAnimationFrame(tick)
  }
  // the wallet library is loaded only when someone wants a wallet
  const connect = async () => {
    try {
      const f = await import('@stellar/freighter-api')
      if (!(await f.isConnected()).isConnected) return setNote('Freighter was not found. Install the extension, switch it to Testnet, and reload.')
      const got = await f.requestAccess()
      if (got.error || !got.address) return setNote('The wallet did not share an address.')
      setWallet(got.address); setNote(''); reset()
    } catch { setNote('The wallet could not be reached.') }
  }
  const record = async () => {
    const mine = proof?.sign
    if (!mine || busy) return
    // a newer trial replaces this one while the wallet is open: its result must not be overwritten
    const say = (text: string) => { if (latest.current === mine) setSending(text) }
    latest.current = mine; setBusy(true); say('Waiting for your wallet...')
    try {
      const f = await import('@stellar/freighter-api'), signed = await f.signTransaction(mine, { networkPassphrase: 'Test SDF Network ; September 2015', address: wallet })
      if (signed.error || !signed.signedTxXdr) return say('Not signed. Nothing was recorded.')
      say('Sending to testnet...')
      const res = await fetch('/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ xdr: signed.signedTxXdr }) })
      const data = await res.json()
      if (res.status === 502) { if (latest.current === mine) { setProof({ wasmHash: proof.wasmHash }); setSending('The record expired or your account changed. Run the trial again for a new one.') } return }
      if (!res.ok) return say(data.error ?? 'Testnet did not accept the record.')
      if (latest.current !== mine) return
      setProof({ wasmHash: proof.wasmHash, tx: data.tx }); setSending(data.pending ? 'Sent, not confirmed yet. Check the transaction in a moment.' : '')
    } catch { say('The record could not be sent.') } finally { setBusy(false) }
  }
  const stop = () => { halt(); setR({ kind: 'stopped' }); show(0, 'stopped', version === 'mended') }
  const again = <button type="button" className="btn" onPointerMove={shine} onClick={() => start()}>Run again</button>
  const fresh = () => { const s = String(Math.floor(Math.random() * (MAX_SEED + 1))); setSeed(s); setBad(false); return s }
  const calls = r.kind === 'broke' ? r.broke.calls.map(say).join('\n') : ''
  return (<>
    <Header page="trials" />
    <main id="main" className="hall">
      <div className="view"><img src="/assets/stills/hall.webp" alt="" /><canvas ref={canvas} aria-hidden="true" /><p className="sr">Picture: a wooden standing shield in a dark practice hall, in front of a round window with a red sun.</p></div>
      <div className="panel">
        <div><h1>Try to break it</h1><p style={{ marginTop: 14 }}>The server runs a Soroban token contract in the Soroban host and sends it random calls. Testnet is used only to fetch a contract you name or to record a result you sign.</p></div>
        <Choice legend="Contract" name="from" value={from} options={[['sample', 'Sample'], ['upload', 'Upload .wasm'], ['testnet', 'Testnet ID']]} onChange={(v) => { setFrom(v); reset() }} />
        {from === 'sample' && <Choice legend="Version" name="version" value={version} options={[['written', 'As written'], ['mended', 'Mended']]} onChange={(v) => { setVersion(v); reset() }} />}
        {from === 'upload' && <div className="field"><label htmlFor="wasm">Compiled token contract (.wasm, up to 128 KB)</label><input id="wasm" type="file" accept=".wasm,application/wasm" disabled={running} onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset() }} /><p className="small dim">The file is run in a sandbox and not kept.</p></div>}
        {from === 'testnet' && <div className="field"><label htmlFor="cid">Testnet contract ID</label><input id="cid" type="text" autoComplete="off" spellCheck={false} maxLength={56} placeholder="C..." value={contractId} disabled={running} onChange={(e) => { setContractId(e.target.value); reset() }} /><p className="small dim">Its code is fetched and a fresh copy is tested. Live balances are not touched.</p></div>}
        <Choice legend="Rule" name="rule" value={rule} options={[['token', 'Supply'], ['allowance', 'Allowance']]} onChange={(v) => { setRule(v); reset() }} />
        <div className="field"><p>{RULES[rule].rule}</p></div>
        <div className="field"><label htmlFor="calls">Calls: <output htmlFor="calls">{N(total)}</output></label><input id="calls" type="range" min={MIN_CALLS} max={MAX_CALLS} step={500} value={total} aria-valuetext={`${N(total)} calls`} onChange={(e) => { setTotal(+e.target.value); if (!running) reset() }} disabled={running} /></div>
        <div className="field"><label htmlFor="seed">Seed</label><div className="row"><input id="seed" type="text" inputMode="numeric" autoComplete="off" maxLength={6} value={seed} disabled={running} aria-invalid={bad} aria-describedby={bad ? 'seed-error' : undefined} onChange={(e) => { setSeed(e.target.value); setBad(false) }} onBlur={() => setBad(parseSeed(seed) === null)} /><button type="button" className="btn quiet" disabled={running} onClick={() => { fresh(); reset() }}>New seed</button></div>{bad && <p id="seed-error" className="err small" style={{ marginTop: 8 }}>Use a whole number from 0 to 999999.</p>}</div>
        {chain.registry && <div className="field">{wallet ? <p>Wallet <span title={wallet} className="code">{wallet.slice(0, 5)}...{wallet.slice(-5)}</span> connected. After a trial you can record the result.</p> : <><button type="button" className="btn quiet" onClick={connect}>Connect wallet</button>{note && <p className="small err" role="status" style={{ marginTop: 8 }}>{note}</p>}<p className="small dim" style={{ marginTop: 8 }}>Optional. Uses Freighter on Stellar testnet, to record results under your address. Connect before you start: connecting clears the current result.</p></>}</div>}
        <div className={r.kind === 'broke' || r.kind === 'held' ? 'go rest' : 'go'}>{running ? <button type="button" className="btn quiet" onClick={stop}>Stop the trial</button> : <button type="button" className="btn" onPointerMove={shine} onClick={() => start()}>Start the trial</button>}</div>
        <div className="result" ref={result}>
          <div role="status">{r.kind === 'ready' ? <p>Choose a contract and start. Signatures are accepted automatically, so missing permission checks are not detected.</p> : r.kind === 'running' ? <p>The trial is running on the server. A long one can take some seconds.</p> : r.kind === 'broke' ? <h2 style={{ fontSize: 'var(--t-3)' }}><WarningCircle size={24} aria-hidden style={{ display: 'inline', verticalAlign: '-4px', color: 'var(--shu-light)' }} /> The rule broke at call {N(r.broke.at)}.</h2> : r.kind === 'held' ? <h2 style={{ fontSize: 'var(--t-3)' }}><Check size={24} aria-hidden style={{ display: 'inline', verticalAlign: '-4px', color: 'var(--andon)' }} /> The rule held in {N(r.n)} random calls. This is evidence, not proof.</h2> : r.kind === 'error' ? <p className="err">{r.why}</p> : <p>Stopped. No result.</p>}</div>
          {running && <p className="num" ref={counter} aria-hidden="true">0</p>}
          {r.kind === 'broke' && <><div className="two"><div><p>{RULES[rule].left}</p><p className="num">{BigInt(r.broke.left).toLocaleString('en')}</p></div><div><p>{RULES[rule].right}</p><p className="num" style={{ color: 'var(--shu-light)' }}>{BigInt(r.broke.right).toLocaleString('en')}</p></div></div>
            <div><p style={{ marginBottom: 8 }}>Every call here is needed to break it</p><pre className="calls" ref={list} tabIndex={0}>{calls}</pre></div>
            <div className="row">{from === 'sample' && version === 'written' && <button type="button" className="btn" onPointerMove={shine} onClick={() => { setVersion('mended'); start('mended') }}>Try the mended version</button>}<button type="button" className="btn quiet" onClick={async () => { setCopied(await copy(calls, list.current)); setTimeout(() => setCopied(''), 2000) }}><Copy size={20} aria-hidden /><span aria-live="polite">{copied || 'Copy the calls'}</span></button><button type="button" className="btn quiet" onClick={() => start()}>Run again</button></div></>}
          {proof && (r.kind === 'broke' || r.kind === 'held') && <div className="proof"><p className="small dim">Code hash {proof.wasmHash}</p>{proof.sign && <><button type="button" className="btn" onClick={record} disabled={busy}>Sign and record on testnet</button><p className="small dim">Public: your address, the code hash, seed and outcome. Your wallet pays the testnet fee.</p></>}{sending && <p role="status">{sending}</p>}{proof.tx && <p><a href={`${EXPLORER}/tx/${proof.tx}`} rel="noreferrer" target="_blank">{sending ? 'See the transaction' : 'Recorded on testnet: see the transaction'}</a></p>}{proof.recordError && <p className={proof.recordError.startsWith('The mended') ? 'small dim' : 'err'}>{proof.recordError}</p>}</div>}
          {r.kind === 'held' && <div className="row">{again}<button type="button" className="btn quiet" onClick={() => start(version, fresh())}>New seed</button></div>}
          {(r.kind === 'stopped' || r.kind === 'error') && <div className="row">{again}</div>}
        </div>
      </div>
    </main><Footer /></>)
}
