# Security and access

- **Accounts, database:** none. Every visitor has the same rights.
- **Untrusted code does run:** uploaded and testnet `.wasm` runs in a child process inside the Soroban host. On Linux it is capped at 200 MB (`prlimit`), runs at low priority with an empty environment, and is killed after 45 s (15 s for uploaded and testnet contracts). It shares the server's user account.
- **Limits:** JSON only; Content-Length required; body 180 KB (contract 128 KB); 20 requests a minute per visitor (IPv6 by /64); one trial at a time; 500 to 5,000 calls; a trial stops when the visitor leaves; same-origin POST only.
- **Behind Railway:** set `TRUST_PROXY=1` and `CLIENT_IP_HEADER=x-real-ip`, then check that two networks get separate limits.
- **Signing:** `STELLAR_SECRET` is a testnet-only key, set in the host's environment, never in a file. It co-signs only the exact `record` call the server built. The visitor signs and pays.
- **If the signing key leaks:** the registry's admin calls `set_attester(new)`, then set the new `STELLAR_SECRET`. The admin key is a wallet that is never on the server.
- **Records:** mean "this code gave this result in this trial". The mended sample is not recorded. The obvious signs of a test are removed (testnet network ID, seed-based ledger and time), but a contract can still detect it.
- **Headers:** CSP (inline script by hash), nosniff, frame deny, referrer and permissions policy, HSTS; `no-store` on API and errors.
- **Personal data:** IP address in memory for about a minute; a connected wallet's public address is sent with a trial and becomes public if the visitor signs a record. No cookies or analytics.
- **Contracts:** the sample token has deliberate flaws and must not hold value. The registry is testnet only.
- **Open dependency advisories (OSV):** `crypto-bigint` 0.5.5 (timing), `curve25519-dalek` 4.1.4 (AVX-512 build only), `chrono` and `paste` (unmaintained). The runner is given no keys, but runs as the same user as the server, so a sandbox escape could read the server's testnet key. Separate the user before any real use. `npm audit`: 0.
- **Not done:** no independent security audit.
