import test from "node:test";
import assert from "node:assert/strict";
import { isStellarAddress, validPositiveInteger, validateAllocation, validatePayment, validatePaymentId, validateDecisionNote } from "../app/validation.ts";
import { prepareTransaction, getPaymentEvents, getTransactionStatus, ApiError, requestJson } from "../app/api-client.ts";
import { makeStellarAddress } from "./stellar-fixtures.mjs";

// Encode a Stellar StrKey from deterministic bytes. Test fixtures have valid checksums.
const owner = makeStellarAddress(48, 1);
const approver = makeStellarAddress(48, 2);
const recipient = makeStellarAddress(48, 3);
const token = makeStellarAddress(16, 4);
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
