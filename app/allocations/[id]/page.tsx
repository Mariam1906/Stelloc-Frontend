"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getAllocationEvents, type AuditEvent } from "../../api-client";
import { validPositiveInteger } from "../../validation";

const statuses = [
  ["Insufficient balance", "The vault rejects payments that exceed the allocation’s actual balance."],
  ["Recipient not allowed", "A recipient must appear on the contract allowlist."],
  ["Payment limit exceeded", "An individual payment cannot exceed the locked per-payment limit."],
  ["Allocation expired", "Payments are rejected after the on-chain expiry ledger."],
  ["Approval missing", "Execution requires the required independent approval."],
];

export default function AllocationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [org, setOrg] = useState("");
  const [token, setToken] = useState("");
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setEvents(null); setError("");
    try {
      if (!validPositiveInteger(id)) throw new Error("Enter a valid allocation number.");
      const latest = await getAllocationEvents(id, { authorization: { organizationId: org, token } });
      setEvents(latest.sort((a, b) => Number(a.ledger) - Number(b.ledger)));
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load allocation."); }
    finally { setLoading(false); }
  }
  const rules = ["Purpose (contract-enforced)", "Funding account and token", "Current allocation balance", "Permitted recipients", "Per-payment limit", "Independent approver", "Expiry ledger"];
  return <section className="workspace-page"><div className="page-heading"><div><p className="kicker">ALLOCATION #{id}</p><h1>Allocation details and evidence</h1><p>Rules and balances must come from the vault, not locally inferred data. The current backend exposes audit events only.</p></div><div className="page-actions"><Link className="action-link" href={`/allocations/${encodeURIComponent(id)}/fund`}>Fund this allocation</Link><Link href="/payments">Request payment</Link></div></div>
    <div className="details-grid"><section className="detail-panel"><h2>Contract rule visibility</h2><dl className="rule-list">{rules.map((name) => <div key={name}><dt>{name}</dt><dd>Not exposed by the current backend read API</dd></div>)}</dl><p className="network-note">Purpose is currently a local interface label, not an enforceable contract rule. Don’t treat a prepared transaction or an audit event as proof of the current balance or restrictions.</p></section>
    <section className="detail-panel"><h2>Can this payment proceed?</h2><p><strong>Decision unavailable.</strong> The vault must validate the actual payment; this interface does not have a contract-backed preflight endpoint.</p><h3>Reasons the contract may block a payment</h3><dl className="rule-list">{statuses.map(([name, description]) => <div key={name}><dt>{name}</dt><dd>{description}</dd></div>)}</dl></section></div>
    <section className="detail-panel activity-panel"><h2>Chronological Testnet activity</h2><form onSubmit={load} className="compact-form"><label>Organisation ID<input value={org} onChange={(e) => setOrg(e.target.value)} required /></label><label>Connection code<input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} required /></label><button type="submit" disabled={loading}>{loading ? "Loading…" : "Load indexed events"}</button></form>
      {error && <p className="error-note" role="alert">{error}</p>}{loading && <p role="status">Loading indexed events…</p>}
      {events && events.length === 0 && <p className="empty-state">No indexed activity for this allocation. This does not establish whether it exists on-chain.</p>}
      {events?.map((item) => <article className="audit-event" key={item.eventId}><div className="card-top"><strong>{item.eventType}</strong><span>Ledger {item.ledger}</span></div><p>{item.ledgerClosedAt ? new Date(item.ledgerClosedAt).toLocaleString() : "Ledger date unavailable"}</p><p className="hash-line">Transaction: {item.transactionHash}</p>{/^[a-fA-F0-9]{64}$/.test(item.transactionHash) && <a href={`https://stellar.expert/explorer/testnet/tx/${item.transactionHash}`} target="_blank" rel="noopener noreferrer">Open Testnet transaction proof</a>}</article>)}
      <p className="form-help">Backend indexed audit events are evidence of recorded activity, not a complete current-state query. Approval and execution events are indexed by payment ID separately.</p>
    </section>
  </section>;
}
