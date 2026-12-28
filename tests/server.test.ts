import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { app, died, visitor, type Options } from '../server/app.ts'
import { parseRequest, parseSeed, say, type TrialReply } from '../src/trial/shared.ts'

const dist = mkdtempSync(path.join(tmpdir(), 'cs-')); mkdirSync(path.join(dist, 'trials'))
writeFileSync(path.join(dist, 'index.html'), '<script>x()</script>home'); writeFileSync(path.join(dist, '404.html'), 'lost'); writeFileSync(path.join(dist, 'trials/index.html'), 'trials'); writeFileSync(path.join(dist, 'a.wav'), '0123456789')
const open: { close(): void }[] = []
after(() => { for (const s of open) s.close(); rmSync(dist, { recursive: true, force: true }) })
async function start(o: Partial<Options> = {}) {
  const s = app({ dist, run: async () => '{"broke":null,"held":500}', ...o }); open.push(s)
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r)); return `http://127.0.0.1:${(s.address() as AddressInfo).port}`
}
const good = { rule: 'token', source: 'mended', calls: 500, seed: 1 }
const post = (base: string, body: unknown, headers: Record<string, string> = {}) => fetch(`${base}/api/trials`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })

test('request checks', () => {
  assert.deepEqual(parseRequest({ ...good, extra: 1 }), good)
  for (const bad of [null, [], 'x', { ...good, rule: '../x' }, { ...good, source: 'v' }, { ...good, calls: 499 }, { ...good, calls: 5001 }, { ...good, calls: '500' }, { ...good, seed: -1 }, { ...good, seed: 1.5 }, { ...good, wallet: 'nope' },
    { ...good, source: 'upload' }, { ...good, source: 'upload', wasm: 'aGVsbG8=' }, { ...good, source: 'upload', wasm: 'AGFzbQ' + 'A'.repeat(200_000) }, { ...good, source: 'testnet', contractId: 'http://evil' }]) assert.equal(parseRequest(bad), null)
  assert.ok(parseRequest({ ...good, source: 'upload', wasm: 'AGFzbQEAAAA=' })); assert.ok(parseRequest({ ...good, source: 'testnet', contractId: 'C' + 'A'.repeat(55) }))
  assert.equal(parseSeed(' 12 '), 12); assert.equal(parseSeed('1000000'), null)
  assert.equal(say({ fn: 'transfer', a: 0, b: 0, amt: 40 }), 'transfer(A, A, 40)')
})
test('a good request runs and is not cached', async () => {
  const r = await post(await start(), good); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store'); const body = await r.json() as TrialReply; assert.equal(body.broke, null); assert.match(body.wasmHash, /^[0-9a-f]{64}$/)
})
test('bad requests are refused', async () => {
  const base = await start()
  assert.equal((await post(base, '{nope')).status, 400)
  assert.equal((await post(base, { ...good, calls: 9e9 })).status, 400)
  assert.equal((await post(base, 'x'.repeat(200_000))).status, 413)
  assert.equal((await post(base, good, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await post(base, good, { origin: 'https://elsewhere.example' })).status, 403)
  assert.equal((await fetch(`${base}/api/trials`)).status, 405)
  const chunked = await new Promise<number>((done) => { const q = request(`${base}/api/trials`, { method: 'POST', headers: { 'content-type': 'application/json', 'transfer-encoding': 'chunked' } }, (r) => done(r.statusCode!)); q.end('{}') })
  assert.equal(chunked, 411)
})
test('a slow stranger contract does not block the sample, and gets less time', async () => {
  const limits: number[] = []; let release = () => {}
  const base = await start({ run: (job) => { limits.push(job.limit); return job.limit < 45_000 ? new Promise((done) => { release = () => done('{"broke":null,"held":500}') }) : Promise.resolve('{"broke":null,"held":500}') }, trustProxy: true })
  const from = (ip: string, body: unknown) => post(base, body, { 'x-forwarded-for': ip })
  const slow = from('1.1.1.1', { ...good, source: 'upload', wasm: Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]).toString('base64') })
  for (let i = 0; i < 400 && !limits.length; i++) await new Promise((r) => setTimeout(r, 5))
  assert.equal(limits.length, 1, 'the uploaded contract reached the runner')
  assert.equal((await from('2.2.2.2', good)).status, 200)
  release(); assert.equal((await slow).status, 200); assert.deepEqual(limits, [15_000, 45_000])
})

test('rate limit, busy limit and hidden errors', async () => {
  const slow = await start({ perMinute: 2 }); await post(slow, good); await post(slow, good); const r = await post(slow, good); assert.equal(r.status, 429); assert.ok(r.headers.get('retry-after'))
  assert.equal((await post(await start({ atOnce: 0 }), good)).status, 503)
  const broken = await post(await start({ run: async () => { throw new Error('secret path') } }), good); assert.equal(broken.status, 500); assert.doesNotMatch(await broken.text(), /secret/)
})
test('a spoofed forwarded address does not dodge the limit', async () => {
  const base = await start({ perMinute: 1 }); await post(base, good, { 'x-forwarded-for': '1.1.1.1' }); assert.equal((await post(base, good, { 'x-forwarded-for': '2.2.2.2' })).status, 429)
})
test('files, headers, 404 and no way out of the folder', async () => {
  const base = await start(), home = await fetch(base)
  assert.match(await home.text(), /home/); assert.match(home.headers.get('content-security-policy')!, /'sha256-/); assert.equal(home.headers.get('x-content-type-options'), 'nosniff')
  assert.match(await (await fetch(`${base}/trials`)).text(), /trials/)
  for (const u of ['/nothing', '/..%2f..%2fpackage.json', '/%2e%2e/package.json']) { const r = await fetch(base + u); assert.equal(r.status, 404); assert.equal(await r.text(), 'lost') }
})
test('one trial per visitor, and leaving stops it', async () => {
  let started = 0, stopped = 0
  const base = await start({ run: (_job, signal) => new Promise((done, fail) => { started++; if (started > 1) return done('{"broke":null,"held":500}'); signal.addEventListener('abort', () => { stopped++; fail(new Error('aborted')) }) }) })
  const leave = new AbortController(), first = fetch(`${base}/api/trials`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(good), signal: leave.signal }).catch(() => null)
  while (!started) await new Promise((r) => setTimeout(r, 10))
  assert.equal((await post(base, good)).status, 429)
  leave.abort(); await first
  while (!stopped) await new Promise((r) => setTimeout(r, 10))
  assert.equal((await post(base, good)).status, 200)
})
test('visitor keys and audio ranges', async () => {
  assert.equal(visitor('::ffff:10.0.0.1'), '10.0.0.1'); assert.equal(visitor('2001:db8:1:2:aaaa::1'), visitor('2001:0db8:1:2::ffff')); assert.notEqual(visitor('2001:db8:1:2::1'), visitor('2001:db8:1:3::1'))
  const base = await start(), r = await fetch(`${base}/a.wav`, { headers: { range: 'bytes=2-4' } })
  assert.equal(r.status, 206); assert.equal(await r.text(), '234'); assert.equal(r.headers.get('content-range'), 'bytes 2-4/10')
  assert.equal((await fetch(`${base}/a.wav`, { headers: { range: 'bytes=20-' } })).status, 416)
})
test('testnet source and wallet recording use the chain, and failures stay private', async () => {
  const seen: number[][] = []
  const chain = { registry: 'C1', fetchWasm: async (id: string) => { if (id.endsWith('B')) throw new Error('secret rpc detail'); return Buffer.from('\0asm') }, prepare: async (_w: string, _h: Buffer, ...n: number[]) => { seen.push(n); return 'AAAA' }, submit: async (x: string) => { if (x !== 'AAAA') throw new Error('secret reason'); return { tx: 'abc' } } }
  const base = await start({ chain, run: async () => '{"broke":{"at":9,"left":"1","right":"2","calls":[]}}' })
  const on = { ...good, source: 'testnet', wallet: 'G' + 'A'.repeat(55), contractId: 'C' + 'A'.repeat(55) }
  assert.equal((await (await post(base, on)).json() as TrialReply).sign, 'AAAA'); assert.deepEqual(seen, [[0, 1, 500, 9]])
  const send = (xdr: unknown) => fetch(`${base}/api/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ xdr }) })
  assert.deepEqual(await (await send('AAAA')).json(), { tx: 'abc' })
  assert.equal((await send(5)).status, 400); const bad = await send('BBBB'); assert.equal(bad.status, 502); assert.doesNotMatch(await bad.text(), /secret/)
  const missing = await post(base, { ...on, contractId: 'C' + 'A'.repeat(54) + 'B' }); assert.equal(missing.status, 404); assert.doesNotMatch(await missing.text(), /secret/)
  const refused = await post(await start({ run: async () => '{"error":"No mint."}' }), good); assert.equal(refused.status, 422); assert.deepEqual(await refused.json(), { error: 'No mint.' })
})
const root = path.join(import.meta.dirname, '../contracts/target')
const bin = path.join(root, 'harness', process.platform === 'win32' ? 'trial.exe' : 'trial'), sample = path.join(root, 'wasm32v1-none/release/trial_token.wasm')
test('end to end: the compiled contract breaks as written and holds when mended, also when uploaded', { skip: !(existsSync(bin) && existsSync(sample)) && 'run npm run wasm and npm run contracts first' }, async () => {
  const base = await start({ run: undefined, bin, sample }), file = readFileSync(sample).toString('base64')
  for (const rule of ['token', 'allowance']) {
    const broke = (await (await post(base, { ...good, rule, source: 'written', calls: 2000, seed: 1467 })).json()) as TrialReply; assert.ok(broke.broke && BigInt(broke.broke.right) > BigInt(broke.broke.left))
    assert.equal(((await (await post(base, { ...good, rule })).json()) as TrialReply).broke, null)
    // an uploaded copy gets false for its boolean setup value, so the sample comes up with its flaws
    assert.ok(((await (await post(base, { ...good, rule, calls: 2000, source: 'upload', wasm: file })).json()) as TrialReply).broke)
  }
  assert.equal((await post(base, { ...good, source: 'upload', wasm: 'AGFzbQEAAAA=' })).status, 422)
})
test('a runner that dies is explained, and the mended sample is never offered for recording', async () => {
  assert.match(died({ killed: true })!, /too long/); assert.match(died({ signal: 'SIGKILL' })!, /memory/); assert.match(died({ code: 134 })!, /memory/); assert.equal(died({ code: 2 }), null)
  const hog = await post(await start({ run: async () => { throw Object.assign(new Error('x'), { signal: 'SIGABRT' }) } }), good); assert.equal(hog.status, 422)
  let asked = 0
  const chain = { registry: 'C1', fetchWasm: async () => Buffer.alloc(0), prepare: async () => { asked++; return 'AAAA' }, submit: async () => ({ tx: 'abc' }) }
  const body = await (await post(await start({ chain }), { ...good, wallet: 'G' + 'A'.repeat(55) })).json() as TrialReply
  assert.equal(asked, 0); assert.match(body.recordError!, /not recorded/)
})
