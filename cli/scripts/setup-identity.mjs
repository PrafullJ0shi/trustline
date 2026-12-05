// Step 1 of account setup: create a seed (kept outside the repo), request an identity from the
// Concordium testnet identity provider ("Test IDP (Personal)"), fill its test form with
// fictional attributes, and save the issued identity object to the secrets directory.
// Prints only public information.
import fs from 'node:fs';
import path from 'node:path';
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { ConcordiumHdWallet, createIdentityRequestWithKeys } from '@concordium/web-sdk';
import { proxy, SECRETS_DIR } from '../src/net.js';

const IP_ID = 0;
const idx = 0;
const seedFile = path.join(SECRETS_DIR, 'seed-phrase.txt');
const outFile = path.join(SECRETS_DIR, 'id-object.json');
fs.mkdirSync(SECRETS_DIR, { recursive: true, mode: 0o700 });
if (fs.existsSync(outFile)) { console.log('identity object already present'); process.exit(0); }
if (!fs.existsSync(seedFile)) {
  fs.writeFileSync(seedFile, generateMnemonic(wordlist, 256) + '\n', { mode: 0o600 });
}
const wallet = ConcordiumHdWallet.fromSeedPhrase(fs.readFileSync(seedFile, 'utf8').trim(), 'Testnet');

const ip = (await proxy.ipInfo()).find((x) => x.ipInfo.ipIdentity === IP_ID);
const req = createIdentityRequestWithKeys({
  arsInfos: ip.arsInfos,
  arThreshold: Math.min(Object.keys(ip.arsInfos).length - 1, 255),
  ipInfo: ip.ipInfo,
  globalContext: await proxy.global(),
  idCredSec: wallet.getIdCredSec(IP_ID, idx).toString('hex'),
  prfKey: wallet.getPrfKey(IP_ID, idx).toString('hex'),
  blindingRandomness: wallet.getSignatureBlindingRandomness(IP_ID, idx).toString('hex'),
});
const qs = new URLSearchParams({
  scope: 'identity', response_type: 'code', redirect_uri: 'http://localhost/trustline-callback',
  state: JSON.stringify({ idObjectRequest: req }),
});

// 1. Start issuance: the IdP redirects to its test verifier form.
const start = await fetch(`${ip.metadata.issuanceStart}?${qs}`, { redirect: 'manual' });
const formUrl = start.headers.get('location');
const html = await (await fetch(formUrl)).text();
const hidden = Object.fromEntries(
  [...html.matchAll(/name="(id_cred_pub|endpoint_version|id_cred_pub_signature)"\s+value="([^"]+)"/g)].map((m) => [m[1], m[2]]),
);

// 2. Submit fictional test attributes (the test IdP does not verify them).
const form = new URLSearchParams({
  ...hidden, firstName: 'Test', lastName: 'Owner', sex: '9', dob: '19900115',
  countryOfResidence: 'DE', nationality: 'DE', expiry: '2036-12',
});
const verifier = new URL(formUrl).origin;
const submitted = await fetch(`${verifier}/api/submit`, {
  method: 'POST', body: form, redirect: 'manual',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
});
const createUrl = submitted.headers.get('location');

// 3. The IdP redirects to our callback with the identity object location in the fragment.
const created = await fetch(createUrl, { redirect: 'manual' });
const codeUri = new URL(created.headers.get('location')).hash.replace('#code_uri=', '');
for (let i = 0; i < 30; i++) {
  const r = await (await fetch(codeUri)).json();
  if (r.status === 'done') { fs.writeFileSync(outFile, JSON.stringify(r), { mode: 0o600 }); console.log('identity issued'); break; }
  if (r.status === 'error') throw new Error(`identity provider error: ${r.detail}`);
  await new Promise((res) => setTimeout(res, 2000));
}
