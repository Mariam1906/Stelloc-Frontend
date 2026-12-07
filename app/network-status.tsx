"use client";
import { useSyncExternalStore } from "react";
const subscribe = (listener: () => void) => {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => { window.removeEventListener("online", listener); window.removeEventListener("offline", listener); };
};
const snapshot = () => navigator.onLine;
export function NetworkStatus() {
  const online = useSyncExternalStore(subscribe, snapshot, () => true);
  return !online ? <div className="offline-banner" role="status">Offline: entered information remains in this page. Reconnect before preparing, signing or refreshing. Do not assume a previously submitted transaction failed.</div> : null;
}
