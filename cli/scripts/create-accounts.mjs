// Step 2 of account setup: deploy four account credentials from the test identity
// (owner, agent, vendor, stranger), then ask the testnet faucet for CCD for each.
import fs from 'node:fs';
import path from 'node:path';
import { TransactionExpiry } from '@concordium/web-sdk';
import {
  createCredentialPayload, signCredentialTransaction, serializeCredentialDeploymentTransactionForSubmission,
  getCredentialDeploymentTransactionHash, getAccountAddress,
} from '@concordium/web-sdk/wasm';
import { proxy, SECRETS_DIR, waitFinal, accountUrl } from '../src/net.js';
import { wallet, accounts, saveAccounts, ROLES, IP_ID, IDENTITY_INDEX } from '../src/keys.js';

const idObject = JSON.parse(fs.readFileSync(path.join(SECRETS_DIR, 'id-object.json'), 'utf8')).token.identityObject.value;
const ips = await proxy.ipInfo();
const ip = ips.find((x) => x.ipInfo.ipIdentity === IP_ID);
const globalContext = await proxy.global();
const w = wallet();
const seedAsHex = w.seedAsHex ?? Buffer.from(w.seed).toString('hex');
const acc = accounts();

for (const [credNumber, role] of ROLES.entries()) {
  if (acc[role]) { console.log(role, acc[role], 'exists'); continue; }
  const payload = createCredentialPayload({
    ipInfo: ip.ipInfo, globalContext, arsInfos: ip.arsInfos, idObject,
    revealedAttributes: [], credNumber, seedAsHex, net: 'Testnet', identityIndex: IDENTITY_INDEX,
  }, TransactionExpiry.futureMinutes(60));
  const key = w.getAccountSigningKey(IP_ID, IDENTITY_INDEX, credNumber).toString('hex');
  const sig = await signCredentialTransaction(payload, key);
  const raw = serializeCredentialDeploymentTransactionForSubmission(payload, [sig]);
  const hash = getCredentialDeploymentTransactionHash(payload, [sig]);
  const addr = getAccountAddress(payload.unsignedCdi.credId).address;
  const r = await proxy.submitRaw(raw.subarray(1)); // drop the version byte: wallet-proxy expects a bare block item
  console.log(role, addr, 'submitted', r.submissionId ?? hash);
  const s = await waitFinal(r.submissionId ?? hash);
  console.log(role, s.status, s.outcome ?? '', accountUrl(addr));
  acc[role] = addr;
  saveAccounts(acc);
}
