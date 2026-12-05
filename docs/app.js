// Fills the attempts table from data/run-v1.json, then refreshes policy and counts live from
// the Concordium Agent Registry and CCDScan (both allow browser requests).
const CCDSCAN_API = 'https://api-ccdscan-fungy.testnet.concordium.com/api/graphql';
const BADGE = 'JyP9YNvJ2ZBoVtrc28XGZ';
const INDEX = 13262;
const tx = (h) => `https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=${h}`;
const short = (a) => `${a.slice(0, 8)}…${a.slice(-4)}`;
const ccd = (m) => (Number(m) / 1e6).toString();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function attempts() {
  const run = await (await fetch('data/run-v1.json')).json();
  const rows = run.log.map((e) => {
    const refused = e.outcome === 'reject';
    const req = e.action.replace(/(\d{6,})/, (m) => `${ccd(m)} CCD`);
    return `<tr class="${refused ? 'refused' : ''}"><td class="m">${e.row}</td><td>${e.signer}</td>
      <td>${esc(req)}${e.purpose ? `<br><span class="caption">${esc(e.purpose)}</span>` : ''}</td>
      <td class="m">${esc(e.predicted)}</td>
      <td class="m out">${refused ? `${e.code} ${e.reason}` : '<span class="ok">success</span>'}</td>
      <td class="m"><a href="${tx(e.tx)}">${e.tx.slice(0, 10)}…</a></td></tr>`;
  });
  document.getElementById('attempts').innerHTML = rows.join('');
  const p = run.pass;
  document.getElementById('a-sum').textContent =
    `The agent predicted the outcome correctly on ${p.predictions} preregistered attempts. Contract balance ${ccd(run.startedWith)} → ${ccd(run.endedWith)} CCD; vendor received ${ccd(run.vendorReceived)} CCD. All four preregistered pass lines met.`;
}

function u64(h, o) { let v = 0n; for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(parseInt(h.substr((o + i) * 2, 2), 16)); return v; }

async function live() {
  const el = document.getElementById('live');
  try {
    const badge = await (await fetch(`https://agent-registry-mcp.concordium.com/v1/check-badge/${BADGE}`)).json();
    const q = `{ contract(contractAddressIndex: ${INDEX}, contractAddressSubIndex: 0) { creator { asString } snapshot { amount }
      contractEvents(skip: 0, take: 50) { totalCount items { event { __typename ... on ContractUpdated { receiveName eventsAsHex { nodes } } } } }
      contractRejectEvents(skip: 0, take: 1) { totalCount } } }`;
    const d = (await (await fetch(CCDSCAN_API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) })).json()).data.contract;
    const evs = d.contractEvents.items.flatMap((i) => i.event.eventsAsHex?.nodes ?? []);
    const paid = evs.filter((h) => h.startsWith('01')).length;
    const latestPolicy = evs.find((h) => h.startsWith('00')); // items are newest first
    if (latestPolicy) {
      const cap = u64(latestPolicy, 33), day = u64(latestPolicy, 41), exp = u64(latestPolicy, 49);
      document.getElementById('p-cap').textContent = `${ccd(cap)} CCD`;
      document.getElementById('p-day').textContent = `${ccd(day)} CCD`;
      document.getElementById('p-exp').textContent = new Date(Number(exp)).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
      document.getElementById('p-src').textContent = 'Values read just now from the latest PolicySet event on chain (CCDScan testnet).';
    }
    document.getElementById('f-paid').textContent = paid;
    document.getElementById('f-ref').textContent = d.contractRejectEvents.totalCount;
    const owner = badge.on_chain?.owner_account ?? '';
    el.textContent =
`badge ${BADGE}  valid: ${badge.badge_valid}  status: ${badge.on_chain?.status}
owner account         ${owner}
card hash on chain    ${(badge.on_chain?.metadata_hash_hex ?? '').slice(0, 16)}…  matches served card: ${badge.checks?.hash_matches_on_chain}
policy contract       <${INDEX},0>  created by the badge owner: ${d.creator.asString === owner}
contract balance      ${ccd(d.snapshot.amount)} CCD
payments made         ${paid}
calls refused         ${d.contractRejectEvents.totalCount}`;
  } catch (e) {
    el.textContent = `Live read failed (${e.message}). The snapshot in docs/data/check-badge.json shows the same fields.`;
  }
}

attempts().then(live);
