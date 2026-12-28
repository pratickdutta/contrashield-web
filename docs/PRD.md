# Product requirements

**Product:** ContraShield tests the rules a Soroban (Stellar) smart contract must never break.
**Problem:** unit tests check the cases their author thought of. A bug such as "paying yourself creates tokens" passes them all.
**Users:** Soroban developers learning invariant testing; visitors judging the idea.

**Features (this release)**
1. Story site explaining the idea (3D scroll story, armour page, notes).
2. Trials: run 500 to 5,000 seeded random calls against a built-in token contract, as written or mended; see the first break and a cut-down call list, with no unneeded call, that reproduces it.

**Also:** upload a compiled token `.wasm` or name a testnet contract ID; optionally record a result on testnet with your own Freighter wallet.

**Out of scope:** contracts that are not tokens, custom rules, accounts, payments, mainnet, any claim that a contract is secure.

**Acceptance:** same seed gives same result; both flawed rules break and both mended rules hold; limits enforced by the server; usable at 320px; works as readable text without WebGL.
