import test from "node:test";
import assert from "node:assert/strict";
import { isStellarAddress, validPositiveInteger, validateAllocation, validatePayment, validatePaymentId, validateDecisionNote } from "../app/validation.ts";
import { prepareTransaction, getPaymentEvents, getTransactionStatus, ApiError, requestJson } from "../app/api-client.ts";

// Encode a Stellar StrKey from deterministic bytes. Test fixtures have valid checksums.
const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function stellarAddress(version, seed) {
  const bytes = Uint8Array.from([version, ...Array.from({ length: 32 }, (_, i) => (seed + i) % 256)]);
  let crc = 0;
  for (const b of bytes) { crc ^= b << 8; for (let i = 0; i < 8; i++) crc = crc & 32768 ? ((crc << 1) ^ 0x1021) & 65535 : (crc << 1) & 65535; }
  const full = [...bytes, crc & 255, crc >>> 8];
  let bits = 0, buffer = 0, encoded = "";
  for (const b of full) {
    buffer = (buffer << 8) | b; bits += 8;
    while (bits >= 5) { bits -= 5; encoded += chars[(buffer >>> bits) & 31]; buffer &= (1 << bits) - 1; }
  }
  if (bits) encoded += chars[(buffer << (5 - bits)) & 31];
  return encoded;
}
const owner = stellarAddress(48, 1);
const approver = stellarAddress(48, 2);
const recipient = stellarAddress(48, 3);
const token = stellarAddress(16, 4);
const referenceHex = "ab".repeat(32);
test("Stellar account and contract addresses require valid version and checksum", () => {
  assert.equal(isStellarAddress(owner), true);
  assert.equal(isStellarAddress(token, "contract"), true);
  assert.equal(isStellarAddress(token, "account"), false);
  assert.equal(isStellarAddress(owner.slice(0, -1) + (owner.endsWith("A") ? "B" : "A")), false);
  assert.equal(isStellarAddress("G".repeat(56)), false);
});
test("payment validation stops bad recipient, negative or fractional amounts and malformed references", () => {
  assert.deepEqual(validatePayment({ allocationId: "1", recipient, amount: "123", referenceHex }), {});
  const invalid = validatePayment({ allocationId: "0", recipient: owner.slice(0, -1) + "Q", amount: "1.5", referenceHex: "ref" });
  assert.ok(invalid.allocationId && invalid.recipient && invalid.amount && invalid.referenceHex);
  assert.equal(validPositiveInteger("0001"), false);
  assert.equal(validatePaymentId("-9") !== undefined, true);
  assert.equal(validateDecisionNote("   ") !== undefined, true);
  assert.equal(validateDecisionNote("good") , undefined);
});
test("allocation rules validate wallet roles, recipients, limits and ledger expiry", () => {
  const form = { allocationId: "50", purpose: "Grant", token, recipients: [owner,recipient].join(","), limit: "100", approver, expiry: "200" };
  assert.deepEqual(validateAllocation(form, owner, 199), {});
  assert.ok(validateAllocation({ ...form, approver: owner }, owner).approver);
  assert.ok(validateAllocation({ ...form, recipients: recipient + "," + recipient }, owner).recipients);
  assert.ok(validateAllocation({ ...form, limit: "0" }, owner).limit);
  assert.ok(validateAllocation({ ...form, expiry: "200" }, owner, 200).expiry);
  assert.ok(validateAllocation({ ...form, token: owner }, owner).token);
});
test("API validates prepared transaction action and schema at boundary", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (_, init) => {
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "omit");
    assert.equal(init.headers["content-type"], "application/json");
    return new Response(JSON.stringify({ action: "request-payment", contractId: token, transactionXdr: "AAAA" }), { status: 200 });
  };
  try {
    const request = { action: "request-payment", sourceAccount: owner, allocationId: "1", recipient, amount: "30", referenceHex };
    assert.equal((await prepareTransaction(request)).action, "request-payment");
    globalThis.fetch = async () => new Response(JSON.stringify({ action: "execute-payment", contractId: token, transactionXdr: "AAAA" }), { status: 200 });
    await assert.rejects(() => prepareTransaction(request), (error) => error instanceof ApiError && error.code === "ACTION_MISMATCH");
  } finally { globalThis.fetch = original; }
});
test("API never retries POSTs, surfaces contract policy failure and accepts valid audit events", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ error: { code: "RECIPIENT_NOT_ALLOWED", message: "Recipient is not permitted by contract rules." } }), { status: 422 });
  };
  try {
    await assert.rejects(() => prepareTransaction({ action: "request-payment", sourceAccount: owner, allocationId: "1", recipient, amount: "3", referenceHex }),
      (error) => error instanceof ApiError && error.code === "RECIPIENT_NOT_ALLOWED");
    assert.equal(calls, 1);
    globalThis.fetch = async () => new Response(JSON.stringify({ events: [{ eventId: "abc", eventType: "PaymentRequested", ledger: 100, ledgerClosedAt: "2026-12-06", transactionHash: "a".repeat(64), payload: { amount: "20" } }] }), { status: 200 });
    assert.equal((await getPaymentEvents("1")).length, 1);
    globalThis.fetch = async () => new Response(JSON.stringify({ events: [{}] }), { status: 200 });
    await assert.rejects(() => getPaymentEvents("1"), (error) => error instanceof ApiError && error.code === "INVALID_RESPONSE");
  } finally { globalThis.fetch = original; }
});
test("only safe GETs retry and receipt status schemas are validated", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return calls === 1
      ? new Response(JSON.stringify({ error: { message: "Unavailable" } }), { status: 503 })
      : new Response(JSON.stringify({ transactionHash: "b".repeat(64), confirmationState: "pending", submissionStatus: "PENDING" }), { status: 200 });
  };
  try {
    assert.equal((await getTransactionStatus("b".repeat(64))).confirmationState, "pending");
    assert.equal(calls, 2);
    await assert.rejects(() => requestJson("//wrong", "GET"), ApiError);
  } finally { globalThis.fetch = original; }
});
