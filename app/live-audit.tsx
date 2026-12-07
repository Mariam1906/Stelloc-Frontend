"use client";
import { FormEvent, useState } from "react";
import { allocationAudit, type AuditEvent } from "./api-client";
import { validId } from "./validation";
export function LiveAudit() {
  const [allocationId, setAllocationId] = useState("");
  const [token, setToken] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [message, setMessage] = useState("Enter an allocation number to see its real Testnet record.");
  const [loading, setLoading] = useState(false);
  async function load(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!validId(allocationId) || !token.trim() || !organizationId.trim()) { setMessage("Enter a valid allocation number, organisation ID, and connection code."); return; }
    setLoading(true); setMessage("Getting the latest record…");
    try {
      const latest = await allocationAudit(allocationId, token, organizationId);
      setEvents(latest);
      setMessage(latest.length ? "Live Testnet record loaded." : "No indexed events for this allocation yet. Check again after a transaction is confirmed.");
    } catch(e) { setEvents(null); setMessage(e instanceof Error ? e.message : "Could not retrieve records. Try again."); }
    finally { setLoading(false); }
  }
  return <section className="live-audit" aria-labelledby="records-title"><p className="kicker">LIVE PAYMENT RECORDS</p><h2 id="records-title">Look up the real record.</h2><p>These are backend-indexed Testnet events, not fabricated examples. Your organisation connection code is kept only while this page is open.</p>
    <form onSubmit={load}><label>Allocation number<input inputMode="numeric" value={allocationId} onChange={e => setAllocationId(e.target.value)} aria-invalid={Boolean(allocationId && !validId(allocationId))} required /></label><label>Organisation ID<input value={organizationId} onChange={e => setOrganizationId(e.target.value)} required /></label><label>Organisation connection code<input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} required /></label><button disabled={loading}>{loading ? "Checking record…" : "Show live record"}</button></form>
    <p className="status-note" role="status" aria-live="polite">{message}</p>
    {events?.map((item,index) => <article className="audit-event" key={item.id ?? index}><strong>Ledger {item.ledger ?? "Pending index"}</strong><p>Transaction: {item.transactionHash ?? "Unavailable"}</p></article>)}
  </section>;
}
