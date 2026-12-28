/** What the server's key is put on, and what the server is willing to send. No network: testnet is faked. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Account, Address, Asset, BASE_FEE, Contract, Keypair, Networks, Operation, StrKey, TransactionBuilder, nativeToScVal, xdr, type rpc } from '@stellar/stellar-sdk'
import { testnet } from '../server/chain.ts'

const attester = Keypair.random(), visitor = Keypair.random(), id = (n: number) => StrKey.encodeContract(Buffer.alloc(32, n)), registry = id(1), hash = createHash('sha256').update('x').digest()
type Args = xdr.InvokeContractArgs
/** An authorisation entry as the RPC would return it, for `who` to sign. */
const entry = (who: string, fn: Args, subInvocations: xdr.SorobanAuthorizedInvocation[] = []) => new xdr.SorobanAuthorizationEntry({
  credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(new xdr.SorobanAddressCredentials({ address: new Address(who).toScAddress(), nonce: xdr.Int64(7n), signatureExpirationLedger: 0, signature: xdr.ScVal.scvVec([]) })),
  rootInvocation: new xdr.SorobanAuthorizedInvocation({ function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(fn), subInvocations }),
})
/** A chain whose RPC answers a simulation with the entries `auth` makes from the call the server built. */
function chain(auth: (fn: Args) => xdr.SorobanAuthorizationEntry[] = () => [], poll: () => Promise<{ status: string }> = async () => ({ status: 'SUCCESS' })) {
  const sent: unknown[] = []
  const fake = {
    getAccount: async () => new Account(visitor.publicKey(), '5'),
    simulateTransaction: async (tx: { operations: { func: { invokeContract: Args } }[] }) => ({ transactionData: {}, latestLedger: 100, result: { auth: auth(tx.operations[0].func.invokeContract) } }),
    prepareTransaction: async (tx: unknown) => tx,
    sendTransaction: async (tx: unknown) => { sent.push(tx); return { status: 'PENDING', hash: 'abc' } },
    pollTransaction: poll,
  }
  return { ...testnet(attester.secret(), registry, fake as unknown as rpc.Server), sent }
}
const prepare = (c: ReturnType<typeof chain>) => c.prepare(visitor.publicKey(), hash, 0, 1, 500, 12)
const signedXdr = (op: xdr.Operation) => { const tx = new TransactionBuilder(new Account(visitor.publicKey(), '5'), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET }).addOperation(op).setTimeout(60).build(); tx.sign(visitor); return tx.toXDR() }
const record = (contract = registry, fn = 'record') => new Contract(contract).call(fn, nativeToScVal(1, { type: 'u32' }))

test('the attester signs exactly the record call the server built', async () => {
  const tx = TransactionBuilder.fromXDR(await prepare(chain((fn) => [entry(attester.publicKey(), fn)])), Networks.TESTNET) as unknown as { operations: { auth: xdr.SorobanAuthorizationEntry[] }[] }
  const c = tx.operations[0].auth[0].credentials as unknown as { addressV2: { signature: xdr.ScVal; signatureExpirationLedger: number } }
  assert.notEqual(c.addressV2.signature.toXDR('base64'), xdr.ScVal.scvVec([]).toXDR('base64'))
  assert.equal(c.addressV2.signatureExpirationLedger, 160)
})

test('the attester signs nothing else the RPC asks for', async () => {
  const other = (fn: Args) => new xdr.InvokeContractArgs({ contractAddress: new Address(id(2)).toScAddress(), functionName: fn.functionName, args: fn.args })
  const changed = (fn: Args) => new xdr.InvokeContractArgs({ contractAddress: fn.contractAddress, functionName: fn.functionName, args: fn.args.slice(0, -1) })
  const nested = (fn: Args) => [new xdr.SorobanAuthorizedInvocation({ function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(other(fn)), subInvocations: [] })]
  for (const auth of [(fn: Args) => [entry(visitor.publicKey(), fn)], (fn: Args) => [entry(attester.publicKey(), other(fn))], (fn: Args) => [entry(attester.publicKey(), changed(fn))], (fn: Args) => [entry(attester.publicKey(), fn, nested(fn))]])
    await assert.rejects(prepare(chain(auth)), /unexpected authorisation entry/)
})

test('only one record() call on our registry is sent', async () => {
  const c = chain()
  for (const op of [Operation.payment({ destination: attester.publicKey(), asset: Asset.native(), amount: '1' }), record(id(2)), record(registry, 'set_attester')]) await assert.rejects(c.submit(signedXdr(op)), /not a record transaction/)
  assert.equal(c.sent.length, 0)
  assert.deepEqual(await c.submit(signedXdr(record())), { tx: 'abc', pending: false })
})

test('a sent record is pending, not refused, when testnet cannot be asked about it', async () => {
  assert.deepEqual(await chain(undefined, async () => { throw new Error('rpc down') }).submit(signedXdr(record())), { tx: 'abc', pending: true })
  await assert.rejects(chain(undefined, async () => ({ status: 'FAILED' })).submit(signedXdr(record())), /failed/)
})
