// Binary encoding for trustline_policy parameters and events (Concordium `Serial` format,
// little-endian). Kept by hand so it can be read and tested without the schema tooling.
import bs58check from './bs58check.js';

export const ERRORS = [
  'ParseParams', 'NotAgent', 'Paused', 'Expired', 'RecipientNotAllowed', 'OverPaymentCap',
  'OverDailyCap', 'InsufficientFunds', 'PurposeTooLong', 'NotOwner', 'InvalidPolicy',
  'TransferFailed', 'ZeroAmount', 'LogFull', 'LogMalformed',
];
/** Reject code (-1, -2, ...) to error name. */
export const errorName = (code) => ERRORS[-Number(code) - 1] ?? `Unknown(${code})`;

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
export const addrBytes = (base58) => {
  const raw = bs58check.decode(base58);
  if (raw.length !== 33 || raw[0] !== 1) throw new Error(`not an account address: ${base58}`);
  return Buffer.from(raw.subarray(1));
};
export const addrString = (bytes) => bs58check.encode(Buffer.concat([Buffer.from([1]), bytes]));
const str = (s) => { const b = Buffer.from(s, 'utf8'); return Buffer.concat([u32(b.length), b]); };

/** policy: {agent, perPaymentCap (microCCD), dailyCap (microCCD), expiryMs, allowlist[]} */
export function encodePolicy(p) {
  return Buffer.concat([
    addrBytes(p.agent), u64(p.perPaymentCap), u64(p.dailyCap), u64(p.expiryMs),
    u32(p.allowlist.length), ...p.allowlist.map(addrBytes),
  ]);
}

export function encodePay({ to, amount, purpose }) {
  return Buffer.concat([addrBytes(to), u64(amount), str(purpose)]);
}

export const encodeBool = (v) => Buffer.from([v ? 1 : 0]);
export const encodeAmount = (v) => u64(v);

class Reader {
  constructor(buf) { this.b = Buffer.from(buf); this.o = 0; }
  u8() { return this.b[this.o++]; }
  u32() { const v = this.b.readUInt32LE(this.o); this.o += 4; return v; }
  u64() { const v = this.b.readBigUInt64LE(this.o); this.o += 8; return v; }
  addr() { const v = addrString(this.b.subarray(this.o, this.o + 32)); this.o += 32; return v; }
  str() { const n = this.u32(); const v = this.b.subarray(this.o, this.o + n).toString('utf8'); this.o += n; return v; }
}

function readPolicy(r) {
  const agent = r.addr();
  const perPaymentCap = r.u64();
  const dailyCap = r.u64();
  const expiryMs = r.u64();
  const n = r.u32();
  const allowlist = Array.from({ length: n }, () => r.addr());
  return { agent, perPaymentCap, dailyCap, expiryMs, allowlist };
}

export function decodePolicy(buf) { return readPolicy(new Reader(buf)); }

/** Decode one contract event (hex or bytes). */
export function decodeEvent(hexOrBuf) {
  const r = new Reader(typeof hexOrBuf === 'string' ? Buffer.from(hexOrBuf, 'hex') : hexOrBuf);
  const tag = r.u8();
  switch (tag) {
    case 0: return { type: 'PolicySet', policy: readPolicy(r) };
    case 1: return {
      type: 'Paid', to: r.addr(), amount: r.u64(), purpose: r.str(), day: r.u64(),
      spentToday: r.u64(), paymentNo: r.u64(),
    };
    case 2: return { type: 'PausedSet', paused: r.u8() === 1 };
    case 3: return { type: 'Withdrawn', amount: r.u64() };
    case 4: return { type: 'Deposited', amount: r.u64() };
    default: throw new Error(`unknown event tag ${tag}`);
  }
}
