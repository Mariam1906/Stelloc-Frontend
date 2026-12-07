"use client";
import { FormEvent, useState } from "react";
import { addOrganizationMember, grantOrganizationRole } from "./api-client";
import { isAccount, validRole } from "./validation";
type Role = "requester" | "approver" | "organization_admin";
export function OrganizationOnboarding() {
  const [token,setToken] = useState(""); const [organizationId,setOrganizationId] = useState("");
  const [name,setName] = useState(""); const [stellarAddress,setStellarAddress] = useState("");
  const [role,setRole] = useState<Role>("approver");
  const [message,setMessage] = useState("Enter your organisation connection details to begin.");
  const [saving,setSaving] = useState(false); const [errors,setErrors] = useState<Record<string,string>>({});
  async function saveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid: Record<string,string> = {};
    if (!token.trim()) invalid.token = "Enter the organisation connection code.";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) invalid.organizationId = "Enter a valid organisation UUID.";
    if (!name.trim() || name.trim().length > 160) invalid.name = "Enter a name of up to 160 characters.";
    if (!isAccount(stellarAddress)) invalid.stellarAddress = "Enter a valid Stellar G… account address.";
    if (!validRole(role)) invalid.role = "Choose a valid role.";
    setErrors(invalid); if (Object.keys(invalid).length) { setMessage("Correct the highlighted fields before submitting."); return; }
    setSaving(true); setMessage("");
    try {
      const memberId = crypto.randomUUID();
      await addOrganizationMember({ id: memberId, displayName: name.trim(), stellarAddress: stellarAddress.trim() },token,organizationId);
      try { await grantOrganizationRole(memberId,role,token,organizationId); }
      catch (error) { throw new Error(`Member was added (ID: ${memberId}) but role assignment failed. Ask an administrator to retry the role grant. ${error instanceof Error ? error.message : ""}`); }
      setMessage(`${name} was added as ${role.replace("_"," ")}. Payment requests still need approval from a different authorised person.`); setName(""); setStellarAddress("");
    } catch(e) { setMessage(e instanceof Error ? e.message : "Could not save the member. Please retry."); }
    finally { setSaving(false); }
  }
  const msg = (key:string) => errors[key] && <span className="field-error" role="alert">{errors[key]}</span>;
  return <section className="onboard" aria-labelledby="onboard-title"><p className="kicker">SET UP YOUR TEAM</p><h2 id="onboard-title">Give each person one clear job.</h2><p>One person requests payment; another checks and approves. Each member must have a valid Stellar account.</p><form noValidate onSubmit={saveMember}>
    <label>Organisation connection code<input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} aria-invalid={Boolean(errors.token)} />{msg("token")}</label>
    <label>Organisation ID<input value={organizationId} onChange={e => setOrganizationId(e.target.value)} aria-invalid={Boolean(errors.organizationId)} />{msg("organizationId")}</label>
    <label>Person’s name<input value={name} onChange={e => setName(e.target.value)} aria-invalid={Boolean(errors.name)} />{msg("name")}</label>
    <label>Stellar wallet address<input value={stellarAddress} onChange={e => setStellarAddress(e.target.value)} aria-invalid={Boolean(errors.stellarAddress)} placeholder="G…" />{msg("stellarAddress")}</label>
    <label>Their job<select value={role} onChange={e => setRole(e.target.value as Role)} aria-invalid={Boolean(errors.role)}><option value="approver">Checks and approves payments</option><option value="requester">Can ask to make a payment</option><option value="organization_admin">Manages people and permissions</option></select>{msg("role")}</label>
    <button disabled={saving}>{saving ? "Saving…" : "Add this person"}</button></form><p role="status">{message}</p></section>;
}
