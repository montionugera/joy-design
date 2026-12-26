const HEX = '0123456789abcdef';

function randomBytes(len: number): Uint8Array {
  const bytes = new Uint8Array(len);
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < len; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

/**
 * Generates an RFC 9562 UUIDv7 string (lowercase canonical 8-4-4-4-12).
 */
export function generateUuidV7(nowMs: number = Date.now()): string {
  const bytes = randomBytes(16);
  const ts = Math.max(0, Math.floor(nowMs));

  // 48-bit big-endian Unix timestamp in milliseconds
  bytes[0] = Math.floor(ts / 1099511627776) & 255;
  bytes[1] = Math.floor(ts / 4294967296) & 255;
  bytes[2] = Math.floor(ts / 16777216) & 255;
  bytes[3] = Math.floor(ts / 65536) & 255;
  bytes[4] = Math.floor(ts / 256) & 255;
  bytes[5] = ts & 255;

  // Version 7 in high nibble of byte 6
  bytes[6] = (bytes[6] & 15) | 112;
  // Variant 10xx in high two bits of byte 8
  bytes[8] = (bytes[8] & 63) | 128;

  let out = '';
  for (let i = 0; i < 16; i++) {
    const b = bytes[i];
    out += HEX[(b >> 4) & 15] + HEX[b & 15];
    if (i === 3 || i === 5 || i === 7 || i === 9) {
      out += '-';
    }
  }
  return out;
}
