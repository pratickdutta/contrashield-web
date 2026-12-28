/** The whole backend: serves the built site and runs trials of the contract. No database, no accounts, no dependencies. */
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { MAX_WASM, parseRequest, type TrialRequest } from '../src/trial/shared.ts'

const MAX_BODY = 180_000 // room for a 128 KB contract file as base64
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' }

export interface Chain {
  /** The registry's address, or null when results cannot be recorded. */
  registry: string | null
  fetchWasm: (contractId: string) => Promise<Buffer>
  /** Returns the transaction for the visitor's wallet to sign. */
  prepare: (wallet: string, wasmHash: Buffer, rule: number, seed: number, calls: number, brokeAt: number) => Promise<string>
  /** Sends the signed transaction and returns its hash. */
  submit: (signed: string) => Promise<{ tx: string; pending?: boolean }>
}
export interface Job { rule: string; calls: number; seed: number; flag: boolean; wasm: Buffer; limit: number }

export interface Options {
  dist: string
  /** Runs one trial and resolves with the harness's JSON line. */
  run?: (job: Job, signal: AbortSignal) => Promise<string>
  bin?: string
  /** The built sample contract. */
  sample?: string
  chain?: Chain
  perMinute?: number
  atOnce?: number
  /** Set only behind a reverse proxy that appends the real address to X-Forwarded-For. */
  trustProxy?: boolean
  /** The header the proxy puts the visitor's address in. */
  ipHeader?: string
}

// a stranger's contract gets less time than the sample: one of them must not hold the server for long
const SAMPLE_TIMEOUT = 45_000, STRANGER_TIMEOUT = 15_000
/** Why the runner died, in words for the visitor; null when it is our own fault. */
export const died = (e: { killed?: boolean; signal?: string | null; code?: unknown }) =>
  e.killed ? 'The trial took too long on this server. Try fewer calls.' : e.signal || e.code === 134 ? 'The contract used too much memory and was stopped.' : null

const harness = (bin: string) => (job: Job, signal: AbortSignal) => new Promise<string>((done, fail) => {
  // arguments go as a list, never through a shell; the contract goes in on standard input and is never written to disk
  const args = [job.rule, String(job.calls), String(job.seed), String(job.flag)]
  // a stranger's contract can eat memory across calls, so Linux caps the process (and runs it behind the web server)
  const [cmd, argv] = process.platform === 'linux' ? ['/usr/bin/prlimit', ['--as=200000000', '--core=0', '/usr/bin/nice', bin, ...args]] : [bin, args]
  const child = execFile(cmd, argv, { signal, timeout: job.limit, maxBuffer: 64 * 1024, windowsHide: true, env: {} }, (e, out) => (e ? fail(e) : done(out)))
  child.stdin!.on('error', () => {}); child.stdin!.end(job.wasm)
})

/** Every file of the build is read once. A request can only name a key of this map, so no path can leave the folder. */
function load(dist: string) {
  const files = new Map<string, { body: Buffer; gz?: Buffer; type: string; cache: string }>(), hashes = new Set<string>()
  if (!existsSync(dist)) return { files, hashes }
  for (const f of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue
    const full = path.join(f.parentPath, f.name), url = '/' + path.relative(dist, full).split(path.sep).join('/'), ext = path.extname(f.name), type = TYPES[ext] ?? 'application/octet-stream', body = readFileSync(full)
    if (ext === '.html') for (const m of body.toString().matchAll(/<script>([\s\S]*?)<\/script>/g)) hashes.add(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
    const cache = ext === '.html' ? 'no-cache' : /^\/assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(url) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
    files.set(url, { body, gz: /^(text|image\/svg|model)/.test(type) ? gzipSync(body) : undefined, type, cache })
  }
  return { files, hashes }
}

/** One visitor's key: IPv4 as it is, IPv6 by its /64 block, which is what one customer usually holds. */
export function visitor(ip: string) {
  const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i); if (v4) return v4[1]
  if (!ip.includes(':')) return ip
  const [head, tail] = ip.split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : []
  return [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b].slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')
}

export function app({ dist, run, bin = '', sample = '', chain, perMinute = 20, atOnce = 1, trustProxy = false, ipHeader = 'x-forwarded-for' }: Options) {
  const { files, hashes } = load(dist), runner = run ?? harness(bin), ready = !!run || (existsSync(bin) && existsSync(sample))
  const sampleWasm = existsSync(sample) ? readFileSync(sample) : Buffer.from('\0asm')
  const csp = `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' ${[...hashes].join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  const hits = new Map<string, { n: number; until: number }>(), running = new Set<string>(), used = { sample: 0, stranger: 0 }
  // addresses leave memory about a minute after their window ends, also on a quiet server
  const sweep = setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.until <= now) hits.delete(k) }, 30_000).unref()

  const json = (res: ServerResponse, status: number, data: unknown, extra: Record<string, string> = {}) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra }); res.end(typeof data === 'string' ? data : JSON.stringify(data))
  }
  /** Seconds to wait, or 0 when the caller may go on. Kept in memory: one server, reset on restart. */
  const limited = (ip: string) => {
    const now = Date.now()
    let h = hits.get(ip)
    if (!h || h.until <= now) { if (hits.size >= 50_000) return 60; hits.set(ip, (h = { n: 0, until: now + 60_000 })) }
    return ++h.n > perMinute ? Math.ceil((h.until - now) / 1000) : 0
  }
  const read = (req: IncomingMessage) => new Promise<string>((done, fail) => {
    const parts: Buffer[] = []; let size = 0
    req.on('data', (c: Buffer) => { size += c.length; if (size > MAX_BODY) req.destroy(); else parts.push(c) }).on('end', () => done(Buffer.concat(parts).toString())).on('error', fail).on('close', () => fail(new Error('closed')))
  })

  /** The checks every POST passes. Returns the visitor's key, or null when the request has been answered. */
  function gate(req: IncomingMessage, res: ServerResponse, max: number) {
    if (req.method !== 'POST') return void json(res, 405, { error: 'Use POST.' }, { allow: 'POST' })
    const origin = req.headers.origin
    if (origin && URL.parse(origin)?.host !== req.headers.host) return void json(res, 403, { error: 'Cross-site requests are not accepted.' })
    if (!req.headers['content-type']?.startsWith('application/json')) return void json(res, 415, { error: 'Send JSON.' })
    const length = req.headers['content-length']
    if (length === undefined) return void json(res, 411, { error: 'Content-Length is required.' })
    if (+length > max) return void json(res, 413, { error: 'Request too large.' })
    const ip = visitor((trustProxy && String(req.headers[ipHeader] ?? '').split(',').at(-1)!.trim()) || req.socket.remoteAddress || '')
    const wait = limited(ip)
    if (wait) return void json(res, 429, { error: 'Too many requests. Try again in a minute.' }, { 'retry-after': String(wait) })
    return ip
  }

  async function submit(req: IncomingMessage, res: ServerResponse) {
    if (!gate(req, res, 8192)) return
    let xdr: unknown
    try { xdr = JSON.parse(await read(req)).xdr } catch { /* refused below */ }
    if (typeof xdr !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(xdr)) return json(res, 400, { error: 'Send the signed transaction.' })
    if (!chain?.registry) return json(res, 503, { error: 'Recording is not set up on this server.' })
    try { json(res, 200, await chain.submit(xdr)) } catch (e) { console.error('submit failed:', e); json(res, 502, { error: 'Testnet did not accept the record.' }) }
  }

  async function trials(req: IncomingMessage, res: ServerResponse) {
    const ip = gate(req, res, MAX_BODY)
    if (!ip) return
    let q: TrialRequest | null = null
    try { q = parseRequest(JSON.parse(await read(req))) } catch { /* not JSON, or the sender left */ }
    if (!q) return json(res, 400, { error: 'Check the contract, the calls (500 to 5,000) and the seed.' })
    if (!ready) return json(res, 503, { error: 'The trial runner is not built on this server.' })
    if (q.source === 'testnet' && !chain) return json(res, 503, { error: 'Testnet is not set up on this server.' })
    if (res.destroyed) return
    if (running.has(ip)) return json(res, 429, { error: 'Your last trial is still running. Try again in a few seconds.' }, { 'retry-after': '5' })
    // a visitor who leaves or presses Stop ends the process and frees the slot
    const gone = new AbortController(), leave = () => gone.abort()
    running.add(ip); res.on('close', leave)
    try { await answer(res, q, gone.signal) } catch (e) {
      if (!gone.signal.aborted) { console.error('trial failed:', e); const why = died(e as Parameters<typeof died>[0]); json(res, why ? 422 : 500, { error: why ?? 'The trial could not run.' }) }
    } finally { running.delete(ip); res.off('close', leave) }
  }

  async function answer(res: ServerResponse, q: TrialRequest, signal: AbortSignal) {
    let wasm: Buffer = sampleWasm
    if (q.source === 'upload') wasm = Buffer.from(q.wasm!, 'base64')
    else if (q.source === 'testnet') {
      try { wasm = await chain!.fetchWasm(q.contractId!) } catch (e) { console.error('fetch failed:', e); return json(res, 404, { error: 'No code came back for that ID. Built-in asset contracts such as XLM have none, or testnet did not answer.' }) }
    }
    if (wasm.length > MAX_WASM) return json(res, 413, { error: 'The contract file is over 128 KB.' })
    // the sample and strangers' contracts have their own slots, so neither can block the other
    const own = q.source === 'written' || q.source === 'mended', slot = own ? 'sample' : 'stranger'
    if (used[slot] >= atOnce) return json(res, 503, { error: 'The server is busy. Try again in a few seconds.' }, { 'retry-after': '5' })
    used[slot]++
    let line: string
    try { line = await runner({ rule: q.rule, calls: q.calls, seed: q.seed, flag: q.source === 'mended', wasm, limit: own ? SAMPLE_TIMEOUT : STRANGER_TIMEOUT }, signal) } finally { used[slot]-- }
    const out = JSON.parse(line)
    if (out.error) return json(res, 422, { error: out.error })
    const hash = createHash('sha256').update(wasm).digest()
    const reply: Record<string, unknown> = { ...out, wasmHash: hash.toString('hex') }
    if (q.wallet && q.source === 'mended') reply.recordError = 'The mended sample is not recorded: it has the same code hash as the sample as written, so the two records would contradict each other.'
    else if (q.wallet && chain?.registry && !signal.aborted) {
      try { reply.sign = await chain.prepare(q.wallet, hash, q.rule === 'token' ? 0 : 1, q.seed, q.calls, out.broke?.at ?? 0) } catch (e) { console.error('prepare failed:', e); reply.recordError = 'Could not prepare the record. Is your wallet account funded on testnet?' }
    }
    json(res, 200, reply)
  }

  const server = createServer((req, res) => {
    res.setHeader('content-security-policy', csp); res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'strict-origin-when-cross-origin'); res.setHeader('x-frame-options', 'DENY')
    res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()'); res.setHeader('strict-transport-security', 'max-age=31536000')
    const url = (req.url ?? '/').split('?')[0]
    if (url === '/api/config') return json(res, 200, { testnet: !!chain, registry: chain?.registry ?? null })
    if (url === '/api/health') return json(res, ready ? 200 : 503, { ok: ready })
    if (url === '/api/submit') return void submit(req, res).catch((e) => { console.error(e); if (!res.headersSent) json(res, 500, { error: 'Something went wrong.' }) })
    if (url === '/api/trials') return void trials(req, res).catch((e) => { console.error(e); if (!res.headersSent) json(res, 500, { error: 'Something went wrong.' }) })
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed.' }, { allow: 'GET, HEAD' })
    let f = files.get(url.endsWith('/') ? `${url}index.html` : url), status = 200
    if (!f && files.has(`${url}/index.html`)) { res.writeHead(301, { location: `${url}/` }); return res.end() }
    if (!f) { f = files.get('/404.html'); status = 404 }
    if (!f) return json(res, 404, { error: 'Not found.' })
    const zip = f.gz && /\bgzip\b/.test(String(req.headers['accept-encoding']))
    let body = zip ? f.gz! : f.body
    const head: Record<string, string> = { 'content-type': f.type, 'cache-control': status === 200 ? f.cache : 'no-store', ...(f.gz ? { vary: 'accept-encoding' } : {}), ...(zip ? { 'content-encoding': 'gzip' } : {}) }
    // one byte range for sound files: Safari will not play audio without it
    const range = status === 200 && f.type.startsWith('audio/') && String(req.headers.range ?? '').match(/^bytes=(\d+)-(\d*)$/)
    if (range) {
      const from = +range[1], to = Math.min(range[2] ? +range[2] : body.length - 1, body.length - 1)
      if (from > to) { res.writeHead(416, { 'content-range': `bytes */${body.length}` }); return res.end() }
      status = 206; head['content-range'] = `bytes ${from}-${to}/${body.length}`; body = body.subarray(from, to + 1)
    }
    res.writeHead(status, { ...head, 'content-length': String(body.length), ...(f.type.startsWith('audio/') ? { 'accept-ranges': 'bytes' } : {}) })
    res.end(req.method === 'HEAD' ? undefined : body)
  })
  server.requestTimeout = 15_000; server.headersTimeout = 10_000
  server.on('close', () => clearInterval(sweep))
  return server
}
