"use client";

import { FormEvent, useState } from "react";
import { addNotification } from "./notification-store";
const apiUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:3000";
type Role = "requester" | "approver" | "organization_admin" | "allocation_owner" | "auditor";
type LocalAction = { date: string; action: string; target: string };
export function OrganizationAdmin() {
  const [token, setToken] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [name, setName] = useState("");
  const [stellarAddress, setStellarAddress] = useState("");
  const [role, setRole] = useState<Role>("approver");
  const [existingMemberId, setExistingMemberId] = useState("");
  const [authorityMemberId, setAuthorityMemberId] = useState("");
  const [vaultContractId, setVaultContractId] = useState("");
  const [allocationId, setAllocationId] = useState("");
  const [authorityId, setAuthorityId] = useState("");
  const [message, setMessage] = useState("Admin operations require verified backend permission; entering a code alone does not grant access.");
  const [saving, setSaving] = useState(false);
  const [denied, setDenied] = useState(false);
  const [actions, setActions] = useState<LocalAction[]>([]);

  async function request(path: string, method: "POST" | "DELETE", body?: object) {
    if (!navigator.onLine) throw new Error("Offline: no change was sent. Your entries are preserved.");
    const response = await fetch(`${apiUrl}${path}`, {
      method, headers: { ...(body ? { "content-type": "application/json" } : {}), authorization: `Bearer ${token}`, "x-stelloc-organization-id": organizationId },
      ...(body ? { body: JSON.stringify(body) } : {}), credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
    });
    const json = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) { setDenied(true); throw new Error("Backend denied this privileged action. Administrator access is required; no change was authorised."); }
      throw new Error("The backend could not authorise or complete this change.");
    }
    setDenied(false);
    return json;
  }
  async function run(action: () => Promise<{ label: string; target: string }>) {
    if (!token.trim() || !organizationId.trim()) return setMessage("Provide the organisation ID and administrator connection code.");
    setSaving(true); setMessage("Saving securely…");
    try {
      const result = await action();
      setMessage(`${result.label} completed by the backend. Its server-side administration audit is authoritative.`);
      setActions((old) => [{ date: new Date().toLocaleString(), action: result.label, target: result.target }, ...old]);
      addNotification({ type: "role", title: "Organisation permission changed", detail: `${result.label}: ${result.target}`, href: "/team" });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not complete this action."); }
    finally { setSaving(false); setToken(""); }
  }
  function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(`Add ${name} as ${role}? This creates an organisation member and may grant privileged access.`)) return;
    void run(async () => {
      const id = crypto.randomUUID();
      await request("/v1/organization/members", "POST", { id, displayName: name, stellarAddress });
      try { await request("/v1/organization/roles", "POST", { memberId: id, role }); }
      catch (error) { setExistingMemberId(id); throw new Error(`Member created (ID ${id}) but role assignment failed. Use the existing-member field below. ${error instanceof Error ? error.message : ""}`); }
      setName(""); setStellarAddress(""); setExistingMemberId(id);
      return { label: "Member added and role assigned", target: id };
    });
  }
  function grantRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(`Grant ${role} to member ${existingMemberId}? This changes who can act for your organisation.`)) return;
    void run(async () => { await request("/v1/organization/roles", "POST", { memberId: existingMemberId, role }); return { label: `Role ${role} granted`, target: existingMemberId }; });
  }
  function createAuthority(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(`Permit member ${authorityMemberId} to approve allocation #${allocationId} on vault ${vaultContractId}? This grants allocation-scoped approval authority.`)) return;
    void run(async () => { await request("/v1/organization/approval-authorities", "POST", { memberId: authorityMemberId, vaultContractId, allocationId }); return { label: "Independent approver authority added", target: authorityMemberId }; });
  }
  function revoke(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!window.confirm(`Revoke approval authority ${authorityId}? This prevents future approval using that authority and is not automatically reversible.`)) return;
    void run(async () => { await request(`/v1/organization/approval-authorities/${encodeURIComponent(authorityId)}`, "DELETE"); setAuthorityId(""); return { label: "Approval authority revoked", target: authorityId }; });
  }
  return <section className="onboard" aria-labelledby="onboard-title">
    <p className="kicker">ORGANISATION ADMINISTRATION</p><h2 id="onboard-title">Give each person one clear job.</h2>
    <p>Members can request or approve funds according to backend roles and independent contract controls. The server, not this form, authorises administrator actions.</p>
    <div className="filter-panel"><label>Organisation ID<input value={organizationId} onChange={(e) => { setOrganizationId(e.target.value); setDenied(false); }} placeholder="Organisation UUID" /></label>
      <label>Administrator connection code<input type="password" autoComplete="off" value={token} onChange={(e) => { setToken(e.target.value); setDenied(false); }} placeholder="Provided securely by your administrator" /></label>
      {denied && <p className="error-note" role="alert">Administrator access denied by backend. Privileged operations remain unavailable until valid credentials are supplied.</p>}
      <p role="status">{message}</p>
    </div>
    <form onSubmit={addMember}><h3>Add an organisation member</h3><p className="form-help">Creates a member directly; this API does not send invitations. Adding someone with administrative privileges can grant access to sensitive treasury operations.</p>
      <label>Person’s name<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <label>Stellar wallet address<input value={stellarAddress} onChange={(e) => setStellarAddress(e.target.value)} required /></label>
      <label>Role<select value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="approver">Approver</option><option value="requester">Requester</option><option value="allocation_owner">Allocation owner</option><option value="auditor">Auditor</option><option value="organization_admin">Organisation administrator</option></select></label>
      <button disabled={saving || denied}>{saving ? "Saving…" : "Create member and assign role"}</button>
    </form>
    <form onSubmit={grantRole}><h3>Grant an existing member another role</h3><p className="form-help">Requires the exact member UUID. Roles are additive; the backend does not provide a role-removal endpoint yet.</p>
      <label>Existing member UUID<input value={existingMemberId} onChange={(e) => setExistingMemberId(e.target.value)} required /></label>
      <label>Additional role<select value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="approver">Approver</option><option value="requester">Requester</option><option value="allocation_owner">Allocation owner</option><option value="auditor">Auditor</option><option value="organization_admin">Organisation administrator</option></select></label>
      <button disabled={saving || denied}>Review and grant selected role</button>
    </form>
    <form onSubmit={createAuthority}><h3>Assign an independent approver</h3><p className="form-help">The selected member must be different from the requester. The backend also validates permissions.</p>
      <label>Approver member UUID<input value={authorityMemberId} onChange={(e) => setAuthorityMemberId(e.target.value)} required /></label>
      <label>Vault contract ID<input value={vaultContractId} onChange={(e) => setVaultContractId(e.target.value)} required /></label>
      <label>Allocation ID<input inputMode="numeric" pattern="[0-9]+" value={allocationId} onChange={(e) => setAllocationId(e.target.value)} required /></label>
      <button disabled={saving || denied}>Review and grant allocation approval</button>
    </form>
    <form onSubmit={revoke}><h3>Revoke an approval authority</h3><p className="form-help">Requires an existing approval-authority UUID supplied by your administrator. Revocation is recorded in the backend administration audit.</p>
      <label>Approval authority UUID<input value={authorityId} onChange={(e) => setAuthorityId(e.target.value)} required /></label>
      <button disabled={saving || denied}>Review and revoke authority</button>
    </form>
    <div className="filter-panel"><h3>Changes in this session</h3><p>For a complete member directory and durable audit-history search, the backend needs dedicated read endpoints. This list only shows successful changes made during this page session.</p>
      {!actions.length ? <p>No changes in this session.</p> : <ul>{actions.map((item, i) => <li key={i}>{item.date}: {item.action} — {item.target}</li>)}</ul>}
    </div>
  </section>;
}
