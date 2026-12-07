/** Deterministic public test addresses; never use these as funded accounts. */
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function makeStellarAddress(version, seed) {
  const bytes = Uint8Array.from([version, ...Array.from({ length: 32 }, (_, i) => (seed + i) % 256)]);
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 32768 ? ((crc << 1) ^ 0x1021) & 65535 : (crc << 1) & 65535;
  }
  const full = [...bytes, crc & 255, crc >>> 8];
  let bits = 0, buffer = 0, encoded = "";
  for (const byte of full) {
    buffer = (buffer << 8) | byte; bits += 8;
    while (bits >= 5) { bits -= 5; encoded += alphabet[(buffer >>> bits) & 31]; buffer &= (1 << bits) - 1; }
  }
  if (bits) encoded += alphabet[(buffer << (5 - bits)) & 31];
  return encoded;
}
