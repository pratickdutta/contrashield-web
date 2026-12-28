import { existsSync } from 'node:fs'
import path from 'node:path'
import { app } from './app.ts'
import { testnet } from './chain.ts'

const root = path.join(import.meta.dirname, '..'), port = Number(process.env.PORT) || 8787
const bin = process.env.TRIAL_BIN ?? path.join(root, 'contracts/target/harness', process.platform === 'win32' ? 'trial.exe' : 'trial')
const sample = process.env.SAMPLE_WASM ?? path.join(root, 'contracts/target/wasm32v1-none/release/trial_token.wasm')
for (const f of [bin, sample]) if (!existsSync(f)) console.warn(`Missing: ${f}. Run: npm run wasm && npm run contracts`)
const chain = testnet(process.env.STELLAR_SECRET, process.env.REGISTRY_ID)
if (!chain.registry) console.warn('STELLAR_SECRET and REGISTRY_ID are not both set: results are not recorded on testnet.')
// a public host sets PORT and needs every interface; on a developer's machine stay on localhost
app({ dist: path.join(root, 'dist'), bin, sample, chain, trustProxy: process.env.TRUST_PROXY === '1', ipHeader: process.env.CLIENT_IP_HEADER?.toLowerCase() }).listen(port, process.env.HOST ?? '127.0.0.1', () => console.log(`ContraShield on http://localhost:${port}`))
