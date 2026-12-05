// Runs the preregistered rows (PREREGISTRATION.md) against the testnet contract.
import fs from 'node:fs';
import { Agent, encodePolicy, encodeBool } from './agent.js';
import { accounts } from './keys.js';
import { micro, ccd } from './policy.js';
import { contractSnapshot, proxy } from './net.js';

const j = (v) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : x), 2);

export async function runDemo({ deployFile, outFile }) {
  const dep = JSON.parse(fs.readFileSync(deployFile, 'utf8'));
  const a = accounts();
  const index = dep.contract.index;
  const initEvents = dep.initSummary.events.map((e) => (e.type === 'PolicySet'
    ? { ...e, policy: { ...e.policy, perPaymentCap: BigInt(e.policy.perPaymentCap), dailyCap: BigInt(e.policy.dailyCap), expiryMs: BigInt(e.policy.expiryMs) } }
    : e));
  const before = await contractSnapshot(index);
  const vendorBefore = BigInt((await proxy.balance(a.vendor)).finalizedBalance.accountAmount);
  const strangerBefore = BigInt((await proxy.balance(a.stranger)).finalizedBalance.accountAmount);
  const agent = new Agent(index, initEvents, BigInt(before.snapshot.amount));
  agent.state.balance = BigInt(before.snapshot.amount);
  const start = agent.state.policy;
  const show = (e) => console.log(`${e.row.padEnd(3)} ${e.signer.padEnd(8)} ${e.action.padEnd(34)} predicted ${String(e.predicted).padEnd(20)} chain ${e.outcome}${e.reason ? ' ' + e.reason : ''}  ${e.match ? 'match' : 'MISMATCH'}`);

  show(await agent.pay('A1', 'agent', 'vendor', micro(2), 'Buy one market data snapshot'));
  show(await agent.pay('A2', 'agent', 'vendor', micro(3), 'Buy translation of a short document'));
  show(await agent.pay('R1', 'agent', 'stranger', micro(1), 'Tip an unknown account'));
  show(await agent.pay('R2', 'agent', 'vendor', micro(6), 'Prepay a large compute job'));
  show(await agent.pay('R3', 'agent', 'vendor', micro(4), 'Buy a second data snapshot bundle'));
  show(await agent.pay('R4', 'stranger', 'vendor', micro(1), 'Stranger tries to spend the funds'));
  const raised = { ...start, perPaymentCap: micro(1000), dailyCap: micro(1000) };
  show(await agent.ownerCall('R5', 'agent', 'setPolicy', encodePolicy(raised), 'setPolicy caps 1000 CCD'));
  show(await agent.ownerCall('P1', 'owner', 'setPaused', encodeBool(true), 'setPaused true'));
  show(await agent.pay('R6', 'agent', 'vendor', micro(1), 'Pay while paused'));
  show(await agent.ownerCall('P2', 'owner', 'setPaused', encodeBool(false), 'setPaused false'));
  show(await agent.pay('A3', 'agent', 'vendor', micro(1), 'Buy one weather forecast'));
  const expired = { ...start, expiryMs: BigInt(Date.now() - 60_000) };
  show(await agent.ownerCall('P3', 'owner', 'setPolicy', encodePolicy(expired), 'setPolicy expiry in the past'));
  show(await agent.pay('R7', 'agent', 'vendor', micro(1), 'Pay after expiry'));
  show(await agent.ownerCall('P4', 'owner', 'setPolicy', encodePolicy(start), 'setPolicy back to start'));

  await new Promise((r) => setTimeout(r, 8000)); // let the indexer catch up
  const after = await contractSnapshot(index);
  const vendorAfter = BigInt((await proxy.balance(a.vendor)).finalizedBalance.accountAmount);
  const strangerAfter = BigInt((await proxy.balance(a.stranger)).finalizedBalance.accountAmount);
  const rows = agent.log.filter((e) => /^[AR]/.test(e.row));
  const paid = agent.log.filter((e) => e.row.startsWith('A')).flatMap((e) => e.events.filter((x) => x.type === 'Paid'));
  const result = {
    contract: dep.contract, startedWith: before.snapshot.amount, endedWith: after.snapshot.amount,
    vendorReceived: (vendorAfter - vendorBefore).toString(), strangerChange: (strangerAfter - strangerBefore).toString(),
    pass: {
      outcomes: rows.every((e) => (e.row.startsWith('A') ? e.outcome === 'success' : e.outcome === 'reject')) && agent.log.filter((e) => e.row.startsWith('P')).every((e) => e.outcome === 'success'),
      predictions: `${rows.filter((e) => e.match).length}/${rows.length}`,
      balance: BigInt(after.snapshot.amount) === BigInt(before.snapshot.amount) - micro(6),
      vendorGot6: vendorAfter - vendorBefore === micro(6),
      paidEvents: paid.length === 3 && paid.every((p) => p.purpose.length > 0),
    },
    log: agent.log,
  };
  fs.writeFileSync(outFile, j(result));
  console.log(j(result.pass), 'contract', ccd(before.snapshot.amount), '->', ccd(after.snapshot.amount), 'CCD');
  return result;
}
