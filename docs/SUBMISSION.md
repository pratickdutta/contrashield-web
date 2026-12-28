# ContraShield: written submission

## In one line
Seeded random testing that breaks a Soroban token contract's rules and hands you the shortest proof.

**Live:** https://contrashield.up.railway.app  
**Code:** https://github.com/pratickdutta/contrashield-web

## Problem
Unit tests check the cases their author thought of. A token can pass every one of them and still create money when an account pays itself, or let a spender use the same allowance twice. On a ledger, that code holds real value and is hard to take back.

## Solution
ContraShield deploys the compiled contract into the Soroban host and sends it thousands of random calls. It keeps its own books and checks one rule after every call:

- **Supply:** all balances add up to everything that was minted.
- **Allowance:** nobody spends more than was approved in total.

A failing run is cut down until every remaining call is needed. The same seed gives the same result, so a developer can replay it.

## What works today
- Trials on the bundled sample, an uploaded `.wasm` or a testnet contract ID.
- The sample's two flaws are found; the mended version holds.
- Results can be recorded on Stellar testnet with the visitor's Freighter wallet, co-signed by the server, in the `TrialRegistry` contract (`CC4XEZUHFWMHPTIWPJFMKGC5MN4JCS4GMXN5FWQAXKAOGLGPOQFX4H6C`).

## Use of Stellar
The contract under test runs in the real Soroban host, not a model of it. Its interface is read from the contract spec. Testnet is used to fetch contract code by ID and to store results that need two signatures.

## Built with
Rust and soroban-sdk 30, Node 24, stellar-sdk, TypeScript, React 19, Three.js, Docker, GitHub Actions.

## Honest limits
Random testing can miss bugs. Authorisation is mocked, so missing-authorisation bugs are out of scope. Only token-style contracts and these two rules. No independent audit. Testnet only.

## Next
These are plans, not features: custom rules written by the developer, authorisation testing, and a command-line version for CI.
