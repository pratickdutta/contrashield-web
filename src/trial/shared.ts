/** What the page and the server agree on: limits, request checks and how a call reads. */
export type Rule = 'token' | 'allowance'
/** The sample as written, the sample with its flaws fixed, the visitor's own file, or a contract already on testnet. */
export type Source = 'written' | 'mended' | 'upload' | 'testnet'
export interface TrialRequest { rule: Rule; source: Source; calls: number; seed: number; wallet?: string; wasm?: string; contractId?: string }
export interface Call { fn: 'mint' | 'transfer' | 'approve' | 'transfer_from'; a: number; b: number; amt: number }
/** `left` and `right` are i128 values, sent as text. */
export interface Broke { at: number; left: string; right: string; calls: Call[] }
export type TrialReply = ({ broke: Broke } | { broke: null; held: number }) & { wasmHash: string; sign?: string; recordError?: string }
export const MIN_CALLS = 500, MAX_CALLS = 5000, MAX_SEED = 999999, MAX_WASM = 128 * 1024
export const RULES: Record<Rule, { rule: string; left: string; right: string }> = {
  token: { rule: 'Balances add up to the supply: everything minted, and nothing more.', left: 'Supply', right: 'Sum of balances' },
  allowance: { rule: 'Nobody has spent more than was approved for them in total.', left: 'Approved in total', right: 'Spent in total' },
}
const whole = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max
export const isAddress = (v: unknown): v is string => typeof v === 'string' && /^G[A-Z2-7]{55}$/.test(v)
export const isContractId = (v: unknown): v is string => typeof v === 'string' && /^C[A-Z2-7]{55}$/.test(v)

/** The server's check of a request body. Returns a fresh object holding only the known fields, or null. */
export function parseRequest(v: unknown): TrialRequest | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null
  const { rule, source, calls, seed, wallet, wasm, contractId } = v as Record<string, unknown>
  if ((rule !== 'token' && rule !== 'allowance') || !whole(calls, MIN_CALLS, MAX_CALLS) || !whole(seed, 0, MAX_SEED) || (wallet !== undefined && !isAddress(wallet))) return null
  const base = { rule, calls, seed, ...(wallet === undefined ? {} : { wallet: wallet as string }) } as const
  if (source === 'written' || source === 'mended') return { ...base, source }
  if (source === 'testnet') return isContractId(contractId) ? { ...base, source, contractId } : null
  // base64 of a WebAssembly file: it always starts with the bytes "\0asm"
  if (source === 'upload') return typeof wasm === 'string' && wasm.startsWith('AGFzbQ') && wasm.length <= Math.ceil(MAX_WASM / 3) * 4 && /^[A-Za-z0-9+/]+={0,2}$/.test(wasm) ? { ...base, source, wasm } : null
  return null
}
export const say = ({ fn, a, b, amt }: Call) => { const n = (i: number) => String.fromCharCode(65 + i); return fn === 'mint' ? `mint(${n(a)}, ${amt})` : `${fn}(${n(a)}, ${n(b)}, ${amt})` }
/** Whole number from 0 to 999999, or null. */
export const parseSeed = (v: string) => (/^\d{1,6}$/.test(v.trim()) ? Number(v.trim()) : null)
