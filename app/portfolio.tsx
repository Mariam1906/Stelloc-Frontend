"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { addShortcut, readShortcuts, REGISTRY_EVENT, REGISTRY_KEY, type AllocationShortcut } from "./allocation-registry";
import { getAllocationEvents, type AuditEvent } from "./api-client";
import { validPositiveInteger } from "./validation";

type PortfolioRow = { shortcut: AllocationShortcut; events: AuditEvent[] };
const subscribe = (listener: () => void) => {
  window.addEventListener("storage", listener);
  window.addEventListener(REGISTRY_EVENT, listener);
  return () => { window.removeEventListener("storage", listener); window.removeEventListener(REGISTRY_EVENT, listener); };
};
const snapshot = () => { try { return localStorage.getItem(REGISTRY_KEY) ?? "[]"; } catch { return "[]"; } };
const serverSnapshot = () => "[]";

export function Portfolio({ compact = false }: { compact?: boolean }) {
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const shortcuts = useMemo(() => { void raw; return readShortcuts(); }, [raw]);
  const [newId, setNewId] = useState("");
  const [org, setOrg] = useState("");
  const [token, setToken] = useState("");
  const [rows, setRows] = useState<PortfolioRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [purpose, setPurpose] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validPositiveInteger(newId.trim()) || !addShortcut(newId.trim())) return setNotice("Enter a positive numeric allocation ID to track.");
    setNewId(""); setRows(null); setNotice("Allocation ID added locally. Load live records to verify it.");
  }
  async function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shortcuts.length) return setNotice("Track an allocation ID before loading records.");
    if (!org.trim() || !token) return setNotice("Provide your organisation ID and access code to load the backend records.");
    setLoading(true); setRows(null); setNotice(undefined);
    try {
      const result = await Promise.all(shortcuts.map(async (shortcut) => {
        const events = await getAllocationEvents(shortcut.id, { authorization: { organizationId: org.trim(), token } });
        return { shortcut, events };
      }));
      setRows(result);
      setNotice(result.some((row) => row.events.length) ? "Live indexed events loaded. Values unavailable from the API are not estimated." : "No indexed events exist for the tracked IDs. Check your organisation and indexing status.");
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : "Could not load live allocation records."); }
    finally { setLoading(false); setToken(""); }
  }
  const filtered = (rows ?? []).filter((row) => {
    const state = row.events.some((event) => event.eventType === "AllocationCreated") ? "created" : "unverified";
    return (!purpose || row.shortcut.purpose.toLowerCase().includes(purpose.toLowerCase())) &&
      (!source || row.shortcut.fundingSource.toLowerCase().includes(source.toLowerCase())) &&
      (!status || state === status);
  });
  const indexed = (rows ?? []).reduce((count, row) => count + row.events.length, 0);
  return <section className="portfolio" aria-label="Allocation portfolio">
    <div className="metric-grid">
      <article><span>Protected funds</span><strong>Unavailable</strong><small>Backend balance endpoint required</small></article>
      <article><span>Spendable balance</span><strong>Unavailable</strong><small>No live vault balance API yet</small></article>
      <article><span>Pending payments</span><strong>Unavailable</strong><small>No portfolio payment-state API yet</small></article>
      <article><span>Indexed events</span><strong>{rows ? indexed : "—"}</strong><small>{rows ? "Live backend audit records" : "Load records to verify"}</small></article>
    </div>
    <div className="portfolio-tools">
      <form onSubmit={add} className="compact-form"><label>Track allocation ID<input inputMode="numeric" pattern="[0-9]+" placeholder="For example: 101" value={newId} onChange={(e) => setNewId(e.target.value)} required /></label><button type="submit">Add ID</button></form>
      <form onSubmit={load} className="compact-form"><label>Organisation ID<input value={org} onChange={(e) => setOrg(e.target.value)} required /></label><label>Connection code<input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} required /></label><button type="submit" disabled={loading}>{loading ? "Loading…" : "Load live records"}</button></form>
    </div>
    <p className="form-help">Only explicitly tracked IDs are queried. Purpose and funding-source labels are local notes; audit events come from the backend. Access codes remain in this page’s memory.</p>
    {notice && <p role="status" className="status-note">{notice}</p>}
    {shortcuts.length === 0 && <div className="empty-state"><h2>No tracked allocations yet</h2><p>Add an ID above or <Link href="/allocations/new">create an allocation</Link>. No demo accounts or sample balances are shown.</p></div>}
    {shortcuts.length > 0 && <div className="filter-bar"><label>Purpose (local note)<input value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Any purpose" /></label><label>Activity status<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All indexed states</option><option value="created">Created event indexed</option><option value="unverified">Not verified</option></select></label><label>Funding source (local note)<input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Any source" /></label></div>}
    {shortcuts.length > 0 && rows === null && !loading && <div className="empty-state">Load the live backend records to see portfolio activity. There are {shortcuts.length} locally tracked IDs.</div>}
    {loading && <p role="status" className="empty-state">Loading authenticated backend allocation events…</p>}
    {rows && filtered.length === 0 && <p className="empty-state">No allocations match these filters.</p>}
    {rows && <div className="allocation-cards">{filtered.map(({ shortcut, events }) => <article className="allocation-card" key={shortcut.id}>
      <div className="card-top"><strong>Allocation #{shortcut.id}</strong><span>{events.some((event) => event.eventType === "AllocationCreated") ? "Creation indexed" : "Unverified"}</span></div>
      <p>{shortcut.purpose || "No local purpose label"} · {shortcut.fundingSource || "No local funding-source label"}</p>
      <p><strong>{events.length}</strong> indexed event{events.length === 1 ? "" : "s"} · Last ledger: {events.length ? Math.max(...events.map((item) => Number(item.ledger) || 0)) : "Not available"}</p>
      <div className="card-links"><Link href={`/allocations/${encodeURIComponent(shortcut.id)}`}>View detail</Link><Link href={`/allocations/${encodeURIComponent(shortcut.id)}/fund`}>Fund allocation</Link></div>
    </article>)}</div>}
    {!compact && <p className="network-note">This frontend cannot verify current balances, expiry, pending approvals or contract rules from the existing backend. Those values must remain unavailable until real read endpoints are implemented.</p>}
  </section>;
}
