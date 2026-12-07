"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { TransactionReview, type ReviewItem } from "./transaction-review";
import { DRAFT_EVENT, DRAFT_KEY, trackAllocation } from "./allocation-registry";
import { signPreparedTransaction, submitSignedTransaction } from "./wallet";
import { saveReceipt } from "./receipts";

const apiUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:3000";
type Fields = { allocationId: string; purpose: string; token: string; fundingSource: string; recipients: string; limit: string; approver: string; expiry: string };
type FieldName = keyof Fields;
const blank: Fields = { allocationId: "", purpose: "", token: "", fundingSource: "", recipients: "", limit: "", approver: "", expiry: "" };
type Prepared = { xdr: string; allocationId: string; items: ReviewItem[] };
const subscribe = (listener: () => void) => {
  window.addEventListener(DRAFT_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => { window.removeEventListener(DRAFT_EVENT, listener); window.removeEventListener("storage", listener); };
};
const snapshot = () => { try { return localStorage.getItem(DRAFT_KEY) ?? "{}"; } catch { return "{}"; } };
const serverSnapshot = () => "{}";
function parseDraft(raw: string): Fields {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return blank;
    const object = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(blank).map((key) => [key, typeof object[key] === "string" ? object[key] : ""])) as Fields;
  } catch { return blank; }
}
function updateDraft(fields: Fields) {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(fields)); window.dispatchEvent(new Event(DRAFT_EVENT)); return true; }
  catch { return false; }
}
function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); window.dispatchEvent(new Event(DRAFT_EVENT)); } catch { /* Browser storage unavailable. */ }
}
const labels = ["Purpose", "Token and recipients", "Spending rules", "Review and sign"];
const isAddress = (value: string) => /^[GC][A-Z2-7]{55}$/.test(value.trim());

export function AllocationForm({ account, onCreated }: { account?: string; onCreated?(allocationId: string): void }) {
  const stored = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const fields = useMemo(() => parseDraft(stored), [stored]);
  const [step, setStep] = useState(0);
  const [prepared, setPrepared] = useState<Prepared>();
  const reviewButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!prepared && restoreFocus.current) { reviewButton.current?.focus(); restoreFocus.current = false; }
  }, [prepared]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const recipients = fields.recipients.split(",").map((item) => item.trim()).filter(Boolean);

  function change(key: FieldName, value: string) {
    if (!updateDraft({ ...fields, [key]: value })) setNotice("This browser cannot save local drafts. Check your storage settings before continuing.");
    else setNotice(undefined);
  }
  function validate(current: number) {
    if (current === 0) {
      if (!/^\d+$/.test(fields.allocationId) || BigInt(fields.allocationId || "0") <= BigInt(0)) return "Enter a positive numeric allocation ID.";
      if (!fields.purpose.trim()) return "Name this allocation so your team can recognise it.";
    }
    if (current === 1) {
      if (!isAddress(fields.token) || !fields.token.startsWith("C")) return "Enter a valid Stellar token contract address beginning with C.";
      if (!recipients.length || !recipients.every((value) => isAddress(value) && value.startsWith("G"))) return "Enter one or more valid Stellar recipient account addresses, separated by commas.";
    }
    if (current === 2) {
      if (!/^[0-9]+$/.test(fields.limit) || BigInt(fields.limit || "0") <= BigInt(0)) return "The maximum payment must be a positive whole number in token base units.";
      if (!isAddress(fields.approver) || !fields.approver.startsWith("G")) return "Enter a valid independent approver wallet address.";
      if (account && fields.approver === account) return "The owner and independent approver must use different wallets.";
      const expiry = Number(fields.expiry);
      if (!Number.isInteger(expiry) || expiry <= 0 || expiry > 4294967295) return "Expiry must be a positive ledger number up to 4294967295.";
    }
    return undefined;
  }
  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = validate(step);
    if (error) return setNotice(error);
    setNotice(undefined);
    setStep((current) => Math.min(current + 1, 3));
  }

  const immutableRules: ReviewItem[] = [
    { label: "Allocation ID", value: fields.allocationId },
    { label: "Owner wallet", value: account ?? "Connect your wallet" },
    { label: "Token contract", value: fields.token },
    { label: "Permitted recipients", value: recipients.join(", ") },
    { label: "Largest individual payment (base units)", value: fields.limit },
    { label: "Independent approver", value: fields.approver },
    { label: "Expiry ledger", value: fields.expiry },
    { label: "Network", value: "Stellar Testnet" },
  ];

  async function prepare() {
    const error = [0, 1, 2].map(validate).find(Boolean);
    if (error) return setNotice(error);
    if (!account) return setNotice("Connect the owner wallet before preparing an unsigned transaction.");
    if (!navigator.onLine) return setNotice("Offline: your saved draft is preserved. Reconnect before preparing.");
    setBusy(true); setNotice(undefined);
    try {
      const response = await fetch(`${apiUrl}/v1/vault/transactions`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "create-allocation", sourceAccount: account, allocationId: fields.allocationId,
          owner: account, approver: fields.approver.trim(), token: fields.token.trim(),
          perPaymentLimit: fields.limit, expiresAtLedger: Number(fields.expiry), allowedRecipients: recipients,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body.transactionXdr !== "string") throw new Error(body.error?.message ?? "The backend could not prepare a valid unsigned allocation transaction.");
      setPrepared({ xdr: body.transactionXdr, allocationId: fields.allocationId, items: immutableRules });
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not prepare allocation. No money moved."); }
    finally { setBusy(false); }
  }
  async function sign() {
    if (!prepared || !account) return;
    const result = await submitSignedTransaction(await signPreparedTransaction(prepared.xdr, account));
    if (result.confirmationState === "failed") throw new Error("The Testnet transaction failed. Your draft remains saved so you can inspect the error and retry.");
    saveReceipt(result, "Create protected allocation");
    try { trackAllocation({ id: fields.allocationId, purpose: fields.purpose.trim(), fundingSource: fields.fundingSource.trim() }); }
    catch { /* Submission succeeded but the browser rejected local shortcut storage. */ }
    clearDraft();
    restoreFocus.current = true;
    setPrepared(undefined);
    setNotice(`Submitted to Testnet (${result.confirmationState}). Transaction: ${result.transactionHash}. A submission is not proof of settlement.`);
    onCreated?.(prepared.allocationId);
  }
  if (prepared) return <div className="wizard"><TransactionReview title="Check the actual contract rules before signing" items={prepared.items} onConfirm={sign} onCancel={() => { restoreFocus.current = true; setPrepared(undefined); }} /><p className="form-help">The purpose and funding-source labels are local notes; they are not restrictions enforced by the contract.</p></div>;
  return <section className="wizard" aria-label="Allocation setup wizard">
    <ol className="wizard-progress" aria-label="Progress">{labels.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined} className={step === index ? "active" : ""}><span>{index + 1}</span>{label}</li>)}</ol>
    {step < 3 ? <form onSubmit={next} className="wizard-form">
      {step === 0 && <><h2>1. Give this allocation a purpose</h2><label>Allocation number<input autoComplete="off" inputMode="numeric" pattern="[0-9]+" value={fields.allocationId} onChange={(e) => change("allocationId", e.target.value)} required /><small>A unique number lets the vault identify and retrieve this allocation.</small></label><label>Purpose label<input value={fields.purpose} onChange={(e) => change("purpose", e.target.value)} placeholder="For example: Clinic supplies" required /><small>This label helps your team recognise the allocation. It is stored on your device, not enforced by the smart contract.</small></label></>}
      {step === 1 && <><h2>2. Choose token and permitted recipients</h2><label>Stellar token contract<input value={fields.token} onChange={(e) => change("token", e.target.value)} placeholder="C…" spellCheck={false} required /><small>The contract locks the allocation to this Testnet token.</small></label><label>Allowed recipient wallets<input value={fields.recipients} onChange={(e) => change("recipients", e.target.value)} placeholder="G…, G…" spellCheck={false} required /><small>Only listed account addresses may receive payments. Separate several addresses with commas.</small></label><label>Funding source (optional local label)<input value={fields.fundingSource} onChange={(e) => change("fundingSource", e.target.value)} placeholder="For example: Community grant" /><small>Used only to organise your local shortcuts; funding occurs later in a separate transaction.</small></label></>}
      {step === 2 && <><h2>3. Lock in spending and approval rules</h2><label>Largest single payment (token base units)<input type="text" inputMode="numeric" pattern="[0-9]+" value={fields.limit} onChange={(e) => change("limit", e.target.value)} required /><small>The contract rejects any individual payment exceeding this limit.</small></label><label>Independent approver wallet<input value={fields.approver} onChange={(e) => change("approver", e.target.value)} placeholder="G…" spellCheck={false} required /><small>Payment approval must come from a different authorised wallet than the owner.</small></label><label>Expiry ledger<input inputMode="numeric" pattern="[0-9]+" value={fields.expiry} onChange={(e) => change("expiry", e.target.value)} required /><small>After this Stellar ledger, the contract no longer permits spending under this allocation.</small></label></>}
      <div className="wizard-actions">{step > 0 && <button type="button" className="secondary" onClick={() => { setStep((n) => n - 1); setNotice(undefined); }}>Previous</button>}<button type="submit">Continue</button><button type="button" className="secondary" onClick={() => { clearDraft(); setStep(0); setNotice("Local draft cleared."); }}>Clear saved draft</button></div>
    </form> : <div className="review-screen"><h2>4. Review immutable on-chain rules</h2><p className="network-note">After the creation transaction is signed and confirmed, these restrictions cannot simply be edited in this interface. Confirm every wallet, token and number carefully.</p><dl className="rule-list">{immutableRules.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p><strong>Purpose label:</strong> {fields.purpose} (local only). <strong>Funding source:</strong> {fields.fundingSource || "Not specified"} (local only). Neither is a contract spending rule.</p><div className="wizard-actions"><button type="button" className="secondary" onClick={() => setStep(2)}>Edit rules</button><button type="button" ref={reviewButton} disabled={busy} onClick={prepare}>{busy ? "Preparing…" : "Prepare wallet transaction"}</button></div></div>}
    {notice && <p className="status-note" role="status">{notice}</p>}
  </section>;
}
