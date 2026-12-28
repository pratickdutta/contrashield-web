//! Seeded random trials against any compiled token contract, run inside the Soroban host.
//! The contract is untrusted: it only ever runs in the host's sandbox, and the caller
//! also bounds the whole process in time.
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger as _},
    xdr::{ScSpecEntry, ScSpecTypeDef},
    Address, Env, IntoVal, String as SString, Symbol, TryFromVal, Val, Vec as SVec,
};
use std::collections::BTreeMap;

/// sha256 of "Test SDF Network ; September 2015".
const TESTNET: [u8; 32] = [
    0xce, 0xe0, 0x30, 0x2d, 0x59, 0x84, 0x4d, 0x32, 0xbd, 0xca, 0x91, 0x5c, 0x82, 0x03, 0xdd, 0x44,
    0xb3, 0x3f, 0xbb, 0x7e, 0xdc, 0x19, 0x05, 0x1e, 0xa3, 0x7a, 0xbe, 0xdf, 0x28, 0xec, 0xd4, 0x72,
];
pub const RUN: u32 = 32;
pub const ACCOUNTS: usize = 8;
pub const MAX_AMT: u32 = 120;
pub const MIN_CALLS: u32 = 500;
pub const MAX_CALLS: u32 = 20_000;
pub const MAX_SEED: u32 = 999_999;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Rule { Token, Allowance }

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Fn { Mint, Transfer, Approve, TransferFrom }

impl Fn {
    pub fn name(self) -> &'static str {
        match self { Fn::Mint => "mint", Fn::Transfer => "transfer", Fn::Approve => "approve", Fn::TransferFrom => "transfer_from" }
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Call { pub f: Fn, pub a: usize, pub b: usize, pub amt: u32 }

#[derive(Debug, PartialEq)]
pub struct Broke { pub at: u32, pub left: i128, pub right: i128, pub calls: Vec<Call> }

/// mulberry32: the same seed always gives the same calls.
pub struct Rng(pub u32);
impl Rng {
    pub fn roll(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let s = self.0;
        let mut t = (s ^ (s >> 15)).wrapping_mul(1 | s);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        (t ^ (t >> 14)) as f64 / 4_294_967_296.0
    }
    fn below(&mut self, k: u32) -> u32 { (self.roll() * k as f64) as u32 }
}

fn random_call(r: &mut Rng, rule: Rule) -> Call {
    let first = r.roll() < if rule == Rule::Token { 0.35 } else { 0.4 };
    let (f, na, nb) = match (rule, first) {
        (Rule::Token, true) => (Fn::Mint, ACCOUNTS, ACCOUNTS),
        (Rule::Token, false) => (Fn::Transfer, ACCOUNTS, ACCOUNTS),
        (Rule::Allowance, true) => (Fn::Approve, 4, 6),
        (Rule::Allowance, false) => (Fn::TransferFrom, 4, 6),
    };
    Call { f, a: r.below(na as u32) as usize, b: r.below(nb as u32) as usize, amt: 1 + r.below(MAX_AMT) }
}

/// What the contract says about itself in its spec.
pub struct Target {
    wasm: Vec<u8>,
    fns: BTreeMap<String, Vec<ScSpecTypeDef>>,
    /// Value given to any boolean setup argument.
    flag: bool,
    /// The trial's seed, which also sets the ledger's clock.
    seed: std::cell::Cell<u32>,
}

pub type Result<T> = std::result::Result<T, &'static str>;

impl Target {
    pub fn new(wasm: Vec<u8>, rule: Rule, flag: bool) -> Result<Self> {
        let spec = soroban_spec::read::from_wasm(&wasm).map_err(|_| "This is not a Soroban contract with a readable spec.")?;
        let mut fns = BTreeMap::new();
        for entry in spec {
            if let ScSpecEntry::FunctionV0(f) = entry {
                let inputs = f.inputs.iter().map(|i| i.type_.clone()).collect();
                fns.insert(f.name.to_utf8_string_lossy(), inputs);
            }
        }
        let t = Target { wasm, fns, flag, seed: Default::default() };
        use ScSpecTypeDef as T;
        let has = |name: &str, want: &[&[T]]| {
            t.fns.get(name).is_some_and(|have| have.len() == want.len() && have.iter().zip(want).all(|(h, w)| w.contains(h)))
        };
        let who: &[T] = &[T::Address, T::MuxedAddress];
        let amt: &[T] = &[T::I128];
        if !has("mint", &[who, amt]) || !has("balance", &[who]) {
            return Err("The contract needs mint(to: Address, amount: i128) and balance(id: Address).");
        }
        match rule {
            Rule::Token if !has("transfer", &[who, who, amt]) => Err("The supply rule needs transfer(from, to, amount: i128)."),
            Rule::Allowance
                if !(has("approve", &[who, who, amt]) || has("approve", &[who, who, amt, &[T::U32]]))
                    || !has("transfer_from", &[who, who, who, amt]) =>
            {
                Err("The allowance rule needs approve(from, spender, amount[, expiry: u32]) and transfer_from(spender, from, to, amount).")
            }
            _ => Ok(t),
        }
    }

    fn setup_args(&self, e: &Env, admin: &Address, inputs: &[ScSpecTypeDef]) -> Result<SVec<Val>> {
        let mut args = SVec::new(e);
        for t in inputs {
            args.push_back(match t {
                ScSpecTypeDef::Address => admin.into_val(e),
                ScSpecTypeDef::Bool => self.flag.into_val(e),
                ScSpecTypeDef::U32 => 7u32.into_val(e),
                ScSpecTypeDef::String => SString::from_str(e, "Trial").into_val(e),
                ScSpecTypeDef::Symbol => Symbol::new(e, "TRIAL").into_val(e),
                _ => return Err("A setup argument has a type the runner cannot fill (allowed: Address, bool, u32, String, Symbol)."),
            });
        }
        Ok(args)
    }
}

/// One fresh ledger with one deployed copy of the contract.
struct World<'a> {
    e: Env,
    id: Address,
    t: &'a Target,
    who: Vec<Address>,
    minted: i128,
    approved: BTreeMap<(usize, usize), i128>,
    spent: BTreeMap<(usize, usize), i128>,
}

impl<'a> World<'a> {
    fn new(t: &'a Target, rule: Rule) -> Result<Self> {
        let e = Env::new_with_config(EnvTestConfig { capture_snapshot_at_drop: false });
        // look like testnet, not like a test: its network id, and a plausible ledger and time that follow the seed.
        // This removes the obvious tells only; a determined contract can still find out.
        let n = t.seed.get();
        e.ledger().set_network_id(TESTNET);
        e.ledger().set_sequence_number(1_500_000 + n % 2_000_000);
        e.ledger().set_timestamp(1_790_000_000 + u64::from(n) * 37);
        // every signature is accepted: missing-authorisation bugs are out of scope
        e.mock_all_auths();
        let who: Vec<Address> = (0..ACCOUNTS).map(|_| Address::generate(&e)).collect();
        let args = match t.fns.get("__constructor") {
            Some(inputs) => t.setup_args(&e, &who[0], inputs)?,
            None => SVec::new(&e),
        };
        let id = e.register(t.wasm.as_slice(), args);
        let mut w = World { e, id, t, who, minted: 0, approved: BTreeMap::new(), spent: BTreeMap::new() };
        if let Some(inputs) = t.fns.get("initialize") {
            let args = t.setup_args(&w.e, &w.who[0], inputs)?;
            if w.invoke("initialize", args).is_none() {
                return Err("initialize() was refused.");
            }
        }
        // tokens created during setup are part of the supply
        if rule == Rule::Token {
            for i in 0..ACCOUNTS {
                let held = w.number("balance", w.vals(&[w.who[i].into_val(&w.e)]))?;
                w.minted = w.minted.saturating_add(held);
            }
            for name in ["total_supply", "supply"] {
                if t.fns.get(name).is_some_and(|i| i.is_empty()) && w.number(name, w.vals(&[]))? != w.minted {
                    return Err("The supply after setup does not match the balances of the test accounts, so the supply rule cannot be checked.");
                }
            }
        }
        // the allowance rule needs owners that hold something to spend
        if rule == Rule::Allowance {
            for i in 0..4 {
                if !w.mint(i, 1_000_000) {
                    return Err("mint() was refused, so there is nothing to spend.");
                }
            }
        }
        Ok(w)
    }

    fn invoke(&self, name: &str, args: SVec<Val>) -> Option<Val> {
        match self.e.try_invoke_contract::<Val, soroban_sdk::Error>(&self.id, &Symbol::new(&self.e, name), args) {
            Ok(Ok(v)) => Some(v),
            _ => None,
        }
    }
    fn vals(&self, items: &[Val]) -> SVec<Val> {
        SVec::from_slice(&self.e, items)
    }
    fn number(&self, name: &str, args: SVec<Val>) -> Result<i128> {
        self.invoke(name, args)
            .and_then(|v| i128::try_from_val(&self.e, &v).ok())
            .ok_or("balance() or the supply function did not return an i128.")
    }
    fn mint(&mut self, to: usize, amt: i128) -> bool {
        let args = self.vals(&[self.who[to].into_val(&self.e), amt.into_val(&self.e)]);
        let ok = self.invoke("mint", args).is_some();
        if ok {
            self.minted += amt;
        }
        ok
    }

    /// Applies one call. Returns whether the contract accepted it, and both sides of the rule when it breaks.
    fn step(&mut self, rule: Rule, c: Call) -> Result<(bool, Option<(i128, i128)>)> {
        let amt = c.amt as i128;
        let (a, b): (Val, Val) = (self.who[c.a].into_val(&self.e), self.who[c.b].into_val(&self.e));
        let n: Val = amt.into_val(&self.e);
        let key = (c.a, c.b);
        let ok = match c.f {
            Fn::Mint => self.mint(c.a, amt),
            Fn::Transfer => self.invoke("transfer", self.vals(&[a, b, n])).is_some(),
            Fn::Approve => {
                let mut args = self.vals(&[a, b, n]);
                if self.t.fns["approve"].len() == 4 {
                    args.push_back((self.e.ledger().sequence() + 1000).into_val(&self.e));
                }
                let ok = self.invoke("approve", args).is_some();
                // an approval replaces what was left; worked out from our own books, never asked of the contract
                if ok {
                    let spent = self.spent.get(&key).copied().unwrap_or(0);
                    self.approved.insert(key, spent + amt);
                }
                ok
            }
            Fn::TransferFrom => {
                let ok = self.invoke("transfer_from", self.vals(&[b, a, b, n])).is_some();
                if ok {
                    *self.spent.entry(key).or_default() += amt;
                }
                ok
            }
        };
        let broken = match rule {
            Rule::Token => {
                let mut sum: i128 = 0;
                for w in &self.who {
                    sum = sum.saturating_add(self.number("balance", self.vals(&[w.into_val(&self.e)]))?);
                }
                // the supply is what was successfully minted; a supply function, when there is one, must agree too
                let mut said = self.minted;
                for name in ["total_supply", "supply"] {
                    if self.t.fns.get(name).is_some_and(|i| i.is_empty()) {
                        said = self.number(name, self.vals(&[]))?;
                    }
                }
                if sum != self.minted { Some((self.minted, sum)) } else if said != sum { Some((said, sum)) } else { None }
            }
            Rule::Allowance => self.spent.iter().find_map(|(k, &v)| {
                let ok = self.approved.get(k).copied().unwrap_or(0);
                (v > ok).then_some((ok, v))
            }),
        };
        Ok((ok, broken))
    }
}

pub fn replay(t: &Target, calls: &[Call], rule: Rule) -> Result<Option<(i128, i128)>> {
    let mut w = World::new(t, rule)?;
    for &c in calls {
        if let (_, Some(x)) = w.step(rule, c)? {
            return Ok(Some(x));
        }
    }
    Ok(None)
}

/// Drops calls one at a time while the rule still breaks, until nothing more can go.
pub fn shrink(t: &Target, mut calls: Vec<Call>, rule: Rule) -> Result<Vec<Call>> {
    let mut again = true;
    while again {
        again = false;
        let mut i = calls.len();
        while i > 0 {
            i -= 1;
            let mut less = calls.clone();
            less.remove(i);
            if replay(t, &less, rule)?.is_some() {
                calls = less;
                again = true;
                i = i.min(calls.len());
            }
        }
    }
    Ok(calls)
}

/// `Ok(None)` means the rule held in every call. An error means nothing can be concluded.
pub fn trial(t: &Target, rule: Rule, total: u32, seed: u32) -> Result<Option<Broke>> {
    t.seed.set(seed);
    let mut r = Rng(seed);
    let mut world = World::new(t, rule)?;
    let mut run = Vec::new();
    // accepted [mint or approve, transfer or transfer_from]
    let mut accepted = [0u32; 2];
    for i in 1..=total {
        if i > 1 && (i - 1) % RUN == 0 {
            world = World::new(t, rule)?;
            run.clear();
        }
        let call = random_call(&mut r, rule);
        run.push(call);
        let (ok, broken) = world.step(rule, call)?;
        if ok {
            accepted[matches!(call.f, Fn::Transfer | Fn::TransferFrom) as usize] += 1;
        }
        if broken.is_some() {
            let calls = shrink(t, run, rule)?;
            let (left, right) = replay(t, &calls, rule)?.ok_or("The break did not repeat, so the contract is not deterministic.")?;
            return Ok(Some(Broke { at: i, left, right, calls }));
        }
    }
    // a contract that refuses everything keeps every rule, which proves nothing
    if accepted.contains(&0) {
        return Err("The contract refused every call of one kind, so nothing can be concluded.");
    }
    Ok(None)
}

#[cfg(test)]
mod test {
    use super::*;

    /// Built by `stellar contract build`; run that before these tests.
    const SAMPLE: &[u8] = include_bytes!("../../target/wasm32v1-none/release/trial_token.wasm");
    fn sample(rule: Rule, mended: bool) -> Target {
        Target::new(SAMPLE.to_vec(), rule, mended).unwrap()
    }

    #[test]
    fn same_seed_same_result() {
        let t = sample(Rule::Token, false);
        assert_eq!(trial(&t, Rule::Token, 1000, 1467), trial(&t, Rule::Token, 1000, 1467));
    }

    #[test]
    fn token_breaks_only_when_an_account_pays_itself() {
        let t = sample(Rule::Token, false);
        for seed in [0, 1, 1467, MAX_SEED] {
            let b = trial(&t, Rule::Token, 2000, seed).unwrap().expect("breaks");
            let last = b.calls.last().unwrap();
            assert_eq!((last.f, last.a), (Fn::Transfer, last.b));
            for i in 0..b.calls.len() {
                let mut less = b.calls.clone();
                less.remove(i);
                assert_eq!(replay(&t, &less, Rule::Token), Ok(None), "call {i} is not needed");
            }
        }
    }

    #[test]
    fn every_allowance_break_is_a_real_overspend() {
        let (bad, good) = (sample(Rule::Allowance, false), sample(Rule::Allowance, true));
        for seed in 0..10 {
            let b = trial(&bad, Rule::Allowance, 1000, seed).unwrap().expect("breaks");
            assert_eq!(b.calls.last().unwrap().f, Fn::TransferFrom, "seed {seed}");
            assert_eq!(replay(&good, &b.calls, Rule::Allowance), Ok(None), "seed {seed}: the mended contract must refuse it");
        }
    }

    #[test]
    fn mended_versions_hold() {
        for rule in [Rule::Token, Rule::Allowance] {
            assert_eq!(trial(&sample(rule, true), rule, 1000, 42), Ok(None));
        }
    }

    #[test]
    fn junk_is_refused() {
        assert!(Target::new(b"\0asm\x01\0\0\0".to_vec(), Rule::Token, false).is_err());
        assert!(Target::new(vec![1, 2, 3], Rule::Token, false).is_err());
    }
}
