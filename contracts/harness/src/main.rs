//! `trial <token|allowance> <calls> <seed> <true|false> < contract.wasm`: prints one line of JSON.
//! The last argument is the value for any boolean setup argument of the contract.
use std::io::Read;
use trial::{trial, Rule, Target, MAX_CALLS, MAX_SEED, MIN_CALLS};

const MAX_WASM: u64 = 128 * 1024;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let parsed = match args.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        [rule, calls, seed, flag] => {
            let rule = match rule { "token" => Some(Rule::Token), "allowance" => Some(Rule::Allowance), _ => None };
            let calls = calls.parse::<u32>().ok().filter(|n| (MIN_CALLS..=MAX_CALLS).contains(n));
            let seed = seed.parse::<u32>().ok().filter(|n| *n <= MAX_SEED);
            rule.zip(calls).zip(seed.zip(flag.parse::<bool>().ok()))
        }
        _ => None,
    };
    let Some(((rule, calls), (seed, flag))) = parsed else {
        eprintln!("usage: trial <token|allowance> <{MIN_CALLS}..{MAX_CALLS}> <0..{MAX_SEED}> <true|false> < contract.wasm");
        std::process::exit(2);
    };
    let mut wasm = Vec::new();
    if std::io::stdin().take(MAX_WASM + 1).read_to_end(&mut wasm).is_err() || wasm.len() as u64 > MAX_WASM {
        println!("{{\"error\":\"The contract file is too large.\"}}");
        return;
    }
    // the contract is a stranger's code: a panic in the host is an answer, not a crash
    std::panic::set_hook(Box::new(|_| {}));
    let outcome = std::panic::catch_unwind(|| Target::new(wasm, rule, flag).and_then(|t| trial(&t, rule, calls, seed)))
        .unwrap_or(Err("The contract could not be run: it failed to deploy or went over the network's resource limits."));
    match outcome {
        Err(why) => println!("{{\"error\":\"{why}\"}}"),
        Ok(None) => println!("{{\"broke\":null,\"held\":{calls}}}"),
        Ok(Some(b)) => {
            let list: Vec<String> = b.calls.iter().map(|c| format!("{{\"fn\":\"{}\",\"a\":{},\"b\":{},\"amt\":{}}}", c.f.name(), c.a, c.b, c.amt)).collect();
            println!("{{\"broke\":{{\"at\":{},\"left\":\"{}\",\"right\":\"{}\",\"calls\":[{}]}}}}", b.at, b.left, b.right, list.join(","));
        }
    }
}
