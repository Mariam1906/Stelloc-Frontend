export type FieldErrors = Record<string, string>;
export type AllocationRules = { allocationId: string; allowedRecipients: string[]; perPaymentLimit: string; expiresAtLedger: number; approver: string; owner: string; };
const G = /^G[A-Z2-7]{55}$/;
const C = /^C[A-Z2-7]{55}$/;
function validStrkey(value: string, version: number): boolean {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  if (value.length !== 56) return false;
  const bytes: number[] = []; let buffer = 0, bits = 0;
  for (const char of value) { const i = alphabet.indexOf(char); if (i < 0) return false; buffer = (buffer << 5) | i; bits += 5; if (bits >= 8) { bits -= 8; bytes.push((buffer >> bits) & 255); } }
  if (bytes.length !== 35 || bytes[0] !== version) return false;
  let crc = 0;
  for (const byte of bytes.slice(0,33)) { crc ^= byte << 8; for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 65535 : (crc << 1) & 65535; }
  return bytes[33] === (crc & 255) && bytes[34] === (crc >> 8);
}
const U64MAX = (1n << 64n) - 1n;
const I128MAX = (1n << 127n) - 1n;
export const isAccount = (s: string) => G.test(s.trim()) && validStrkey(s.trim(), 48);
export const isContract = (s: string) => C.test(s.trim()) && validStrkey(s.trim(), 16);
export const isAddress = (s: string) => isAccount(s) || isContract(s);
export const validAmount = (s: string) => /^[1-9][0-9]*$/.test(s.trim()) && BigInt(s.trim()) <= I128MAX;
export const validId = (s: string) => /^[0-9]+$/.test(s.trim()) && BigInt(s.trim()) <= U64MAX;
export const validReference = (s: string) => /^[0-9a-f]{64}$/i.test(s.trim());
export const validRole = (s: string) => ["requester", "approver", "organization_admin"].includes(s);
export function parseRecipients(raw: string): string[] { return raw.split(",").map(s => s.trim()).filter(Boolean); }
export function validateAllocation(input: { allocationId: string; name: string; token: string; owner: string; approver: string; recipients: string; limit: string; expiry: string; currentLedger?: number }): FieldErrors {
  const errors: FieldErrors = {}; const rs = parseRecipients(input.recipients);
  if (!validId(input.allocationId)) errors.allocationId = "Enter a valid non-negative allocation ID.";
  if (!input.name.trim()) errors.name = "Give this allocation a name.";
  if (!isContract(input.token)) errors.token = "Enter a Stellar contract address beginning with C.";
  if (!isAccount(input.owner)) errors.owner = "Connect a valid Stellar account.";
  if (!isAccount(input.approver)) errors.approver = "Enter a valid Stellar account beginning with G.";
  else if (input.owner.trim() === input.approver.trim()) errors.approver = "The approver must be different from the owner.";
  if (!rs.length || rs.some(r => !isAddress(r)) || new Set(rs).size !== rs.length) errors.recipients = "Enter unique, valid Stellar G or C addresses separated by commas.";
  if (!validAmount(input.limit)) errors.limit = "Enter a positive integer token amount.";
  if (!/^[0-9]+$/.test(input.expiry) || Number(input.expiry) > 4294967295 || !Number.isSafeInteger(Number(input.expiry)) || Number(input.expiry) <= (input.currentLedger ?? 0)) errors.expiry = "Enter a future ledger number (maximum 4294967295).";
  return errors;
}
export function validatePayment(input: { allocationId: string; recipient: string; amount: string; referenceHex: string; rules?: AllocationRules; currentLedger?: number }): FieldErrors {
  const errors: FieldErrors = {};
  if (!validId(input.allocationId)) errors.allocationId = "Choose a valid allocation ID.";
  if (!isAddress(input.recipient)) errors.recipient = "Enter a valid Stellar account or contract recipient (G or C address).";
  if (!validAmount(input.amount)) errors.amount = "Enter a positive integer token amount.";
  if (!validReference(input.referenceHex)) errors.referenceHex = "Use a 64-character hexadecimal evidence reference.";
  if (input.rules) {
    if (input.rules.allocationId !== input.allocationId) errors.allocationId = "These rules belong to a different allocation.";
    if (isAddress(input.recipient) && !input.rules.allowedRecipients.includes(input.recipient)) errors.recipient = "This recipient is not permitted by the allocation.";
    if (validAmount(input.amount) && validAmount(input.rules.perPaymentLimit) && BigInt(input.amount) > BigInt(input.rules.perPaymentLimit)) errors.amount = "The amount exceeds this allocation's per-payment limit.";
    if (typeof input.currentLedger === "number" && input.rules.expiresAtLedger <= input.currentLedger) errors.allocationId = "This allocation has expired.";
  }
  return errors;
}
export function validateFunding(input: { allocationId: string; amount: string }): FieldErrors { const e: FieldErrors = {}; if (!validId(input.allocationId)) e.allocationId = "Enter a valid allocation ID."; if (!validAmount(input.amount)) e.amount = "Enter a positive whole token amount."; return e; }
export function validatePaymentId(s: string): FieldErrors { return validId(s) ? {} : { paymentId: "Enter a valid payment ID." }; }

export const validUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim());
export function validateApproval(input: { paymentId: string; allocationId: string; requester: string; approver: string; reason: string; organizationId: string; vaultContractId: string; requesterMemberId: string; approverMemberId: string }): FieldErrors {
  const errors: FieldErrors = { ...validatePaymentId(input.paymentId) };
  if (!validId(input.allocationId)) errors.allocationId = "Enter a valid allocation ID.";
  if (!isAccount(input.requester)) errors.requester = "Enter the requester's valid Stellar G account.";
  if (!isAccount(input.approver)) errors.approver = "Connect a valid Stellar approver wallet.";
  else if (input.requester === input.approver) errors.approver = "The approver must differ from the requester.";
  if (!input.reason.trim()) errors.reason = "Enter a reason for this decision.";
  if (!validUuid(input.organizationId)) errors.organizationId = "Enter a valid organisation UUID.";
  if (!isContract(input.vaultContractId)) errors.vaultContractId = "Enter a valid Stellar vault contract ID (C address).";
  if (!validUuid(input.requesterMemberId)) errors.requesterMemberId = "Enter a valid requester member UUID.";
  if (!validUuid(input.approverMemberId)) errors.approverMemberId = "Enter a valid approver member UUID.";
  else if (input.approverMemberId === input.requesterMemberId) errors.approverMemberId = "The approver member must differ from the requester member.";
  return errors;
}
