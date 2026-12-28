<div align="center">

<img src="public/mark.svg" width="96" alt="ContraShield mark">

# ContraShield

**Challenge every contract. Protect every state.**

Seeded, reproducible invariant testing for Soroban token contracts on Stellar.

### [Live: contrashield.up.railway.app](https://contrashield.up.railway.app)

[![CI](https://github.com/pratickdutta/contrashield-web/actions/workflows/ci.yml/badge.svg)](https://github.com/pratickdutta/contrashield-web/actions/workflows/ci.yml)

![Stellar](https://img.shields.io/badge/Stellar-testnet-000000?logo=stellar)
![Soroban SDK](https://img.shields.io/badge/soroban--sdk-30-c4120a)
![Node](https://img.shields.io/badge/Node-24-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-0.188-000000?logo=threedotjs)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![ContraShield home page](docs/images/home.jpg)

</div>

> Test results are evidence, not proof.

## Contents

[Description](#description) · [The idea](#the-idea) · [What it does](#what-it-does) · [Architecture](#architecture) · [How a trial works](#how-a-trial-works) · [Contracts](#smart-contracts) · [Example records](#example-records) · [API](#api) · [Run it](#run-it) · [Deploy](#deploy) · [Security](#security) · [Limits](#limits) · [Layout](#project-layout)

## Description

ContraShield is a web tool that tries to break a Soroban token contract before someone else does. You give it a compiled contract (the bundled sample, your own `.wasm`, or a testnet contract ID) and pick a rule that must never be false. The server deploys the contract into the Soroban host, sends it thousands of seeded random calls and checks the rule after each one. When the rule breaks, you get a minimal list of calls that reproduces it: every one left is needed. You can then record the result on Stellar testnet with your own wallet, co-signed by the server.

It is for Soroban developers who have unit tests and want to know what those tests did not think of.

[Pitch deck](docs/pitch-deck.pdf) · [Written submission](docs/SUBMISSION.md)

## The idea

矛盾 (*mujun*, "contradiction") joins the characters for spear and shield: a spear that pierces anything, and a shield that nothing pierces. Both claims cannot be true.

A token contract makes the same kind of claim: *"my balances always add up to my supply."* Unit tests check the cases the author thought of. ContraShield throws thousands of random calls at the compiled contract, checks the rule after every one, and when it breaks, hands you a list of calls that breaks it with nothing to spare.

The bundled sample token passes the obvious tests and still has two flaws:

```text
mint(G, 100)
transfer(G, B, 72)
transfer(B, B, 45)      <- paying yourself creates tokens: supply 100, balances 145
```

## What it does

| | |
|---|---|
| **Test your token** | The bundled sample, your own `.wasm` upload (128 KB max), or a testnet contract ID |
| **Two rules** | **Supply:** balances add up to everything minted. **Allowance:** nobody spends more than was approved in total |
| **Reproducible** | Same contract, rule, seed and call count give the same result |
| **Minimal proof** | A failing run is shrunk until every remaining call is needed |
| **On-chain record** | Connect [Freighter](https://www.freighter.app/) and record the result on testnet, co-signed by the server |
| **No accounts, no database** | Nothing to sign up for |

![A broken rule with the calls that are needed to break it](docs/images/trials.jpg)

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["React 19 pages<br/>Three.js scenes, Lenis"]
    W["Freighter wallet"]
  end
  subgraph Server["Node 24 server (node:http)"]
    S["Static site + API<br/>limits, CSP, rate limit"]
    R["Trial runner<br/>native Rust child process"]
    H["Soroban host<br/>runs the untrusted wasm"]
    C["chain.ts<br/>stellar-sdk"]
  end
  subgraph Testnet["Stellar testnet"]
    RPC["Soroban RPC"]
    REG["TrialRegistry contract"]
    T["Your contract"]
  end
  UI -- "POST /api/trials" --> S
  S -- "wasm on stdin" --> R --> H
  R -- "one line of JSON" --> S
  S --> C --> RPC
  RPC -- "fetch code by ID" --> T
  RPC -- "record()" --> REG
  UI <-- "sign transaction" --> W
  UI -- "POST /api/submit" --> S
```

| Layer | Built with |
|---|---|
| Frontend | TypeScript, React 19, Three.js, Lenis, Base UI, Phosphor Icons, Freighter API, Vite 8, prerendered pages |
| Backend | Node 24 `node:http`, `@stellar/stellar-sdk` |
| Runner and contracts | Rust, `soroban-sdk` 30, `soroban-spec`, Stellar CLI |
| Hosting | Docker on Railway (one instance) |
| CI/CD | GitHub Actions; Railway deploys `main` |

## How a trial works

1. The server takes the `.wasm` (sample, upload, or fetched from testnet) and passes it to the runner on standard input. It is never written to disk.
2. The runner reads the contract's own spec to find `mint`, `balance`, `transfer`, `approve`, `transfer_from`, and fills any constructor or `initialize` arguments.
3. It deploys into a fresh in-memory ledger and sends seeded random calls between 8 accounts, starting a new ledger every 32 calls.
4. It keeps its own books (what was minted, approved, spent) and checks the rule after every call. It does not trust the contract's answers about these.
5. On a break it removes calls one at a time while the rule still breaks, then replays the result to confirm it.
6. If the contract refuses every call of one kind, nothing can be concluded: the page shows why, not "passed".

### Recording a result on testnet

```mermaid
sequenceDiagram
  participant V as Visitor
  participant S as Server
  participant R as Soroban RPC
  participant G as TrialRegistry
  V->>S: run a trial, with wallet address
  S->>S: trial finishes
  S->>R: simulate record(...)
  S->>S: sign only the exact record() call it built
  S-->>V: transaction to sign
  V->>V: sign in Freighter
  V->>S: signed transaction
  S->>R: submit (record() on this registry only)
  R->>G: needs the attester and the reporter
  S-->>V: transaction hash
```

## Smart contracts

| Contract | Purpose | Testnet |
|---|---|---|
| [`registry`](contracts/registry/src/lib.rs) | Public record of results. `record()` needs both the server's and the visitor's signature. A separate admin key can replace the server's key | [`CCUARFHK...FA4TBH`](https://stellar.expert/explorer/testnet/contract/CCUARFHKNBCD4HOTKQK6QFSIQVK4SMREVEUWIUAEE5Y4QTXNAQFA4TBH) |
| [`token`](contracts/token/src/lib.rs) | Sample with two deliberate flaws, both off when `mended = true`. **Must not hold value** | [`CDL2FMAZ...KTHCZLD`](https://stellar.expert/explorer/testnet/contract/CDL2FMAZY3CBAOIRPRHWAQOHXWKTIN5Z3BAFA7WVX622AYJLSKTHCZLD) |

The [trial runner](contracts/harness/src/lib.rs) in `contracts/harness` is not a contract: it is the native Rust program the server uses to run trials, and it is never deployed.

To test your own contract it needs `mint(to, amount: i128)` and `balance(id)`, plus `transfer` (supply rule) or `approve` and `transfer_from` (allowance rule).

## Example records

Eleven records **made by the project author during testing**: ten by script from one test account ([`GCGX4SCV...`](https://stellar.expert/explorer/testnet/account/GCGX4SCV5M6D2VBQ2MDQJ6SVLNQL2C2N3EGSMNODAEIIYBVHCIND7PUP)), and one signed by hand with Freighter. They are examples, not user activity. Each tested the sample contract as written. They are stored in the [first registry](https://stellar.expert/explorer/testnet/contract/CC4XEZUHFWMHPTIWPJFMKGC5MN4JCS4GMXN5FWQAXKAOGLGPOQFX4H6C), which was replaced so that the server's key can be changed.

| # | Rule | Calls | Seed | Broke at call | Transaction |
|---|---|---|---|---|---|
| 1 | Supply | 2,000 | 1467 | 243 | [`986a30939c`](https://stellar.expert/explorer/testnet/tx/986a30939c6f6cd6da8dabc33f674b1e4cfabcdab6ff1e5473868131642cd0f3) |
| 2 | Allowance | 2,000 | 1467 | 1,046 | [`440bc85b5e`](https://stellar.expert/explorer/testnet/tx/440bc85b5ef79cb7dbecee51a08e5925dff8220a9bc978148be8fd219daa9bfc) |
| 3 | Supply | 1,000 | 7 | 55 | [`56ab8e5d30`](https://stellar.expert/explorer/testnet/tx/56ab8e5d30a3197528a906a2676730311060cf14b1f9a58227abe9da18831d2c) |
| 4 | Allowance | 1,000 | 7 | 94 | [`075f50b93c`](https://stellar.expert/explorer/testnet/tx/075f50b93c010b50a51ead72b0816d4cda2f3ff4429b872dd5ade21b7d26444a) |
| 5 | Supply | 5,000 | 42 | 49 | [`2cb92ba3b8`](https://stellar.expert/explorer/testnet/tx/2cb92ba3b87ea2d7aa3c61195ee210d6778e54eb3ae838cf74489212043a766d) |
| 6 | Allowance | 5,000 | 42 | 153 | [`9c69704ad1`](https://stellar.expert/explorer/testnet/tx/9c69704ad13855bd1483dea8c00dfb93f4191de87d9da3ad619cfff94a37ff9a) |
| 7 | Supply | 500 | 2026 | 11 | [`6951fc7761`](https://stellar.expert/explorer/testnet/tx/6951fc7761816edf037ba19731752e86abe9d7aff365496a92a4d2d8201cdc11) |
| 8 | Allowance | 3,000 | 99 | 88 | [`e844658e8a`](https://stellar.expert/explorer/testnet/tx/e844658e8aa5b5e89cd61e53502b16f3c917796dfdc15b81371c71606d8a6087) |
| 9 | Supply | 3,000 | 123456 | 17 | [`bed9dc3abe`](https://stellar.expert/explorer/testnet/tx/bed9dc3abe81de091dfc9fc6c7bae4015531bb611db206e9f6146cce2f555e33) |
| 10 | Allowance | 2,000 | 999999 | 1,584 | [`66817f92b3`](https://stellar.expert/explorer/testnet/tx/66817f92b393109c9622efc76bb2825b244ebd42ab87d0db10be16240ac46c6b) |
| 11 (Freighter) | Supply | 2,000 | 1467 | 243 | [`f26de32d9e`](https://stellar.expert/explorer/testnet/tx/f26de32d9ed45d63ddac75940a48b54ecd607b84ccc6c44ecd47ba41bc6525a7) |

**Record your own:** connect Freighter (set to Testnet) on the [Trials page](https://contrashield.up.railway.app/trials/) **before** starting, run a trial, then click **Sign and record on testnet** within 3 minutes.

## API

| Route | Does |
|---|---|
| `GET /api/health` | `{ok}`; 503 if the runner is not built |
| `GET /api/config` | Whether testnet is available, and the registry address |
| `POST /api/trials` | `{rule, source, calls, seed, wasm?, contractId?, wallet?}`; `rule`: `token` or `allowance`; `source`: `written`, `mended`, `upload`, `testnet`; `calls`: 500 to 5,000; `seed`: 0 to 999999 |
| `POST /api/submit` | `{xdr}`: submits a signed `record()` transaction |

## Run it

Needs Node 24+, Rust with the `wasm32v1-none` target, and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli).

```sh
rustup target add wasm32v1-none
npm install
npm run wasm        # sample contract
npm run contracts   # trial runner
npm run build
npm start           # http://localhost:8787
```

For live reload, keep `npm start` running and start `npm run dev` beside it.

```sh
npm test                 # site and server tests
npm run test:contracts   # Rust tests (after npm run wasm)
```

On Windows without the MSVC build tools, set `RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-gnu`.

### Environment

Set these in your shell or your host's settings. All are optional locally.

| Variable | Use |
|---|---|
| `PORT`, `HOST` | Listen address (default `127.0.0.1:8787`) |
| `STELLAR_SECRET` | **Testnet only** key that co-signs records. Never commit it |
| `REGISTRY_ID` | Registry contract address |
| `TRUST_PROXY`, `CLIENT_IP_HEADER` | Behind a reverse proxy, for per-visitor rate limits |
| `TRIAL_BIN`, `SAMPLE_WASM` | Override the built file paths |

## Deploy

The [`Dockerfile`](Dockerfile) builds the contract, the runner and the site. On [Railway](https://railway.com/): deploy from this GitHub repo, then set these variables:

```text
PORT=8080
REGISTRY_ID=CCUARFHKNBCD4HOTKQK6QFSIQVK4SMREVEUWIUAEE5Y4QTXNAQFA4TBH
TRUST_PROXY=1
CLIENT_IP_HEADER=x-real-ip
STELLAR_SECRET=<testnet secret, set only in Railway>
```

Generate a domain for port `8080`, and turn on **Wait for CI** in the service settings so a failing commit is not deployed. The registry accepts only this project's attester key, so a fork must deploy its own and change `REGISTRY_ID`.

## Security

- Uploaded and testnet contracts are untrusted. They run inside the Soroban host, in a child process with an empty environment, a timeout (45 s for the sample, 15 s for other contracts) and, on Linux, a 200 MB memory cap.
- JSON only, capped bodies, same-origin POST, 20 requests a minute per visitor, one trial at a time.
- The server never fetches a URL a visitor chose, and never submits anything except `record()` on its own registry.
- CSP, HSTS, nosniff, frame deny. No cookies, no analytics.

Details and open items: [docs/SECURITY-AND-ACCESS.md](docs/SECURITY-AND-ACCESS.md). This project has not had an independent audit.

## Limits

- Random testing can miss a bug. "Held" means held for these calls with this seed.
- Every signature is accepted during a trial, so **missing-authorisation bugs are out of scope**.
- Token-style contracts and the two rules above only.
- The trial uses testnet's network ID and a seed-based ledger and time, but a determined contract can still detect a test (signatures are mocked) and behave differently.
- The supply rule does not call `transfer_from`. Random amounts are 1 to 120.
- Records are testnet only, and the registry keeps each entry live for about 30 days.

## Project layout

```text
contracts/   token (sample), registry, harness (trial runner)
server/      HTTP server, limits, testnet calls
src/         pages, components, Three.js world, shared request checks
tests/       server and rig tests
docs/        PRD, architecture, security, frontend spec, tickets, pitch deck
scripts/     code-built models, textures and fonts
```

More: [Pitch deck](docs/pitch-deck.pdf) · [Submission](docs/SUBMISSION.md) · [Logo](docs/logo/) · [Architecture](docs/TECHNICAL-ARCHITECTURE.md) · [Credits](CREDITS.md)

![The armour page: each part stands for one question about a rule](docs/images/armour.jpg)

## Licence

Code and original artwork: [MIT](LICENSE). Fonts, textures and libraries from others keep their own licences, listed in [CREDITS.md](CREDITS.md).
