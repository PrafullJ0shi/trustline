// Key handling. The seed phrase lives in the secrets directory, outside the repository.
// Keys are derived on demand and never printed or written anywhere else.
import fs from 'node:fs';
import path from 'node:path';
import { ConcordiumHdWallet, AccountAddress, buildBasicAccountSigner } from '@concordium/web-sdk';
import { SECRETS_DIR } from './net.js';

export const IP_ID = 0; // Concordium testnet "Test IDP (Personal)"
export const IDENTITY_INDEX = 0;
export const ROLES = ['owner', 'agent', 'vendor', 'stranger']; // credential numbers 0..3

export function wallet() {
  const phrase = fs.readFileSync(path.join(SECRETS_DIR, 'seed-phrase.txt'), 'utf8').trim();
  return ConcordiumHdWallet.fromSeedPhrase(phrase, 'Testnet');
}

export function accounts() {
  const f = path.join(SECRETS_DIR, 'accounts.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
}

export function saveAccounts(a) {
  fs.writeFileSync(path.join(SECRETS_DIR, 'accounts.json'), JSON.stringify(a, null, 2), { mode: 0o600 });
}

export function signerFor(role) {
  const cred = ROLES.indexOf(role);
  if (cred < 0) throw new Error(`unknown role ${role}`);
  const key = wallet().getAccountSigningKey(IP_ID, IDENTITY_INDEX, cred).toString('hex');
  return buildBasicAccountSigner(key);
}

export function addressOf(role) {
  const a = accounts()[role];
  if (!a) throw new Error(`no account for ${role}; run scripts/create-accounts.mjs`);
  return AccountAddress.fromBase58(a);
}
