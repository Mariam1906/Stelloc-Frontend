"use client";
import { useEffect, useState } from "react";
export function NetworkStatus() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  return !online ? <div className="offline-banner" role="status">Offline: entered information remains in this page. Reconnect before preparing, signing or refreshing. Do not assume a previously submitted transaction failed.</div> : null;
}
