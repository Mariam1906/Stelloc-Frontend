/** Browser-only convenience records; never evidence of a confirmed chain event. */
import type { SubmissionResult } from "./api-client";
export const RECORD_KEY = "stelloc:payment-records:v1";
export type PaymentRecord = {
  paymentId?: string;
  allocationId?: string;
  recipient?: string;
  amount?: string;
  referenceHex?: string;
  requester?: string;
  approver?: string;
  decision?: "approved" | "rejected";
  note?: string;
  noteUpdatedAt?: string;
  hash?: string;
  confirmationState?: SubmissionResult["confirmationState"];
  status?: "submitted" | "rejected-local" | "confirmed" | "failed";
  updatedAt: string;
};
export function readPaymentRecords(): PaymentRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(RECORD_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((row): row is PaymentRecord =>
      row !== null && typeof row === "object" && typeof row.updatedAt === "string") : [];
  } catch { return []; }
}
export function rememberPaymentRecord(record: Omit<PaymentRecord, "updatedAt">): boolean {
  if (typeof window === "undefined") return false;
  try {
    const current = readPaymentRecords();
    const index = current.findIndex((row) => (record.paymentId && row.paymentId === record.paymentId) ||
      (record.hash && row.hash === record.hash));
    const merged: PaymentRecord = { ...(index >= 0 ? current[index] : {}), ...record, updatedAt: new Date().toISOString() };
    if (index >= 0) current.splice(index, 1);
    localStorage.setItem(RECORD_KEY, JSON.stringify([merged, ...current].slice(0, 100)));
    window.dispatchEvent(new Event("stelloc:payment-records-updated"));
    return true;
  } catch { return false; }
}
