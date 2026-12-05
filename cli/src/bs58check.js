// Minimal base58check (Bitcoin alphabet, double SHA-256 checksum), as used by Concordium addresses.
import { createHash } from 'node:crypto';
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const sha = (b) => createHash('sha256').update(b).digest();

function encode58(buf) {
  let n = BigInt('0x' + (buf.length ? buf.toString('hex') : '0'));
  let out = '';
  while (n > 0n) { out = ALPHABET[Number(n % 58n)] + out; n /= 58n; }
  for (const byte of buf) { if (byte === 0) out = '1' + out; else break; }
  return out;
}
function decode58(s) {
  let n = 0n;
  for (const c of s) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw new Error('invalid base58 character');
    n = n * 58n + BigInt(i);
  }
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  const lead = s.match(/^1*/)[0].length;
  return Buffer.concat([Buffer.alloc(lead), Buffer.from(n === 0n ? '' : hex, 'hex')]);
}
export default {
  encode(payload) { return encode58(Buffer.concat([payload, sha(sha(payload)).subarray(0, 4)])); },
  decode(s) {
    const raw = decode58(s);
    const body = raw.subarray(0, -4);
    if (!sha(sha(body)).subarray(0, 4).equals(raw.subarray(-4))) throw new Error('bad checksum');
    return body;
  },
};
