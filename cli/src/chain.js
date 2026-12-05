// Build, sign and submit account transactions through the testnet wallet-proxy.
import {
  AccountTransactionType, AccountAddress, CcdAmount, ContractAddress, ContractName, Energy,
  ModuleReference, Parameter, ReceiveName, SequenceNumber, TransactionExpiry,
  signTransaction, serializeAccountTransaction, getAccountTransactionHash,
} from '@concordium/web-sdk';
import { proxy, waitFinal, txUrl } from './net.js';
import { signerFor, addressOf } from './keys.js';
import { decodeEvent, errorName } from './codec.js';

export const CONTRACT = 'trustline_policy';

async function send(role, type, payload) {
  const sender = addressOf(role);
  const { nonce } = await proxy.nonce(AccountAddress.toBase58(sender));
  const tx = {
    type,
    header: { sender, nonce: SequenceNumber.create(nonce), expiry: TransactionExpiry.futureMinutes(10) },
    payload,
  };
  const sig = await signTransaction(tx, signerFor(role));
  const hash = getAccountTransactionHash(tx, sig);
  await proxy.submitRaw(serializeAccountTransaction(tx, sig));
  const status = await waitFinal(hash);
  return { hash, url: txUrl(hash), status };
}

export async function deployModule(role, wasmV1Bytes) {
  // The .wasm.v1 file already carries the version prefix.
  return send(role, AccountTransactionType.DeployModule, { source: wasmV1Bytes });
}

export async function initContract(role, moduleRefHex, paramBytes, amountMicro, energy = 30000n) {
  return send(role, AccountTransactionType.InitContract, {
    amount: CcdAmount.fromMicroCcd(amountMicro),
    moduleRef: ModuleReference.fromHexString(moduleRefHex),
    initName: ContractName.fromString(CONTRACT),
    param: Parameter.fromBuffer(paramBytes),
    maxContractExecutionEnergy: Energy.create(energy),
  });
}

export async function update(role, index, entry, paramBytes, amountMicro = 0n, energy = 30000n, contractName = CONTRACT) {
  return send(role, AccountTransactionType.Update, {
    amount: CcdAmount.fromMicroCcd(amountMicro),
    address: ContractAddress.create(BigInt(index), 0n),
    receiveName: ReceiveName.fromString(`${contractName}.${entry}`),
    message: Parameter.fromBuffer(paramBytes),
    maxContractExecutionEnergy: Energy.create(energy),
  });
}

export async function transfer(role, toBase58, amountMicro) {
  return send(role, AccountTransactionType.Transfer, {
    amount: CcdAmount.fromMicroCcd(amountMicro),
    toAddress: AccountAddress.fromBase58(toBase58),
  });
}

/** Summarise a finalized submission status: outcome, reject reason name, decoded events. */
export function summarize(status) {
  const out = { outcome: status.outcome, cost: status.cost, block: status.blockHashes?.[0] };
  if (status.outcome === 'reject') {
    out.rejectReason = status.rejectReason;
    const m = JSON.stringify(status).match(/"rejectReason"\s*:\s*(-?\d+)/) || String(status.rejectReason).match(/(-\d+)/);
    if (m) { out.code = Number(m[1]); out.reason = errorName(m[1]); }
  }
  const evs = [];
  for (const t of status.trace ?? []) for (const e of t.events ?? []) evs.push(decodeEvent(e));
  for (const e of status.events ?? []) evs.push(decodeEvent(e));
  if (evs.length) out.events = evs;
  return out;
}
