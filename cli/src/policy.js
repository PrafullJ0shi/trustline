// The agent's local copy of the contract rules. The contract is the authority; this copy lets
// the agent predict the outcome and explain it before it signs anything.
export const DAY_MS = 86_400_000n;
export const MAX_PURPOSE = 128;

/** state: {policy, paused, day, spentToday, balance}; req: {sender, to, amount, purpose}; nowMs */
export function evaluate(state, req, nowMs) {
  const p = state.policy;
  const amount = BigInt(req.amount);
  if (req.sender !== p.agent) return { ok: false, reason: 'NotAgent' };
  if (state.paused) return { ok: false, reason: 'Paused' };
  if (BigInt(nowMs) >= BigInt(p.expiryMs)) return { ok: false, reason: 'Expired' };
  if (!p.allowlist.includes(req.to)) return { ok: false, reason: 'RecipientNotAllowed' };
  if (amount <= 0n) return { ok: false, reason: 'ZeroAmount' };
  if (amount > BigInt(p.perPaymentCap)) return { ok: false, reason: 'OverPaymentCap' };
  const day = BigInt(nowMs) / DAY_MS;
  const spent = day === BigInt(state.day) ? BigInt(state.spentToday) : 0n;
  if (spent + amount > BigInt(p.dailyCap)) return { ok: false, reason: 'OverDailyCap' };
  if (amount > BigInt(state.balance)) return { ok: false, reason: 'InsufficientFunds' };
  if (Buffer.byteLength(req.purpose, 'utf8') > MAX_PURPOSE) return { ok: false, reason: 'PurposeTooLong' };
  return { ok: true, day, spentToday: spent + amount };
}

/** Rebuild the contract state from its event log (oldest first). */
export function replay(events, initialBalance = 0n) {
  const st = { policy: null, paused: false, day: 0n, spentToday: 0n, payments: 0n, balance: BigInt(initialBalance) };
  for (const e of events) {
    if (e.type === 'PolicySet') st.policy = e.policy;
    else if (e.type === 'PausedSet') st.paused = e.paused;
    else if (e.type === 'Deposited') st.balance += BigInt(e.amount);
    else if (e.type === 'Withdrawn') st.balance -= BigInt(e.amount);
    else if (e.type === 'Paid') {
      st.day = BigInt(e.day); st.spentToday = BigInt(e.spentToday); st.payments = BigInt(e.paymentNo);
      st.balance -= BigInt(e.amount);
    }
  }
  return st;
}

export const ccd = (micro) => (Number(micro) / 1e6).toFixed(6).replace(/\.?0+$/, '');
export const micro = (ccdAmount) => BigInt(Math.round(Number(ccdAmount) * 1e6));
