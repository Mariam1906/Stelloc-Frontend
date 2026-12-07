export type AuditEvent = {
  eventId?: string; ledger?: number; ledgerClosedAt?: string; transactionHash?: string;
  eventType?: string; allocationId?: string; paymentId?: string; payload?: unknown;
};
export function matchesRecipient(payload: unknown, recipient: string): boolean {
  if (!recipient) return true;
  if (payload === null || payload === undefined) return false;
  if (typeof payload === "string") return payload.toLowerCase().includes(recipient.toLowerCase());
  if (Array.isArray(payload)) return payload.some((item) => matchesRecipient(item, recipient));
  if (typeof payload === "object") return Object.values(payload as Record<string, unknown>).some((item) => matchesRecipient(item, recipient));
  return false;
}
export function safeDate(value?: string): string {
  if (!value) return "";
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? "" : new Date(parsed).toISOString().slice(0, 10);
}
export function publicRecord(record: AuditEvent) {
  return { eventId: record.eventId, eventType: record.eventType, allocationId: record.allocationId, paymentId: record.paymentId, ledger: record.ledger, ledgerClosedAt: record.ledgerClosedAt, transactionHash: record.transactionHash };
}
