"use client";
import { useState, type FormEvent } from "react";
import { useLocale } from "./i18n";
import { Button, Field, Status } from "./ui";
import { getAllocationEvents, type AuditEvent } from "./api-client";
import { validPositiveInteger } from "./validation";
export function LiveAudit() {
  const { t } = useLocale();
  const [allocationId, setAllocationId] = useState("");
  const [token, setToken] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [messageKey, setMessageKey] = useState<"auditInitial" | "auditRequired" | "auditFetching" | "auditLoaded" | "auditEmpty" | "auditFailed">("auditInitial");
  const [loading, setLoading] = useState(false);
  async function load(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (loading) return;
    if (!validPositiveInteger(allocationId) || !token.trim() || !organizationId.trim()) {
      setMessageKey("auditRequired"); return;
    }
    const submittedCode = token;
    setLoading(true); setMessageKey("auditFetching");
    try {
      const latest = await getAllocationEvents(allocationId, { authorization: { organizationId: organizationId.trim(), token: submittedCode } });
      setEvents(latest);
      setMessageKey(latest.length ? "auditLoaded" : "auditEmpty");
    } catch {
      setEvents(null);
      setMessageKey("auditFailed");
    } finally {
      setToken("");
      setLoading(false);
    }
  }
  return <section className="live-audit" aria-labelledby="records-title">
    <p className="kicker">{t("auditEyebrow")}</p><h2 id="records-title">{t("auditTitle")}</h2>
    <p>{t("auditIntro")}</p>
    <form onSubmit={load} aria-label={t("auditTitle")}>
      <Field label={t("auditId")}><input inputMode="numeric" pattern="[0-9]+" value={allocationId} onChange={(event) => setAllocationId(event.target.value)} placeholder={t("allocateIdHint")} required /></Field>
      <Field label={t("teamOrg")}><input value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} placeholder={t("teamOrgHint")} required /></Field>
      <Field label={t("auditCode")}><input type="password" autoComplete="off" name="audit-secret" value={token} onChange={(event) => setToken(event.target.value)} placeholder={t("teamCodeHint")} spellCheck={false} required /></Field>
      <Button type="submit" disabled={loading} aria-busy={loading}>{loading ? t("auditLoading") : t("auditShow")}</Button>
    </form>
    <Status id="audit-status" error={messageKey === "auditFailed" || messageKey === "auditRequired"}>{t(messageKey)}</Status>
    {events?.map((item, index) => <article className="audit-event" key={item.eventId ?? index}>
      <strong>{t("auditLedger")} {item.ledger ?? t("auditPending")}</strong>
      <p>{t("auditTransaction")}: <span>{item.transactionHash ?? t("auditPending")}</span></p>
    </article>)}
  </section>;
}
