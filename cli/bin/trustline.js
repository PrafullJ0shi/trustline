#!/usr/bin/env node
// trustline CLI. Testnet only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertTestnet, contractSnapshot, txUrl } from '../src/net.js';
import { accounts } from '../src/keys.js';
import { update, summarize } from '../src/chain.js';
import { encodePay, encodeBool } from '../src/codec.js';
import { micro, ccd } from '../src/policy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const deployFile = path.join(root, 'deploy', 'testnet.json');
const dep = () => JSON.parse(fs.readFileSync(deployFile, 'utf8'));
const [cmd, ...args] = process.argv.slice(2);
assertTestnet();

const help = `trustline <command>

  status                      contract balance, policy events and refusals (CCDScan)
  pay <to> <ccd> <purpose>    agent asks the contract to pay (to = vendor | stranger | address)
  pause | resume              owner pauses or resumes the agent
  demo                        run the preregistered checks (PREREGISTRATION.md)
  check <badge|account>       counterparty check: badge, owner, policy contract
`;

switch (cmd) {
  case 'status': {
    const d = dep();
    const s = await contractSnapshot(d.contract.index);
    console.log(`contract <${d.contract.index},0>  ${s.snapshot.contractName}  balance ${ccd(s.snapshot.amount)} CCD`);
    console.log(`owner ${s.creator.asString}`);
    console.log(`events ${s.contractEvents.totalCount}  rejected calls ${s.contractRejectEvents.totalCount}`);
    break;
  }
  case 'pay': {
    const [to, amount, ...purpose] = args;
    const a = accounts();
    const r = await update('agent', dep().contract.index, 'pay', encodePay({ to: a[to] ?? to, amount: micro(amount), purpose: purpose.join(' ') }));
    const s = summarize(r.status);
    console.log(s.outcome, s.reason ?? '', r.url);
    break;
  }
  case 'pause': case 'resume': {
    const r = await update('owner', dep().contract.index, 'setPaused', encodeBool(cmd === 'pause'));
    console.log(summarize(r.status).outcome, txUrl(r.hash));
    break;
  }
  case 'demo': {
    const { runDemo } = await import('../src/demo.js');
    await runDemo({ deployFile, outFile: path.join(root, 'docs', 'data', 'run-v1.json') });
    break;
  }
  case 'check': {
    const { check } = await import('../src/check.js');
    console.log(JSON.stringify(await check(args[0]), null, 2));
    break;
  }
  default:
    console.log(help);
}
