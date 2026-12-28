//! A public record of trial results. A visitor records with their own wallet and pays the fee;
//! the ContraShield server (the attester) must co-sign, so a result cannot be invented.
#![no_std]
#[cfg(test)]
extern crate std;
use soroban_sdk::{contract, contractevent, contractimpl, contracttype, Address, BytesN, Env};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Trial {
    pub reporter: Address,
    pub wasm_hash: BytesN<32>,
    /// 0: balances equal supply. 1: no spending beyond approval.
    pub rule: u32,
    pub seed: u32,
    pub calls: u32,
    /// The call that broke the rule, or 0 when it held in every call.
    pub broke_at: u32,
    pub ledger_time: u64,
}

#[contracttype]
enum Key {
    Admin,
    Attester,
    Count,
    Trial(u32),
}

#[contractevent]
pub struct Recorded {
    #[topic]
    pub wasm_hash: BytesN<32>,
    pub id: u32,
    pub broke_at: u32,
}

/// About 30 days of ledgers: entries are kept alive this long after a write.
const KEEP: u32 = 17_280 * 30;

#[contract]
pub struct TrialRegistry;

#[contractimpl]
impl TrialRegistry {
    /// The admin is a separate key, kept off the server: it can replace the server's key if that one leaks.
    pub fn __constructor(e: Env, admin: Address, attester: Address) {
        e.storage().instance().set(&Key::Admin, &admin);
        e.storage().instance().set(&Key::Attester, &attester);
    }

    pub fn set_attester(e: Env, attester: Address) {
        let admin: Address = e.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        e.storage().instance().set(&Key::Attester, &attester);
        e.storage().instance().extend_ttl(KEEP, KEEP);
    }

    pub fn record(e: Env, reporter: Address, wasm_hash: BytesN<32>, rule: u32, seed: u32, calls: u32, broke_at: u32) -> u32 {
        let attester: Address = e.storage().instance().get(&Key::Attester).unwrap();
        attester.require_auth();
        reporter.require_auth();
        let id: u32 = e.storage().instance().get(&Key::Count).unwrap_or(0);
        let trial = Trial { reporter, wasm_hash: wasm_hash.clone(), rule, seed, calls, broke_at, ledger_time: e.ledger().timestamp() };
        e.storage().persistent().set(&Key::Trial(id), &trial);
        e.storage().persistent().extend_ttl(&Key::Trial(id), KEEP, KEEP);
        e.storage().instance().set(&Key::Count, &(id + 1));
        e.storage().instance().extend_ttl(KEEP, KEEP);
        Recorded { wasm_hash, id, broke_at }.publish(&e);
        id
    }

    pub fn get(e: Env, id: u32) -> Option<Trial> {
        e.storage().persistent().get(&Key::Trial(id))
    }
    pub fn count(e: Env) -> u32 {
        e.storage().instance().get(&Key::Count).unwrap_or(0)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn recording_needs_the_attester_and_the_reporter() {
        let e = Env::default();
        let id = e.register(TrialRegistry, (Address::generate(&e), Address::generate(&e)));
        let me = Address::generate(&e);
        let c = TrialRegistryClient::new(&e, &id);
        let h = BytesN::from_array(&e, &[7; 32]);
        assert!(c.try_record(&me, &h, &0, &1, &500, &0).is_err());
        e.mock_all_auths();
        assert_eq!(c.record(&me, &h, &0, &1, &500, &12), 0);
        assert_eq!(c.count(), 1);
        assert_eq!(c.get(&0).unwrap().broke_at, 12);
        assert_eq!(c.get(&1), None);
    }

    #[test]
    fn only_the_admin_replaces_the_attester() {
        let e = Env::default();
        let (admin, old, new) = (Address::generate(&e), Address::generate(&e), Address::generate(&e));
        let id = e.register(TrialRegistry, (admin.clone(), old.clone()));
        let c = TrialRegistryClient::new(&e, &id);
        assert!(c.try_set_attester(&new).is_err());
        e.mock_all_auths();
        c.set_attester(&new);
        assert_eq!(e.auths()[0].0, admin);
        c.record(&Address::generate(&e), &BytesN::from_array(&e, &[7; 32]), &0, &1, &500, &0);
        let signers: std::vec::Vec<Address> = e.auths().iter().map(|a| a.0.clone()).collect();
        assert!(signers.contains(&new) && !signers.contains(&old));
    }
}
