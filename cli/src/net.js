// Network settings and a small wallet-proxy client. trustline runs on Concordium testnet only.
// The public gRPC port (20000) is not reachable from every network, so all chain access goes
// through the Concordium testnet wallet-proxy over HTTPS (port 443).

export const NETWORK = 'testnet';
export const WALLET_PROXY = 'https://wallet-proxy.testnet.concordium.com';
export const CCDSCAN = 'https://testnet.ccdscan.io';
export const TESTNET_GENESIS = '4221332d34e1694168c2a0c0b3fd0f27';
export const CAIP2 = `ccd:${TESTNET_GENESIS}`;
export const SECRETS_DIR = process.env.TRUSTLINE_SECRETS || '/workspace/secrets/trustline';

export function assertTestnet(name = process.env.TRUSTLINE_NETWORK || NETWORK) {
  if (name !== 'testnet') {
    throw new Error(`trustline refuses network "${name}". Only testnet is supported.`);
  }
}

async function wp(method, path, body, headers = {}) {
  assertTestnet();
  const res = await fetch(`${WALLET_PROXY}${path}`, { method, body, headers });
  const text = await res.text();
  if (!res.ok) throw new Error(`wallet-proxy ${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

export const proxy = {
  global: async () => (await wp('GET', '/v0/global')).value,
  ipInfo: () => wp('GET', '/v1/ip_info'),
  nonce: (addr) => wp('GET', `/v0/accNonce/${addr}`),
  balance: (addr) => wp('GET', `/v1/accBalance/${addr}`),
  status: (hash) => wp('GET', `/v0/submissionStatus/${hash}`),
  drop: (addr) => wp('PUT', `/v0/testnetGTUDrop/${addr}`),
  submitCredential: (json) =>
    wp('PUT', '/v0/submitCredential', JSON.stringify(json), { 'content-type': 'application/json' }),
  submitRaw: (bytes) =>
    wp('PUT', '/v0/submitRawTransaction', bytes, { 'content-type': 'application/octet-stream' }),
  accTransactions: (addr, q = '') => wp('GET', `/v3/accTransactions/${addr}${q}`),
};

export async function waitFinal(hash, { tries = 60, delayMs = 2000 } = {}) {
  for (let i = 0; i < tries; i++) {
    const s = await proxy.status(hash);
    if (s.status === 'finalized') return s;
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new Error(`transaction ${hash} not finalized in time`);
}

export const txUrl = (hash) => `${CCDSCAN}/?dcount=1&dentity=transaction&dhash=${hash}`;
export const accountUrl = (addr) => `${CCDSCAN}/?dcount=1&dentity=account&daddress=${addr}`;
export const contractUrl = (index, sub = 0) =>
  `${CCDSCAN}/?dcount=1&dentity=contract&dcontractAddressIndex=${index}&dcontractAddressSubIndex=${sub}`;

export const CCDSCAN_API = 'https://api-ccdscan-fungy.testnet.concordium.com/api/graphql';
export async function ccdscan(query) {
  const res = await fetch(CCDSCAN_API, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }),
  });
  const j = await res.json();
  if (j.errors) throw new Error(`ccdscan: ${j.errors[0].message}`);
  return j.data;
}

export async function contractSnapshot(index) {
  const d = await ccdscan(`{ contract(contractAddressIndex: ${index}, contractAddressSubIndex: 0) {
    creator { asString } snapshot { amount contractName moduleReference }
    contractEvents(skip: 0, take: 1) { totalCount } contractRejectEvents(skip: 0, take: 1) { totalCount } } }`);
  return d.contract;
}
