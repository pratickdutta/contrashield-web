//! The contract under trial: a small token with two deliberate flaws that are
//! switched off when it is deployed with `mended = true`.
//! It exists to be tested. It is not SEP-41 complete and must not hold value.
#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, Address, Env};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadAmount = 1,
    Insufficient = 2,
    Overflow = 3,
}

#[contracttype]
enum Key {
    Admin,
    Mended,
    Supply,
    Balance(Address),
    Allowance(Address, Address),
}

#[contract]
pub struct TrialToken;

fn read(e: &Env, key: &Key) -> i128 {
    e.storage().persistent().get(key).unwrap_or(0)
}
fn write(e: &Env, key: &Key, v: i128) {
    e.storage().persistent().set(key, &v)
}
fn mended(e: &Env) -> bool {
    e.storage().instance().get(&Key::Mended).unwrap_or(true)
}
fn positive(amt: i128) -> Result<(), Error> {
    if amt > 0 { Ok(()) } else { Err(Error::BadAmount) }
}

fn move_balance(e: &Env, from: &Address, to: &Address, amt: i128) -> Result<(), Error> {
    let a = read(e, &Key::Balance(from.clone()));
    // FLAW 1 (as written): the receiver is read before the sender is debited,
    // so paying yourself writes the old balance plus the amount.
    let early = read(e, &Key::Balance(to.clone()));
    if a < amt {
        return Err(Error::Insufficient);
    }
    write(e, &Key::Balance(from.clone()), a - amt);
    let b = if mended(e) { read(e, &Key::Balance(to.clone())) } else { early };
    write(e, &Key::Balance(to.clone()), b.checked_add(amt).ok_or(Error::Overflow)?);
    Ok(())
}

#[contractimpl]
impl TrialToken {
    pub fn __constructor(e: Env, admin: Address, mended: bool) {
        e.storage().instance().set(&Key::Admin, &admin);
        e.storage().instance().set(&Key::Mended, &mended);
    }

    pub fn mint(e: Env, to: Address, amt: i128) -> Result<(), Error> {
        let admin: Address = e.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        positive(amt)?;
        let supply = read(&e, &Key::Supply).checked_add(amt).ok_or(Error::Overflow)?;
        let balance = read(&e, &Key::Balance(to.clone())).checked_add(amt).ok_or(Error::Overflow)?;
        write(&e, &Key::Supply, supply);
        write(&e, &Key::Balance(to), balance);
        Ok(())
    }

    pub fn transfer(e: Env, from: Address, to: Address, amt: i128) -> Result<(), Error> {
        from.require_auth();
        positive(amt)?;
        move_balance(&e, &from, &to, amt)
    }

    pub fn approve(e: Env, from: Address, spender: Address, amt: i128) -> Result<(), Error> {
        from.require_auth();
        if amt < 0 {
            return Err(Error::BadAmount);
        }
        write(&e, &Key::Allowance(from, spender), amt);
        Ok(())
    }

    pub fn transfer_from(e: Env, spender: Address, from: Address, to: Address, amt: i128) -> Result<(), Error> {
        spender.require_auth();
        positive(amt)?;
        let key = Key::Allowance(from.clone(), spender);
        let left = read(&e, &key);
        if left < amt {
            return Err(Error::Insufficient);
        }
        move_balance(&e, &from, &to, amt)?;
        // FLAW 2 (as written): the allowance is never used up.
        if mended(&e) {
            write(&e, &key, left - amt);
        }
        Ok(())
    }

    pub fn balance(e: Env, of: Address) -> i128 {
        read(&e, &Key::Balance(of))
    }
    pub fn allowance(e: Env, from: Address, spender: Address) -> i128 {
        read(&e, &Key::Allowance(from, spender))
    }
    pub fn supply(e: Env) -> i128 {
        read(&e, &Key::Supply)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    fn setup(mended: bool) -> (Env, TrialTokenClient<'static>) {
        let e = Env::default();
        let admin = Address::generate(&e);
        let id = e.register(TrialToken, (admin, mended));
        let c = TrialTokenClient::new(&e, &id);
        (e, c)
    }

    #[test]
    fn calls_without_a_signature_are_refused() {
        let (e, c) = setup(true);
        let a = Address::generate(&e);
        assert!(c.try_mint(&a, &1).is_err());
        assert!(c.try_transfer(&a, &a, &1).is_err());
        assert!(c.try_approve(&a, &a, &1).is_err());
        assert!(c.try_transfer_from(&a, &a, &a, &1).is_err());
    }

    #[test]
    fn mended_keeps_supply_and_uses_allowance() {
        let (e, c) = setup(true);
        e.mock_all_auths();
        let (a, b) = (Address::generate(&e), Address::generate(&e));
        c.mint(&a, &100);
        c.transfer(&a, &a, &40);
        assert_eq!(c.balance(&a), 100);
        c.approve(&a, &b, &30);
        c.transfer_from(&b, &a, &b, &30);
        assert!(c.try_transfer_from(&b, &a, &b, &1).is_err());
        assert_eq!(c.balance(&a) + c.balance(&b), c.supply());
    }

    #[test]
    fn bad_amounts_and_overdrafts_change_nothing() {
        let (e, c) = setup(true);
        e.mock_all_auths();
        let (a, b) = (Address::generate(&e), Address::generate(&e));
        c.mint(&a, &10);
        for bad in [0, -1, 11] {
            assert!(c.try_transfer(&a, &b, &bad).is_err());
        }
        assert!(c.try_mint(&a, &i128::MAX).is_err());
        assert_eq!((c.balance(&a), c.balance(&b), c.supply()), (10, 0, 10));
    }

    #[test]
    fn as_written_has_both_flaws() {
        let (e, c) = setup(false);
        e.mock_all_auths();
        let (a, b) = (Address::generate(&e), Address::generate(&e));
        c.mint(&a, &100);
        c.transfer(&a, &a, &40);
        assert_eq!(c.balance(&a), 140);
        c.approve(&a, &b, &30);
        c.transfer_from(&b, &a, &b, &30);
        c.transfer_from(&b, &a, &b, &30);
        assert_eq!(c.balance(&b), 60);
    }
}
