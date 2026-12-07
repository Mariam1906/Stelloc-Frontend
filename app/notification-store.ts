"use client";
export type NotificationType = "receipt" | "role" | "audit" | "reconciliation";
export type StellocNotification = { id: string; type: NotificationType; title: string; detail: string; href: string; createdAt: string; read: boolean };
export const NOTIFICATIONS_KEY = "stelloc-local-notifications-v1";
export const EMPTY_NOTIFICATIONS: StellocNotification[] = [];
let lastRaw: string | null = null;
let lastItems: StellocNotification[] = EMPTY_NOTIFICATIONS;
export function notificationSnapshot(): StellocNotification[] {
  const raw = localStorage.getItem(NOTIFICATIONS_KEY) ?? "[]";
  if (raw !== lastRaw) { lastRaw = raw; lastItems = listNotifications(); }
  return lastItems;
}
export function subscribeNotifications(listener: () => void) {
  window.addEventListener("stelloc-notifications-updated", listener);
  return () => window.removeEventListener("stelloc-notifications-updated", listener);
}
export function listNotifications(): StellocNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is StellocNotification => !!item && typeof item === "object" && typeof item.id === "string") : [];
  } catch { return []; }
}
function store(items: StellocNotification[]) {
  try { localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(items.slice(0, 100))); window.dispatchEvent(new Event("stelloc-notifications-updated")); }
  catch { /* Users may block local browser storage. */ }
}
export function addNotification(input: Pick<StellocNotification, "type" | "title" | "detail" | "href">) {
  const item: StellocNotification = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString(), read: false };
  store([item, ...listNotifications()]);
}
export function setNotificationRead(id: string, read: boolean) { store(listNotifications().map((item) => item.id === id ? { ...item, read } : item)); }
export function markAllRead() { store(listNotifications().map((item) => ({ ...item, read: true }))); }

export const subscribePreference = (listener: () => void) => {
  window.addEventListener("stelloc-preference-updated", listener);
  return () => window.removeEventListener("stelloc-preference-updated", listener);
};
export const preferenceSnapshot = () => localStorage.getItem("stelloc-in-app-opt-in-v1") === "yes";
export function setPreference(value: boolean) {
  try { localStorage.setItem("stelloc-in-app-opt-in-v1", value ? "yes" : "no"); }
  catch { /* Private browsing may disable persistence. */ }
  window.dispatchEvent(new Event("stelloc-preference-updated"));
}
