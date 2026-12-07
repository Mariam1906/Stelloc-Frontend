"use client";
import { FormEvent, useEffect, useState } from "react";
import { prepareTransaction, transactionStatus } from "./api-client";
import { saveRules, recordPendingAllocation, listPendingAllocations, clearPendingAllocation, type PendingAllocation } from "./payment-records";
import { latestTestnetLedger } from "./testnet-ledger";
import { TransactionReview, type ReviewItem } from "./transaction-review";
import { parseRecipients, validateAllocation, type FieldErrors } from "./validation";
import { signPreparedTransaction, submitSignedTransaction, type WalletName } from "./wallet";
type Values = { allocationId: string; name: string; token: string; approver: string; recipients: string; limit: string; expiry: string };
type Draft = { xdr: string; values: Values; items: ReviewItem[] };
export function AllocationForm({ account, walletName = "Freighter", onCreated }: { account?: string; walletName?: WalletName; onCreated?(allocationId: string): void }) {
  const [draft, setDraft] = useState<Draft>();
  const [message, setMessage] = useState<string>();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [preparing, setPreparing] = useState(false);
  const [pending, setPending] = useState<PendingAllocation[]>([]);
  useEffect(() => { const timer = window.setTimeout(() => setPending(listPendingAllocations()), 0); return () => window.clearTimeout(timer); }, []);
  async function refreshPending(p: PendingAllocation) {
    setPreparing(true);
    try { const result = await transactionStatus(p.hash); if (result.confirmationState !== "pending") { clearPendingAllocation(p.hash); setPending(listPendingAllocations()); }
      if (result.confirmationState === "success") { saveRules({ allocationId:p.allocationId, owner:p.owner, approver:p.approver, allowedRecipients:p.allowedRecipients, perPaymentLimit:p.perPaymentLimit, expiresAtLedger:p.expiresAtLedger }); onCreated?.(p.allocationId); }
      setMessage(`Allocation #${p.allocationId}: ${result.confirmationState}. Proof: ${result.transactionHash}`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not refresh allocation status."); }
    finally { setPreparing(false); }
  }
  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const v: Values = { allocationId: String(data.get("allocationId") ?? "").trim(), name: String(data.get("name") ?? "").trim(), token: String(data.get("token") ?? "").trim(), approver: String(data.get("approver") ?? "").trim(), recipients: String(data.get("recipients") ?? "").trim(), limit: String(data.get("limit") ?? "").trim(), expiry: String(data.get("expiry") ?? "").trim() };
    if (!account) { setMessage("Connect the owner wallet on Stellar Testnet first."); return; }
    const initial = validateAllocation({ ...v, owner: account });
    setErrors(initial); if (Object.keys(initial).length) { setMessage("Correct the highlighted fields before reviewing."); return; }
    setPreparing(true); setMessage(undefined);
    try {
      const ledger = await latestTestnetLedger();
      const checked = validateAllocation({ ...v, owner: account, currentLedger: ledger });
      setErrors(checked); if (Object.keys(checked).length) { setMessage("Correct the highlighted fields before reviewing."); return; }
      const prepared = await prepareTransaction({ action: "create-allocation", sourceAccount: account, allocationId: v.allocationId, owner: account, approver: v.approver, token: v.token, perPaymentLimit: v.limit, expiresAtLedger: Number(v.expiry), allowedRecipients: parseRecipients(v.recipients) });
      setDraft({ xdr: prepared.transactionXdr, values: v, items: [{label:"Action",value:"Create a protected allocation"}, {label:"Allocation ID", value:v.allocationId}, {label:"Purpose",value:v.name}, {label:"Single payment limit (integer units)",value:v.limit}, {label:"Independent approver",value:v.approver}, {label:"Allowed recipients",value:v.recipients}, {label:"Expires at ledger",value:v.expiry}, {label:"Network",value:"Stellar Testnet (practice funds)"}] });
    } catch(e) { setMessage(e instanceof Error ? e.message : "Could not prepare allocation. Nothing was signed."); }
    finally { setPreparing(false); }
  }
  async function sign() {
    if (!draft || !account) return;
    const r = await submitSignedTransaction(await signPreparedTransaction(draft.xdr, account, walletName));
    const saved: PendingAllocation = { hash: r.transactionHash, allocationId: draft.values.allocationId, owner: account, approver: draft.values.approver, allowedRecipients: parseRecipients(draft.values.recipients), perPaymentLimit: draft.values.limit, expiresAtLedger: Number(draft.values.expiry) };
    if (r.confirmationState === "success") { saveRules(saved); onCreated?.(saved.allocationId); }
    if (r.confirmationState === "pending") { recordPendingAllocation(saved); setPending(listPendingAllocations()); }
    setMessage(r.confirmationState === "success" ? `Allocation confirmed on Testnet. Proof: ${r.transactionHash}` : `Allocation ${r.confirmationState}. Check status before using it. Proof: ${r.transactionHash}`);
    setDraft(undefined);
  }
  if (draft) return <TransactionReview title="Create this protected fund" items={draft.items} onConfirm={sign} onCancel={() => setDraft(undefined)} />;
  const field = (name: keyof Values, label: string, other: Record<string, string> = {}) => <label key={name}>{label}<input name={name} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `allocation-${name}-error` : undefined} {...other} required />{errors[name] && <span className="field-error" id={`allocation-${name}-error`} role="alert">{errors[name]}</span>}</label>;
  return <form onSubmit={prepare} noValidate><h3>Create a protected fund</h3><p className="form-help">Integer token units only. A different Stellar account must approve payments. Your input is checked before wallet review.</p>
    {field("allocationId","Allocation number",{inputMode:"numeric",placeholder:"Example: 1"})}
    {field("name","Fund name",{placeholder:"Example: School supplies"})}
    {field("token","Token contract",{placeholder:"Stellar Testnet C… contract ID"})}
    {field("approver","Independent approver",{placeholder:"Stellar G… account"})}
    {field("recipients","Permitted recipients",{placeholder:"Comma-separated Stellar G… or C… recipients"})}
    {field("limit","Largest single payment (integer units)",{inputMode:"numeric",placeholder:"Example: 500"})}
    {field("expiry","Expiry ledger",{inputMode:"numeric",placeholder:"Future ledger number"})}
    <button type="submit" disabled={preparing}>{preparing ? "Checking Testnet rules…" : "Review allocation"}</button>{message && <p className="status-note" role="status">{message}</p>}
    {pending.map(p => <div className="audit-event" key={p.hash}><p>Allocation #{p.allocationId} is awaiting confirmation. Hash: {p.hash}</p><button className="secondary" type="button" disabled={preparing} onClick={() => refreshPending(p)}>Refresh allocation status</button></div>)}
  </form>;
}
