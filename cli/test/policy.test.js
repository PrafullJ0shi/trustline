import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, replay, micro, DAY_MS } from '../src/policy.js';

const policy = { agent: 'A', perPaymentCap: micro(5), dailyCap: micro(8), expiryMs: 10n * DAY_MS, allowlist: ['V'] };
const base = () => ({ policy, paused: false, day: 0n, spentToday: 0n, balance: micro(20) });
const now = Number(2n * DAY_MS + 1000n);
const req = (o) => ({ sender: 'A', to: 'V', amount: micro(1), purpose: 'x', ...o });

test('allowed payment', () => assert.equal(evaluate(base(), req({ amount: micro(5) }), now).ok, true));
test('rules in contract order', () => {
  assert.equal(evaluate(base(), req({ sender: 'S' }), now).reason, 'NotAgent');
  assert.equal(evaluate({ ...base(), paused: true }, req(), now).reason, 'Paused');
  assert.equal(evaluate(base(), req(), Number(10n * DAY_MS)).reason, 'Expired');
  assert.equal(evaluate(base(), req({ to: 'S' }), now).reason, 'RecipientNotAllowed');
  assert.equal(evaluate(base(), req({ amount: 0n }), now).reason, 'ZeroAmount');
  assert.equal(evaluate(base(), req({ amount: micro(6) }), now).reason, 'OverPaymentCap');
  assert.equal(evaluate({ ...base(), day: 2n, spentToday: micro(5) }, req({ amount: micro(4) }), now).reason, 'OverDailyCap');
  assert.equal(evaluate({ ...base(), balance: micro(0.5) }, req(), now).reason, 'InsufficientFunds');
  assert.equal(evaluate(base(), req({ purpose: 'x'.repeat(129) }), now).reason, 'PurposeTooLong');
});
test('daily total resets on a new UTC day', () => {
  const st = { ...base(), day: 1n, spentToday: micro(8) };
  assert.equal(evaluate(st, req({ amount: micro(5) }), now).ok, true);
});
test('replay rebuilds state from events', () => {
  const st = replay([
    { type: 'PolicySet', policy }, { type: 'Deposited', amount: micro(20) },
    { type: 'Paid', to: 'V', amount: micro(2), purpose: 'p', day: 2n, spentToday: micro(2), paymentNo: 1n },
    { type: 'PausedSet', paused: true },
  ]);
  assert.equal(st.balance, micro(18));
  assert.equal(st.spentToday, micro(2));
  assert.equal(st.paused, true);
});
test('testnet only', async () => {
  const { assertTestnet } = await import('../src/net.js');
  assert.throws(() => assertTestnet('mainnet'), /refuses/);
  assert.doesNotThrow(() => assertTestnet('testnet'));
});
