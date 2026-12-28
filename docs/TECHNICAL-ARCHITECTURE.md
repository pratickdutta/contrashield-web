# Technical architecture

Browser -> Node 24 server (`server/`) -> trial runner (`contracts/harness`, native Rust) -> the contract's `.wasm` inside the Soroban host.

- **Frontend:** TypeScript, React 19, Three.js, Lenis, Base UI, Freighter API, Vite.
- **Backend:** `node:http`; `@stellar/stellar-sdk` for testnet (`server/chain.ts`). Serves `dist/` from memory.
- **API:** `GET /api/health`, `GET /api/config`, `POST /api/trials` `{rule, source: written|mended|upload|testnet, calls: 500..5000, seed, wasm?, contractId?, wallet?}`, `POST /api/submit` `{xdr}`.
- **Contracts** (`soroban-sdk` 30): `token` (sample with two flaws), `registry` (testnet record of results, needs the server's and the visitor's signature).
- **Testnet:** registry `CC4XEZUHFWMHPTIWPJFMKGC5MN4JCS4GMXN5FWQAXKAOGLGPOQFX4H6C`; sample as written `CDL2FMAZY3CBAOIRPRHWAQOHXWKTIN5Z3BAFA7WVX622AYJLSKTHCZLD`.
- **Data:** no database; rate-limit counters in memory.
- **Run:** `npm install`, `npm run wasm`, `npm run contracts`, `npm run build`, `npm start`. Env: `PORT`, `HOST`, `STELLAR_SECRET`, `REGISTRY_ID`, `TRUST_PROXY`, `CLIENT_IP_HEADER`.
- **Hosting:** Railway builds the `Dockerfile` (`railway.json`), one instance. CI: GitHub Actions (`.github/workflows/ci.yml`).
