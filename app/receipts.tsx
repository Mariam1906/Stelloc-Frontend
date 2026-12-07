"use client";

import { useState, useSyncExternalStore } from "react";
import { addNotification } from "./notification-store";
import { refreshTransactionStatus, type SubmissionResult } from "./wallet";

export type SavedReceipt = SubmissionResult & { id: string; action: string; createdAt: string };
const STORAGE_KEY = "stelloc-testnet-receipts-v1";
export function getReceipts(): SavedReceipt[] {
  if (typeof window === "undefined") return [];
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(data) ? data.filter((item): item is SavedReceipt => typeof item === "object" && item !== null && typeof item.transactionHash === "string") : [];
  } catch { return []; }
}
export function saveReceipt(result: SubmissionResult, action: string): SavedReceipt {
  const receipt: SavedReceipt = { ...result, id: crypto.randomUUID(), action, createdAt: new Date().toISOString() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([receipt, ...getReceipts().filter((previous) => previous.transactionHash !== result.transactionHash)].slice(0, 100)));
    window.dispatchEvent(new Event("stelloc-receipts-updated"));
  } catch { /* Storage is optional: show the current receipt even if blocked. */ }
  addNotification({ type: "receipt", title: result.confirmationState === "failed" ? "Testnet transaction failed" : "Testnet transaction submitted", detail: `${action}: ${result.confirmationState}. Check its chain receipt before taking further action.`, href: "#receipts" });
  return receipt;
}
export const explorerLink = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${encodeURIComponent(hash)}`;
export function ReceiptView({ receipt: initial }: { receipt: SavedReceipt }) {
  const [receipt, setReceipt] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    setBusy(true); setMessage("");
    try {
      const updated = await refreshTransactionStatus(receipt.transactionHash);
      if (updated.confirmationState !== receipt.confirmationState) addNotification({ type: "receipt", title: updated.confirmationState === "success" ? "Testnet transaction confirmed" : updated.confirmationState === "failed" ? "Testnet transaction failed" : "Testnet transaction pending", detail: `Updated status for ${receipt.action}.`, href: "#receipts" });
      setReceipt((old) => ({ ...old, ...updated }));
      try {
        const records = getReceipts().map((item) => item.transactionHash === updated.transactionHash ? { ...item, ...updated } : item);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
        window.dispatchEvent(new Event("stelloc-receipts-updated"));
      } catch { /* Keep the refreshed result visible. */ }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Status refresh unavailable. The result is not yet verified."); }
    finally { setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `stelloc-testnet-${receipt.transactionHash}.json`; anchor.click();
    URL.revokeObjectURL(url);
  }
  return <article className="audit-event receipt">
    <strong>{receipt.action} · {receipt.confirmationState === "success" ? "Confirmed" : receipt.confirmationState === "failed" ? "Failed on network" : "Submitted — awaiting confirmation"}</strong>
    <p>Created: {new Date(receipt.createdAt).toLocaleString()}</p>
    <p>Transaction hash: <code>{receipt.transactionHash}</code></p>
    <p>{receipt.confirmationState === "pending" ? "Submission is not proof of settlement. Refresh to check chain confirmation." : receipt.confirmationState === "failed" ? "The network did not confirm this operation as successful. Verify the chain record before attempting again." : "The backend reports successful confirmation; verify with Stellar Explorer."}</p>
    <div className="review-actions"><a href={explorerLink(receipt.transactionHash)} target="_blank" rel="noreferrer">View Stellar Testnet evidence</a><button type="button" className="secondary" onClick={refresh} disabled={busy}>{busy ? "Checking…" : "Refresh status"}</button><button type="button" className="secondary" onClick={download}>Export receipt</button></div>
    {message && <p role="status">{message}</p>}
  </article>;
}
const EMPTY_RECEIPTS: SavedReceipt[] = [];
let receiptsRaw: string | null = null;
let receiptSnapshot: SavedReceipt[] = EMPTY_RECEIPTS;
const subscribeReceipts = (listener: () => void) => {
  window.addEventListener("stelloc-receipts-updated", listener);
  return () => window.removeEventListener("stelloc-receipts-updated", listener);
};
const snapshotReceipts = () => {
  const raw = localStorage.getItem(STORAGE_KEY) ?? "[]";
  if (raw !== receiptsRaw) { receiptsRaw = raw; receiptSnapshot = getReceipts(); }
  return receiptSnapshot;
};
export function ReceiptsPanel() {
  const receipts = useSyncExternalStore(subscribeReceipts, snapshotReceipts, () => EMPTY_RECEIPTS);
  return <section id="receipts" aria-labelledby="receipts-title"><h3 id="receipts-title">Recent transaction receipts</h3>
    <p>Receipts are saved in this browser only. Pending transactions are not settled; clearing browser data removes this list.</p>
    {!receipts.length ? <p className="status-note">No transactions submitted from this browser yet.</p> : receipts.map((item) => <ReceiptView key={item.id} receipt={item} />)}
  </section>;
}
