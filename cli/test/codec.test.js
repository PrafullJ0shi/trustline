import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodePolicy, decodePolicy, encodePay, decodeEvent, errorName, addrBytes, addrString } from '../src/codec.js';

const AGENT = '4UrFWy4p23AmsRgpmnXRDf2LKz2RWFqXNFjqWgDwrfu7quTkRi';
const VENDOR = '4JZsRMuZx3JrLmLWfDckfcybv8XP495yRfLv5PyDvxG1t5m1jr';

test('account address round-trips through 32 raw bytes', () => {
  assert.equal(addrString(addrBytes(AGENT)), AGENT);
  assert.equal(addrBytes(AGENT).length, 32);
});

test('policy encodes and decodes', () => {
  const p = { agent: AGENT, perPaymentCap: 5_000_000n, dailyCap: 8_000_000n, expiryMs: 1801353600000n, allowlist: [VENDOR] };
  const b = encodePolicy(p);
  assert.equal(b.length, 32 + 8 + 8 + 8 + 4 + 32);
  assert.deepEqual(decodePolicy(b), p);
});

test('pay parameter layout: address, u64 amount, length-prefixed purpose', () => {
  const b = encodePay({ to: VENDOR, amount: 2_000_000n, purpose: 'abc' });
  assert.equal(b.length, 32 + 8 + 4 + 3);
  assert.equal(b.readBigUInt64LE(32), 2_000_000n);
  assert.equal(b.readUInt32LE(40), 3);
});

test('Paid event decodes', () => {
  const purpose = Buffer.from('data');
  const u64 = (n) => { const x = Buffer.alloc(8); x.writeBigUInt64LE(n); return x; };
  const len = Buffer.alloc(4); len.writeUInt32LE(purpose.length);
  const ev = Buffer.concat([Buffer.from([1]), addrBytes(VENDOR), u64(2_000_000n), len, purpose, u64(20427n), u64(2_000_000n), u64(1n)]);
  const e = decodeEvent(ev.toString('hex'));
  assert.equal(e.type, 'Paid');
  assert.equal(e.to, VENDOR);
  assert.equal(e.purpose, 'data');
  assert.equal(e.paymentNo, 1n);
});

test('reject codes map to names in declaration order', () => {
  assert.equal(errorName(-2), 'NotAgent');
  assert.equal(errorName(-5), 'RecipientNotAllowed');
  assert.equal(errorName(-7), 'OverDailyCap');
  assert.equal(errorName(-10), 'NotOwner');
});
