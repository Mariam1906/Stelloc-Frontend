import test from "node:test";
import assert from "node:assert/strict";
import { isAccount, isContract, isAddress, parseRecipients, validateAllocation, validatePayment, validAmount, validId, validReference, validateFunding, validatePaymentId, validateApproval, validUuid } from "../app/validation.ts";
function address(version) {
  const bytes = [version, ...Array.from({ length: 32 }, (_, i) => (i * 7 + 3) & 255)];
  let crc = 0;
  for (const byte of bytes) { crc ^= byte << 8; for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 65535 : (crc << 1) & 65535; }
  bytes.push(crc & 255, crc >> 8);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, buffer = 0, result = "";
  for (const b of bytes) { buffer = (buffer << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; result += alphabet[(buffer >> bits) & 31]; } }
  if (bits) result += alphabet[(buffer << (5 - bits)) & 31];
  return result;
}
const owner = address(48), another = address(48).replace(/.$/, "A"), contract = address(16);
// A second valid key: different payload and recomputed checksum.
function secondAccount() {
  const bytes = [48, ...Array.from({length:32},(_,i)=>(i*11+19)&255)]; let crc = 0;
  for(const b of bytes){crc^=b<<8;for(let i=0;i<8;i++)crc=crc&32768?((crc<<1)^0x1021)&65535:(crc<<1)&65535;}
  bytes.push(crc&255,crc>>8);
  let buffer=0,bits=0,out="";const abc="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  for(const b of bytes){buffer=(buffer<<8)|b;bits+=8;while(bits>=5){bits-=5;out+=abc[(buffer>>bits)&31];}}
  if(bits)out+=abc[(buffer<<(5-bits))&31]; return out;
}
const other = secondAccount();
const input = { allocationId:"1", name:"School", owner, approver:other, token:contract, recipients:owner, limit:"50", expiry:"500" };
test("stellar addresses require correct type and checksum", () => { assert.equal(isAccount(owner),true); assert.equal(isContract(contract),true); assert.equal(isAccount(contract),false); assert.equal(isAddress(contract),true); assert.equal(isAccount(another),false); assert.equal(isAccount(owner.slice(0,-1)+"0"),false); });
test("allocation validates approver, recipients, expiry and amounts", () => {
  assert.deepEqual(validateAllocation({ ...input, currentLedger:100 }),{});
  assert.ok(validateAllocation({...input, approver:owner}).approver);
  assert.ok(validateAllocation({...input, recipients:`${owner},${owner}`}).recipients);
  assert.ok(validateAllocation({...input, currentLedger:500}).expiry);
  assert.ok(validateAllocation({...input, token:owner}).token);
  assert.ok(validateAllocation({...input, limit:"0.1"}).limit);
});
test("payment rules block disallowed recipients, excessive amounts and expiry", () => {
  const rules={allocationId:"1",owner,approver:other,allowedRecipients:[owner],perPaymentLimit:"50",expiresAtLedger:500};
  const v={allocationId:"1",recipient:owner,amount:"50",referenceHex:"a".repeat(64),rules,currentLedger:100};
  assert.deepEqual(validatePayment(v),{});
  assert.ok(validatePayment({...v,recipient:other}).recipient);
  assert.ok(validatePayment({...v,amount:"51"}).amount);
  assert.ok(validatePayment({...v,currentLedger:500}).allocationId);
  assert.ok(validatePayment({...v,referenceHex:"not-hex"}).referenceHex);
});
test("unsigned integer and reference boundaries", () => {
  assert.equal(validAmount("0"),false); assert.equal(validAmount("-1"),false); assert.equal(validAmount("1.4"),false);
  assert.equal(validAmount("1"),true); assert.equal(validId("18446744073709551616"),false);
  assert.equal(validReference("a".repeat(64)),true); assert.equal(validReference("x".repeat(64)),false);
  assert.deepEqual(validateFunding({allocationId:"1",amount:"7"}),{});
  assert.ok(validatePaymentId("-1").paymentId); assert.equal(parseRecipients(` ${owner}, ${other} `).length,2);
});

test("independent approval validates distinct identities, contract and UUIDs", () => {
  const requesterMemberId = "00000000-0000-4000-8000-000000000001";
  const approverMemberId = "00000000-0000-4000-8000-000000000002";
  const v = { paymentId:"1", allocationId:"1", requester:owner, approver:other, reason:"Verified evidence", organizationId:requesterMemberId, vaultContractId:contract, requesterMemberId, approverMemberId };
  assert.equal(validUuid(v.organizationId),true);
  assert.deepEqual(validateApproval(v),{});
  assert.ok(validateApproval({...v,approver:owner}).approver);
  assert.ok(validateApproval({...v,approverMemberId:requesterMemberId}).approverMemberId);
  assert.ok(validateApproval({...v,vaultContractId:owner}).vaultContractId);
  assert.ok(validateApproval({...v,reason:""}).reason);
});
