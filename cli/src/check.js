// Counterparty check: given an agent's badge (CIS-2 token address) or owner account, answer
// three questions before dealing with the agent:
//   1. Is the badge valid (registry record active, card hash matches the chain)?
//   2. Which policy contract limits the agent, and was it created by the badge owner?
//   3. What are the limits right now, and how often has the contract refused the agent?
import { rest, mcp } from './registry.js';
import { ccdscan, contractUrl } from './net.js';
import { decodeEvent } from './codec.js';
import { replay, ccd } from './policy.js';

const EXT = 'https://github.com/PrafullJ0shi/trustline/blob/main/docs/EXTENSION.md';

export async function policyLog(index) {
  const page = async (field, sel, skip) => ccdscan(`{ contract(contractAddressIndex: ${index}, contractAddressSubIndex: 0) {
    creator { asString } snapshot { amount }
    ${field}(skip: ${skip}, take: 50) { totalCount items { transactionHash blockSlotTime ${sel} } } } }`);
  const evSel = 'event { __typename ... on ContractUpdated { receiveName eventsAsHex { nodes } } ... on ContractInitialized { eventsAsHex { nodes } } }';
  const rjSel = 'rejectedEvent { __typename ... on RejectedReceive { rejectReason receiveName messageAsHex } }';
  const all = { events: [], rejects: [] };
  let meta;
  for (const [field, sel, key] of [['contractEvents', evSel, 'events'], ['contractRejectEvents', rjSel, 'rejects']]) {
    for (let skip = 0; ; skip += 50) {
      const d = (await page(field, sel, skip)).contract;
      meta = { creator: d.creator.asString, balance: d.snapshot.amount };
      all[key].push(...d[field].items);
      if (skip + 50 >= d[field].totalCount) break;
    }
  }
  const items = all.events.slice().reverse(); // oldest first
  const decoded = items.flatMap((it) => (it.event.eventsAsHex?.nodes ?? []).map((h) => ({ ...decodeEvent(h), tx: it.transactionHash, at: it.blockSlotTime })));
  return { ...meta, decoded, rejects: all.rejects.slice().reverse() };
}

export async function check(id) {
  const badge = await rest(`/v1/check-badge/${id}`);
  const verdict = Array.isArray(badge?.results) ? badge.results[0] : badge;
  const out = { badge: id, badgeValid: verdict?.badge_valid ?? null, owner: verdict?.on_chain?.owner_account ?? null };
  const card = verdict?.agent_uri ? await (await fetch(verdict.agent_uri)).json() : null;
  const ext = card?.capabilities?.extensions?.find((e) => e.uri === EXT);
  if (!ext) { out.policy = 'none declared'; return out; }
  const index = Number(ext.params.policyContract.split(':').pop().split('.')[0]);
  const meta = verdict?.token_id != null ? await mcp('get_metadata', { token_id: verdict.token_id, key: 'trustlinePolicy' }).catch(() => null) : null;
  const log = await policyLog(index);
  const st = replay(log.decoded, 0n);
  out.policyContract = { index, url: contractUrl(index) };
  out.registryPointsToSameContract = meta?.value_text === ext.params.policyContract;
  out.policyCreatedByBadgeOwner = log.creator === out.owner;
  out.limits = st.policy && {
    agent: st.policy.agent,
    perPaymentCapCCD: ccd(st.policy.perPaymentCap),
    dailyCapCCD: ccd(st.policy.dailyCap),
    expires: new Date(Number(st.policy.expiryMs)).toISOString(),
    allowlist: st.policy.allowlist,
    paused: st.paused,
  };
  out.balanceCCD = ccd(log.balance);
  out.paymentsMade = log.decoded.filter((e) => e.type === 'Paid').length;
  out.callsRefusedOnChain = log.rejects.length;
  return out;
}
