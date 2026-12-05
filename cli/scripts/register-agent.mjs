// Register the agent in the Concordium Agent Registry (CIS-8004, testnet <12802,0>).
// The owner account mints the agent NFT; the on-chain metadata key `trustlinePolicy`
// points at the policy contract. Then build the Agent Card with the badge, host it on
// GitHub Pages (docs/agent-card.json) and pin its SHA-256 on chain.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { mcp, REGISTRY } from '../src/registry.js';
import { update } from '../src/chain.js';
import { accounts } from '../src/keys.js';
import { CAIP2 } from '../src/net.js';

const out = '../deploy/registry.json';
const rec = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
const dep = JSON.parse(fs.readFileSync('../deploy/testnet.json', 'utf8'));
const a = accounts();
const policyRef = `${CAIP2}:${dep.contract.index}.${dep.contract.subindex}`;
const save = () => fs.writeFileSync(out, JSON.stringify(rec, null, 2));
const step = process.argv[2] || 'register';

if (step === 'register' && !rec.registerTx) {
  const b = await mcp('build_register', {
    sender: a.owner,
    initial_metadata: [{ key: 'trustlinePolicy', value_hex: Buffer.from(policyRef).toString('hex') }],
  });
  const r = await update('owner', REGISTRY.cis8004, 'register', Buffer.from(b.parameter_hex, 'hex'), 0n, BigInt(b.suggested_energy), 'CIS-8004');
  rec.registerTx = r.hash;
  rec.registerOutcome = r.status.outcome;
  // CIS-2 Mint event: tag 0xFE, token id (u8 length + bytes), amount, owner.
  const evs = (r.status.trace ?? []).flatMap((t) => t.events ?? []);
  const mint = evs.find((e) => e.startsWith('fe'));
  if (mint) {
    const n = parseInt(mint.slice(2, 4), 16);
    const idHex = mint.slice(4, 4 + n * 2);
    rec.tokenIdHex = idHex;
    rec.tokenId = Number(BigInt('0x' + (Buffer.from(idHex, 'hex').reverse().toString('hex') || '0')));
  }
  rec.events = evs;
  save();
  console.log('register', r.status.outcome, r.url, 'token', rec.tokenIdHex, rec.tokenId);
}

if (step === 'card') {
  const uri = 'https://prafullj0shi.github.io/trustline/agent-card.json';
  const card = await mcp('build_agent_card', {
    name: 'trustline agent',
    description: 'A payment agent that can only spend through an owner-set policy contract on Concordium. '
      + `Limits (per-payment cap, daily cap, allowlist, expiry) are enforced on chain by ${policyRef}.`,
    agent_uri: uri,
    owner_account: a.owner,
    agent_wallet: a.agent,
    token_id: rec.tokenId,
    version: '0.1.0',
    skills: [{ id: 'pay-within-policy', name: 'Pay within policy', description: 'Pays allowlisted recipients through the trustline_policy contract; refuses anything outside the policy.', tags: ['payments', 'policy', 'concordium'] }],
    provider: { organization: 'Prafull Joshi', url: 'https://github.com/PrafullJ0shi/trustline' },
    documentation_url: 'https://github.com/PrafullJ0shi/trustline',
  });
  rec.cardBuild = { keys: Object.keys(card) };
  fs.writeFileSync('../deploy/agent-card.mcp.json', JSON.stringify(card, null, 2));
  console.log(Object.keys(card), JSON.stringify(card).slice(0, 400));
  save();
}

if (step === 'pin') {
  const bytes = fs.readFileSync('../docs/agent-card.json');
  const hash = createHash('sha256').update(bytes).digest('hex');
  const b = await mcp('build_set_agent_uri', {
    token_id: rec.tokenId, agent_uri: 'https://prafullj0shi.github.io/trustline/agent-card.json',
    metadata_hash_hex: hash, sender: a.owner,
  });
  const r = await update('owner', REGISTRY.cis8004, 'setAgentURI', Buffer.from(b.parameter_hex, 'hex'), 0n, BigInt(b.suggested_energy ?? 30000), 'CIS-8004');
  rec.pinTx = r.hash; rec.pinOutcome = r.status.outcome; rec.cardSha256 = hash;
  save();
  console.log('pin', r.status.outcome, r.url, hash);
}
