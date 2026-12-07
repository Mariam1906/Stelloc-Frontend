/** Stellar StrKey account/contract verification and shared form rules.
 * Keep the payment and allocation validators aligned with the backend's
 * discriminated transaction request schema.
 */
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const maxU64 = BigInt("18446744073709551615");
const maxI128 = BigInt("170141183460469231731687303715884105727");

function decodeBase32(value: string): Uint8Array | undefined {
  let bits = 0, buffer = 0;
  const output: number[] = [];
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return undefined;
    buffer = (buffer << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((buffer >>> bits) & 255);
      buffer &= (1 << bits) - 1;
    }
  }
  if (bits !== 0 && buffer !== 0) return undefined;
  return Uint8Array.from(output);
}
function crc16Xmodem(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 32768) ? ((crc << 1) ^ 0x1021) & 65535 : (crc << 1) & 65535;
    }
  }
  return crc;
}
export function isStellarAddress(value: string, kind: "account" | "contract" = "account"): boolean {
  const expected = kind === "account" ? "G" : "C";
  if (!new RegExp("^" + expected + "[A-Z2-7]{55}$").test(value)) return false;
  const decoded = decodeBase32(value);
  if (!decoded || decoded.length !== 35) return false;
  if (decoded[0] !== (kind === "account" ? 48 : 16)) return false;
  return crc16Xmodem(decoded.subarray(0, 33)) === (decoded[33] | decoded[34] << 8);
}
export function validPositiveInteger(value: string, upperBound: bigint = maxU64): boolean {
  if (!/^[1-9][0-9]*$/.test(value)) return false;
  try { return BigInt(value) <= upperBound; } catch { return false; }
}
export type FieldErrors<T extends string> = Partial<Record<T, string>>;
export type PaymentFields = {
  allocationId: string;
  recipient: string;
  amount: string;
  referenceHex: string;
};
export function validatePayment(fields: PaymentFields): FieldErrors<keyof PaymentFields> {
  const errors: FieldErrors<keyof PaymentFields> = {};
  if (!validPositiveInteger(fields.allocationId)) errors.allocationId = "Enter a positive allocation number.";
  if (!isStellarAddress(fields.recipient.trim())) errors.recipient = "Enter a valid Stellar account address (G…) with a correct checksum.";
  if (!validPositiveInteger(fields.amount, maxI128)) errors.amount = "Enter a positive whole number of token base units.";
  if (!/^[0-9a-fA-F]{64}$/.test(fields.referenceHex.trim())) errors.referenceHex = "The evidence reference must be exactly 64 hexadecimal characters.";
  return errors;
}
export type AllocationFields = {
  allocationId: string; purpose: string; token: string; recipients: string;
  limit: string; approver: string; expiry: string;
};
export function validateAllocation(fields: AllocationFields, owner?: string, currentLedger?: number): FieldErrors<keyof AllocationFields> {
  const errors: FieldErrors<keyof AllocationFields> = {};
  if (!validPositiveInteger(fields.allocationId)) errors.allocationId = "Enter a positive allocation number.";
  if (!fields.purpose.trim()) errors.purpose = "Give the allocation a purpose.";
  if (!isStellarAddress(fields.token.trim(), "contract")) errors.token = "Enter a valid Stellar token contract address (C…).";
  const recipients = fields.recipients.split(",").map((recipient) => recipient.trim());
  if (recipients.some((recipient) => !isStellarAddress(recipient)) || new Set(recipients).size !== recipients.length)
    errors.recipients = "Provide unique, valid recipient account addresses, separated by commas.";
  if (!validPositiveInteger(fields.limit, maxI128)) errors.limit = "Enter a positive whole number within the contract's amount range.";
  if (!isStellarAddress(fields.approver.trim())) errors.approver = "Enter a valid independent approver account (G…).";
  else if (owner && fields.approver.trim() === owner) errors.approver = "The approver must use a different account from the owner.";
  if (!/^[1-9][0-9]*$/.test(fields.expiry) || Number(fields.expiry) > 4294967295)
    errors.expiry = "Enter a positive expiry ledger up to 4294967295.";
  else if (currentLedger !== undefined && Number(fields.expiry) <= currentLedger)
    errors.expiry = "The expiry ledger must be later than the current ledger.";
  return errors;
}
export function validatePaymentId(paymentId: string): string | undefined {
  return validPositiveInteger(paymentId) ? undefined : "Enter a positive payment number.";
}
export function validateDecisionNote(value: string): string | undefined {
  if (!value.trim()) return "Enter an approval reason or rejection note.";
  if (value.trim().length > 500) return "Keep the note within 500 characters.";
  return undefined;
}
