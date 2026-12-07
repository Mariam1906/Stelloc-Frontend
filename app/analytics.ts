/** v1 allowlist-only product events. Never send user-supplied payloads. */
export const ANALYTICS_STORAGE_KEY = "stelloc.analytics.v1";
export type ProductEvent = "help_opened" | "help_topic_viewed" | "wallet_connect_clicked" | "allocation_started" | "payment_started";
const endpoint = "/api/analytics";
export function analyticsConsent(): boolean {
  try { return typeof window !== "undefined" && window.localStorage.getItem(ANALYTICS_STORAGE_KEY) === "yes"; } catch { return false; }
}
export function setAnalyticsConsent(enabled: boolean): void {
  try { if (enabled) window.localStorage.setItem(ANALYTICS_STORAGE_KEY, "yes"); else window.localStorage.removeItem(ANALYTICS_STORAGE_KEY); } catch { /* Consent is off when storage is unavailable. */ }
}
export function trackProductEvent(event: ProductEvent): void {
  if (!analyticsConsent() || !["help_opened","help_topic_viewed","wallet_connect_clicked","allocation_started","payment_started"].includes(event)) return;
  // Strict minimal schema. Do not add addresses, XDR, payment identifiers, URLs, names, properties or user IDs.
  void fetch(endpoint, { method:"POST", credentials:"omit", cache:"no-store", keepalive:false, referrerPolicy:"no-referrer",
    headers:{"content-type":"application/json"}, body:JSON.stringify({schema:1,event}) }).catch(()=>{});
}
