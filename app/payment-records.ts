"use client";
import type { AllocationRules } from "./validation";
const RULES = "stelloc:testnet:allocation-rules:v1";
const RECEIPTS = "stelloc:testnet:payment-receipts:v1";
export type PaymentReceipt = { hash: string; action: "request-payment" | "approve-payment" | "execute-payment"; paymentId?: string; allocationId?: string; requester: string; approver?: string; recipient?: string; amount?: string; note?: string; state: "pending" | "success" | "failed"; createdAt: string };
function read<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try { const data: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(data) ? data as T[] : []; } catch { return []; }
}
function save<T>(key: string, items: T[]) {
  if (typeof window !== "undefined") try { localStorage.setItem(key, JSON.stringify(items.slice(0, 100))); } catch { /* storage unavailable */ }
}
export function listRules(): AllocationRules[] { return read<AllocationRules>(RULES); }
export function saveRules(rule: AllocationRules) { save(RULES, [rule, ...listRules().filter(r => r.allocationId !== rule.allocationId)]); }
export function findRules(id: string) { return listRules().find(r => r.allocationId === id); }
export function listReceipts(): PaymentReceipt[] { return read<PaymentReceipt>(RECEIPTS); }
export function recordReceipt(receipt: PaymentReceipt) { save(RECEIPTS, [receipt, ...listReceipts().filter(r => r.hash !== receipt.hash)]); }
export function updateReceiptState(hash: string, state: PaymentReceipt["state"]) { save(RECEIPTS, listReceipts().map(r => r.hash === hash ? { ...r, state } : r)); }

const DECISIONS = "stelloc:testnet:approval-decisions:v1";
export type DecisionRecord = { paymentId: string; requester: string; approver: string; decision: "approved" | "rejected"; reason: string; timestamp: string; transactionHash?: string; scope: "browser-local" };
export function listDecisions(): DecisionRecord[] { return read<DecisionRecord>(DECISIONS); }
export function recordDecision(record: DecisionRecord) { save(DECISIONS, [record, ...listDecisions()]); }

const ALLOCATIONS = "stelloc:testnet:pending-allocations:v1";
export type PendingAllocation = { hash: string; allocationId: string; owner: string; approver: string; allowedRecipients: string[]; perPaymentLimit: string; expiresAtLedger: number };
export function listPendingAllocations(): PendingAllocation[] { return read<PendingAllocation>(ALLOCATIONS); }
export function recordPendingAllocation(record: PendingAllocation) { save(ALLOCATIONS, [record, ...listPendingAllocations().filter(r => r.hash !== record.hash)]); }
export function clearPendingAllocation(hash: string) { save(ALLOCATIONS, listPendingAllocations().filter(r => r.hash !== hash)); }
