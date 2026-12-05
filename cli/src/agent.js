// The agent. It proposes payments, predicts the contract's answer from its local copy of the
// rules, and can only move money by calling the policy contract's `pay` entrypoint.
import { update, summarize } from './chain.js';
import { encodePay, encodePolicy, encodeBool } from './codec.js';
import { evaluate, replay } from './policy.js';
import { accounts } from './keys.js';

export class Agent {
  constructor(contractIndex, events, initialBalance = 0n) {
    this.index = contractIndex;
    this.state = replay(events, initialBalance);
    this.log = [];
  }

  apply(events) {
    const st = replay(events, 0n);
    if (st.policy) this.state.policy = st.policy;
    for (const e of events) {
      if (e.type === 'PausedSet') this.state.paused = e.paused;
      if (e.type === 'Paid') {
        this.state.day = e.day; this.state.spentToday = e.spentToday; this.state.payments = e.paymentNo;
        this.state.balance -= BigInt(e.amount);
      }
    }
  }

  /** Predict, then submit. `role` is who signs (normally 'agent'). */
  async pay(row, role, to, amount, purpose) {
    const a = accounts();
    const req = { sender: a[role], to: a[to] ?? to, amount, purpose };
    const prediction = evaluate(this.state, req, Date.now());
    const r = await update(role, this.index, 'pay', encodePay(req));
    return this.record(row, role, `pay ${to} ${amount}`, purpose, prediction, r);
  }

  async ownerCall(row, role, entry, paramBytes, label) {
    const r = await update(role, this.index, entry, paramBytes);
    const predicted = role === 'owner' ? { ok: true } : { ok: false, reason: 'NotOwner' };
    return this.record(row, role, label, '', predicted, r);
  }

  record(row, role, action, purpose, prediction, r) {
    const s = summarize(r.status);
    if (s.events) this.apply(s.events);
    const entry = {
      row, signer: role, action, purpose,
      predicted: prediction.ok ? 'success' : prediction.reason,
      outcome: s.outcome, reason: s.reason ?? null, code: s.code ?? null, rejectRaw: s.rejectReason ?? null,
      events: s.events ?? [], cost: s.cost, tx: r.hash, url: r.url, at: new Date().toISOString(),
    };
    entry.match = prediction.ok ? s.outcome === 'success' : s.reason === prediction.reason;
    this.log.push(entry);
    return entry;
  }
}

export { encodePolicy, encodeBool };
