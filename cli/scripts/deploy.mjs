// Deploy the trustline_policy module and create one policy instance for the agent.
// Writes public results to ../deploy/testnet.json. Testnet only.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { deployModule, initContract, summarize } from '../src/chain.js';
import { encodePolicy } from '../src/codec.js';
import { accounts } from '../src/keys.js';
import { micro } from '../src/policy.js';
import { contractUrl } from '../src/net.js';

const out = '../deploy/testnet.json';
const rec = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : { network: 'testnet' };
const wasm = fs.readFileSync('../deploy/trustline_policy.wasm.v1');
// Module reference = SHA-256 of the module source (without the 8-byte version+length prefix).
rec.moduleRef = createHash('sha256').update(wasm.subarray(8)).digest('hex');
const a = accounts();
rec.accounts = a;

if (!rec.deployTx) {
  const r = await deployModule('owner', wasm);
  console.log('deploy', r.status.outcome, r.url);
  rec.deployTx = r.hash;
  rec.deployOutcome = r.status.outcome;
  if (r.status.moduleRef) rec.moduleRef = r.status.moduleRef;
  fs.writeFileSync(out, JSON.stringify(rec, null, 2));
}

if (!rec.contract) {
  const policy = {
    agent: a.agent,
    perPaymentCap: micro(5),
    dailyCap: micro(8),
    expiryMs: BigInt(Date.parse('2027-01-31T00:00:00Z')),
    allowlist: [a.vendor],
  };
  const r = await initContract('owner', rec.moduleRef, encodePolicy(policy), micro(20));
  console.log('init', r.status.outcome, r.url, JSON.stringify(r.status.address));
  rec.initTx = r.hash;
  rec.initOutcome = r.status.outcome;
  rec.contract = r.status.address;
  rec.initSummary = summarize(r.status);
  rec.contractUrl = contractUrl(r.status.address.index, r.status.address.subindex);
  fs.writeFileSync(out, JSON.stringify(rec, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
}
console.log(JSON.stringify({ moduleRef: rec.moduleRef, contract: rec.contract }));
