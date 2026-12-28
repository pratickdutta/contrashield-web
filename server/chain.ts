/** Everything that talks to Stellar testnet: fetching a contract's code, and helping a visitor record a result. */
import { Account, BASE_FEE, Contract, Keypair, Networks, Operation, StrKey, Transaction, TransactionBuilder, authorizeEntry, nativeToScVal, rpc, Address } from '@stellar/stellar-sdk'
import type { Chain } from './app.ts'

/** Fixed on purpose: the server never fetches an address a visitor chose. */
const RPC = 'https://soroban-testnet.stellar.org'
const passphrase = Networks.TESTNET

/** `server` is replaced in tests only. */
export function testnet(secret?: string, registry?: string, server = new rpc.Server(RPC, { timeout: 15_000 })): Chain {
  const key = secret && registry ? Keypair.fromSecret(secret) : null
  if (key && !StrKey.isValidContract(registry!)) throw new Error('REGISTRY_ID is not a contract address')

  return {
    registry: key ? registry! : null,
    fetchWasm: async (id) => Buffer.from(await server.getContractWasmByContractId(id)),
    /** A transaction from the visitor's account, co-signed here for exactly these values. The visitor signs and pays. */
    async prepare(wallet, hash, rule, seed, calls, brokeAt) {
      const sequence = (await server.getAccount(wallet)).sequenceNumber()
      // a fresh account object each time: building a transaction moves its sequence number on
      const build = (op: Parameters<TransactionBuilder['addOperation']>[0]) => new TransactionBuilder(new Account(wallet, sequence), { fee: BASE_FEE, networkPassphrase: passphrase }).addOperation(op).setTimeout(180).build()
      const first = build(new Contract(registry!).call('record', new Address(wallet).toScVal(), nativeToScVal(hash, { type: 'bytes' }), ...[rule, seed, calls, brokeAt].map((n) => nativeToScVal(n, { type: 'u32' }))))
      const sim = await server.simulateTransaction(first)
      if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error('simulation failed')
      const until = sim.latestLedger + 60
      const invoke = first.operations[0] as Operation.InvokeHostFunction
      if (invoke.func.type !== 'hostFunctionTypeInvokeContract') throw new Error('unexpected operation')
      const wanted = invoke.func.invokeContract.toXDR('base64')
      const auth = await Promise.all(sim.result.auth.map((e) => {
        if (e.credentials.type === 'sorobanCredentialsSourceAccount') return e
        const root = e.rootInvocation
        // the server's signature is never put on anything the RPC made up
        const who = 'addressV2' in e.credentials ? e.credentials.addressV2 : 'address' in e.credentials ? e.credentials.address : null
        if (!who || Address.fromScAddress(who.address).toString() !== key!.publicKey() || root.subInvocations.length || root.function.type !== 'sorobanAuthorizedFunctionTypeContractFn' || root.function.contractFn.toXDR('base64') !== wanted) throw new Error('unexpected authorisation entry')
        return authorizeEntry(e, key!, until, passphrase)
      }))
      return (await server.prepareTransaction(build(Operation.invokeHostFunction({ func: invoke.func, auth })))).toXDR()
    },
    /** Sends a signed transaction, but only a record() call on our registry: this is not an open relay. */
    async submit(signed) {
      const tx = TransactionBuilder.fromXDR(signed, passphrase)
      if (!(tx instanceof Transaction) || tx.operations.length !== 1) throw new Error('not a record transaction')
      const op = tx.operations[0]
      if (op.type !== 'invokeHostFunction' || op.func.type !== 'hostFunctionTypeInvokeContract') throw new Error('not a record transaction')
      const call = op.func.invokeContract
      if (Address.fromScAddress(call.contractAddress).toString() !== registry || String(call.functionName) !== 'record') throw new Error('not a record transaction')
      const sent = await server.sendTransaction(tx)
      if (sent.status === 'ERROR' || sent.status === 'TRY_AGAIN_LATER') throw new Error(`testnet refused the transaction: ${sent.status}`)
      // once sent it may be on chain, so a failed lookup means unknown, not refused
      const done = await server.pollTransaction(sent.hash, { attempts: 20 }).catch(() => null)
      if (done?.status === rpc.Api.GetTransactionStatus.FAILED) throw new Error(`transaction ${sent.hash} failed`)
      return { tx: sent.hash, pending: done?.status !== rpc.Api.GetTransactionStatus.SUCCESS }
    },
  }
}
