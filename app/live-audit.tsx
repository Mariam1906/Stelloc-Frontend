"use client";

import { FormEvent, useState } from "react";
import { explorerLink } from "./receipts";
import { matchesRecipient, publicRecord, safeDate, type AuditEvent } from "./audit-utils";

const apiUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:3000";
function plainError(status: number) {
  if (status === 401 || status === 403) return "Records cannot be retrieved with these credentials.";
  if (status === 404) return "No accessible records were returned. Check your search details.";
  return "Records are temporarily unavailable. Reading records does not move money; retry when connected.";
}
export function LiveAudit() {
  const [lookupType, setLookupType] = useState<"allocations" | "payments">("allocations");
  const [lookupId, setLookupId] = useState("");
  const [token, setToken] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [recipient, setRecipient] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [message, setMessage] = useState("Search by allocation or payment number, then optionally narrow by recipient and date.");
  const [loading, setLoading] = useState(false);
  const visible = (events ?? []).filter((item) => matchesRecipient(item.payload, recipient) && (!from || safeDate(item.ledgerClosedAt) >= from) && (!to || safeDate(item.ledgerClosedAt) <= to));
  async function load(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!/^\d+$/.test(lookupId) || !token.trim() || !organizationId.trim()) {
      setMessage("Enter a numeric record ID, organisation ID and connection code."); return;
    }
    if (!navigator.onLine) { setMessage("Offline: filters and entered data are preserved. Search when connected."); return; }
    setLoading(true); setMessage("Loading verified indexed records…");
    try {
      const response = await fetch(`${apiUrl}/v1/audit/${lookupType}/${encodeURIComponent(lookupId)}`, {
        headers: { authorization: `Bearer ${token}`, "x-stelloc-organization-id": organizationId.trim() }, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(plainError(response.status));
      if (!Array.isArray(body.events)) throw new Error("The server returned an invalid record list. Try again.");
      setEvents(body.events);
      setMessage(body.events.length ? "Indexed Testnet events loaded. Recipient details remain masked because this API does not expose verified viewer roles." : "No indexed records found for this ID. Check the number or try again after indexing.");
    } catch (error) { setEvents(null); setMessage(error instanceof Error ? error.message : "Could not load records."); }
    finally { setLoading(false); setToken(""); }
  }
  function exportRecords() {
    const json = JSON.stringify({ network: "Stellar Testnet", searched: { lookupType, lookupId, recipientFilterUsed: !!recipient, from, to }, events: visible.map(publicRecord) }, null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `stelloc-${lookupType}-${lookupId}.json`; anchor.click(); URL.revokeObjectURL(url);
  }
  return <section className="live-audit" aria-labelledby="records-title">
    <p className="kicker">INDEXED TESTNET AUDIT</p><h2 id="records-title">Search your evidence.</h2>
    <p>Search one allocation or payment at a time using the authenticated backend. Recipient/date filters apply to those returned events; global cross-allocation search is not yet provided by the API.</p>
    <form onSubmit={load} aria-describedby="audit-status">
      <label>Record type<select value={lookupType} onChange={(event) => { setLookupType(event.target.value as "allocations" | "payments"); setEvents(null); }}><option value="allocations">Allocation history</option><option value="payments">Payment history</option></select></label>
      <label>{lookupType === "allocations" ? "Allocation" : "Payment"} number<input inputMode="numeric" pattern="[0-9]+" value={lookupId} onChange={(event) => setLookupId(event.target.value)} placeholder="Example: 1" required /></label>
      <label>Organisation ID<input value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} placeholder="Your organisation ID" required /></label>
      <label>Organisation connection code<input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Provided by an administrator" required /></label>
      <button disabled={loading}>{loading ? "Getting records…" : "Search live records"}</button>
    </form>
    <p id="audit-status" className="status-note" role="status" aria-live="polite">{message}</p>
    {events !== null && <div className="filter-panel">
      <h3>Filter returned records</h3>
      <label>Recipient address<input value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="Search recipient in event payload" /></label>
      <label>From date<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label>To date<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <p role="status">{visible.length} matching event(s) out of {events.length} returned.</p>
      <button type="button" className="secondary" onClick={exportRecords} disabled={!visible.length}>Export masked JSON evidence</button>
      {!visible.length && <p className="status-note">No results match these filters. Try a wider date range or a different record number.</p>}
      {visible.map((item, index) => <article className="audit-event" key={item.eventId ?? `${item.transactionHash}-${index}`}>
        <strong>{item.eventType ?? "Vault event"} · Ledger {item.ledger ?? "unavailable"}</strong>
        <p>{item.ledgerClosedAt ? new Date(item.ledgerClosedAt).toLocaleString() : "Date unavailable"}</p>
        <p>Allocation: {item.allocationId ?? "—"} · Payment: {item.paymentId ?? "—"}</p>
        <p>Recipient and sensitive event payload: masked</p>
        {item.transactionHash && /^[a-f0-9]{64}$/i.test(item.transactionHash) ? <p>Evidence: <a href={explorerLink(item.transactionHash)} target="_blank" rel="noreferrer">{item.transactionHash}</a></p> : <p>Transaction hash unavailable.</p>}
      </article>)}
    </div>}
  </section>;
}
