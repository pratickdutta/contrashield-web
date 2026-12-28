export const brand = { name: 'ContraShield', note: 'Test results are evidence, not proof.', legal: 'A testing tool, not a security audit.' }

/** Section order. `len` is the scroll length in small-viewport heights on desktop; phones use 80%. */
export const sections = [
  { id: 'top', len: 130 }, { id: 'mujun', len: 190 }, { id: 'seal', len: 420 }, { id: 'vow', len: 170 }, { id: 'trials', len: 330 }, { id: 'yokai', len: 210 },
  { id: 'trace', len: 220 }, { id: 'mend', len: 230 }, { id: 'bridge', len: 230 }, { id: 'armour', len: 0 }, { id: 'evidence', len: 130 },
] as const
export type SectionId = (typeof sections)[number]['id']

export const chapters: { id: SectionId; ja: string; en: string }[] = [
  { id: 'seal', ja: '印', en: 'Seal' }, { id: 'vow', ja: '誓い', en: 'Vow' }, { id: 'trials', ja: '試し', en: 'Trials' },
  { id: 'yokai', ja: '妖怪', en: 'Yokai' }, { id: 'trace', ja: '跡', en: 'Trace' }, { id: 'mend', ja: '繕い', en: 'Mend' },
]

export const contract = `#[contractimpl]
impl Token {
    pub fn mint(e: Env, to: Address, amt: i128) {
        admin(&e).require_auth();
        let b = read(&e, &to);
        write(&e, &to, b + amt);
        set_supply(&e, supply(&e) + amt);
    }
    pub fn transfer(e: Env, from: Address, to: Address, amt: i128) {
        from.require_auth();
        let a = read(&e, &from);
        let b = read(&e, &to);
        assert!(amt > 0 && a >= amt);
        write(&e, &from, a - amt);
        write(&e, &to, b + amt);
    }
}`
export const guilty = { before: 'write(&e, &to, b + amt);', after: 'write(&e, &to, read(&e, &to) + amt);' }
export const calls = ['mint(A, 100)', 'transfer(A, A, 40)']
export const log = ['transfer(B, C, 12)', 'mint(C, 7)', 'transfer(A, D, 55)', 'transfer(D, B, 3)', 'mint(A, 90)', 'transfer(C, A, 21)']
/** 387 runs of 32 calls, then a break at call 31 of the next run. */
export const CALLS = 387 * 32 + 31

export const rules = ['The supply always equals the balances.', 'No balance goes below zero.', 'Only the owner can move their tokens.', 'A paused contract moves nothing.', 'No one spends more than they were allowed.']

export const copy = {
  top: { h: ['Challenge every contract.', 'Protect every state.'], p: 'ContraShield tests the rules a Soroban smart contract on Stellar must never break.', pic: 'A ronin in a wide dark straw hat stands on a black crag in front of a huge red sun. Black cloth streams in the wind. He holds a drawn sword in one hand, the other rests on the empty scabbard at his waist. The hat hides his eyes. His head turns after the pointer.' },
  mujun: { h: 'What happens when they meet?', left: 'One man sells a spear that pierces any shield.', right: 'He also sells a shield that no spear can pierce.', p: 'In Japanese, spear and shield together make one word: mujun, contradiction. ContraShield looks for the contradiction in a contract, the moment its state breaks its own rule.', s: 'From an old Chinese tale in the book Han Feizi.', pic: 'The characters for spear and shield move together behind the ronin until they touch in front of the sun.' },
  seal: { h: 'It already passed', p: 'Six unit tests, all green. None of them sends tokens from an account to itself.', cap: 'Simplified example', pic: 'He slides the sword into its scabbard, takes a scroll from his hip and pulls it open with both hands. A small token contract is written on it.' },
  vow: { h: 'He swears to one rule', rule: 'Total supply = sum of all balances', p: 'After any call, in any order, from anyone.', pic: 'He lowers his head. The brim of the hat hides his eyes, a black cloth covers the rest of his face.' },
  trials: { h: 'Then the arrows come', p: 'Each arrow stands for random calls. After every call, the rule is checked again.', cap: 'random calls, simulated', tell: 'Look down.', pic: 'Groups of arrows strike a standing wooden shield until its right board splits and light comes through.', pic2: 'The lake is still. The water shows a horned figure where the ronin stands.' },
  yokai: { h: 'The reflection is wrong', p: 'An account paid itself, and 40 tokens came from nowhere. In folklore, a yokai is a spirit that hides in ordinary things. This one hid in one line.', pic: 'The horned figure now stands on the rock with a white mane, and the calm ronin is only the reflection.' },
  trace: { h: 'Thirty-one calls. Two matter.', p: 'Every call that is not needed sinks. What is left is the shortest way to break the rule.', pic: 'Thirty-one stepping stones cross the lake. All but two sink.' },
  mend: { h: 'One line is mended', p: 'The balance is now read after the debit. The gold marks where the shield broke. The same trials run again. In 20,000 simulated calls, the rule holds.', pic: 'The split in the shield closes from the bottom up. Thin, branching lines of gold hold it together.' },
  bridge: { h: 'Knock on a stone bridge before you cross it', p: 'A Japanese proverb about being careful, even with things that look solid. Knock on a stone to see a rule you could test.', cap: 'Example rules. Yours depend on your contract.', pic: 'A bridge of five stone slabs crosses the lake below a waterfall. A lantern burns on the far side.' },
  armour: { h: 'Five pieces, five questions', link: 'See the armour and the spear' },
  evidence: { h: 'What a held rule means', p: 'The rule held in every call that ran. That is evidence, not proof. A bug can still hide in a call nobody tried.', pic: 'The ronin seen from behind, looking at the red sun.' },
}
