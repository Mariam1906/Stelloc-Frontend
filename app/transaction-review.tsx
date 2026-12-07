"use client";
import { useState } from "react";
import { useLocale } from "./i18n";
import { Button, DetailList, Modal, Status } from "./ui";
export type ReviewItem = { label: string; value: string };
export function TransactionReview({ title, items, onConfirm, onCancel }: { title: string; items: ReviewItem[]; onConfirm(): Promise<void>; onCancel(): void }) {
  const { t } = useLocale();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function confirm() {
    if (busy || !checked) return;
    if (!navigator.onLine) { setError("You are offline. Your review is preserved. Reconnect before signing."); return; }
    setBusy(true); setError(undefined);
    try { await onConfirm(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t("reviewError")); }
    finally { setBusy(false); }
  }
  return <Modal title={title} onClose={() => { if (!busy) onCancel(); }}>
    <p className="kicker">{t("reviewEyebrow")}</p>
    <p>{t("reviewInfo")}</p>
    <DetailList items={items} />
    <label className="confirm-check"><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} /> {t("reviewCheck")}</label>
    <div className="review-actions"><Button variant="secondary" onClick={onCancel} disabled={busy}>{t("reviewBack")}</Button><Button onClick={confirm} disabled={!checked || busy} aria-busy={busy}>{busy ? t("reviewBusy") : t("reviewConfirm")}</Button></div>
    {error && <Status error>{error}</Status>}
  </Modal>;
}
