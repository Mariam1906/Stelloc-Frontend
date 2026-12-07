import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesRecipient, publicRecord, safeDate } from "../app/audit-utils.ts";
import { addNotification, listNotifications, markAllRead, notificationSnapshot, preferenceSnapshot, setNotificationRead, setPreference, subscribeNotifications } from "../app/notification-store.ts";

const values = new Map();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key)
}});
Object.defineProperty(globalThis, "window", { configurable: true, value: new EventTarget() });

test("recipient filtering handles nested payloads without exposing the payload", () => {
  assert.equal(matchesRecipient({ payment: { recipient: "GABC123" } }, "gabc"), true);
  assert.equal(matchesRecipient({ payment: [{ recipient: "GABC123" }] }, "missing"), false);
  assert.equal(matchesRecipient(null, "abc"), false);
  assert.equal(matchesRecipient(null, ""), true);
  const evidence = publicRecord({ eventId: "1", eventType: "PaymentRequested", payload: { recipient: "SECRET" }, transactionHash: "a".repeat(64) });
  assert.equal("payload" in evidence, false);
  assert.equal(evidence.transactionHash, "a".repeat(64));
});
test("date filter handles invalid dates safely", () => {
  assert.equal(safeDate("2026-12-07T15:00:00Z"), "2026-12-07");
  assert.equal(safeDate("invalid"), "");
  assert.equal(safeDate(undefined), "");
});
test("in-app notifications remain optional and preserve read state", () => {
  values.clear();
  setPreference(true);
  assert.equal(preferenceSnapshot(), true);
  let eventCount = 0;
  const stop = subscribeNotifications(() => eventCount++);
  addNotification({ type: "receipt", title: "Confirmed", detail: "Transaction confirmed", href: "#receipts" });
  const one = listNotifications();
  assert.equal(one.length, 1);
  assert.equal(one[0].read, false);
  assert.equal(one[0].href, "#receipts");
  assert.equal(notificationSnapshot().length, 1);
  setNotificationRead(one[0].id, true);
  assert.equal(listNotifications()[0].read, true);
  setNotificationRead(one[0].id, false);
  assert.equal(listNotifications()[0].read, false);
  markAllRead();
  assert.equal(listNotifications()[0].read, true);
  assert.equal(eventCount, 4);
  stop();
  setPreference(false);
  assert.equal(preferenceSnapshot(), false);
});
