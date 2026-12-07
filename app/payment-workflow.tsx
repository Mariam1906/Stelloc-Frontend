"use client";
import { useEffect, useState } from "react";
import { authorizeApproval, prepareTransaction, transactionStatus } from "./api-client";
import { findRules, listDecisions, listReceipts, recordDecision, recordReceipt, updateReceiptState, type PaymentReceipt } from "./payment-records";
import { latestTestnetLedger } from "./testnet-ledger";
import { TransactionReview, type ReviewItem } from "./transaction-review";
import { validatePayment, validatePaymentId, validateApproval, type FieldErrors } from "./validation";
import { signPreparedTransaction, submitSignedTransaction, type WalletName } from "./wallet";
type Action = "request-payment" | "approve-payment" | "execute-payment";
type Draft = { xdr: string; action: Action; items: ReviewItem[] };
export function PaymentWorkflow({ account, allocationId, walletName = "Freighter" }: { account?: string; allocationId?: string; walletName?: WalletName }) {
  const [chosenAllocation, setChosenAllocation] = useState(allocationId ?? "");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [referenceHex, setReferenceHex] = useState("");
  const [paymentId, setPaymentId] = useState("");
  const [requester, setRequester] = useState("");
  const [requesterMemberId, setRequesterMemberId] = useState("");
  const [approverMemberId, setApproverMemberId] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [vaultContractId, setVaultContractId] = useState("");
  const [token, setToken] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState(false);
  const [receipts, setReceipts] = useState<PaymentReceipt[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [decisions, setDecisions] = useState<ReturnType<typeof listDecisions>>([]);
  useEffect(() => { const timer = window.setTimeout(() => { setReceipts(listReceipts()); setDecisions(listDecisions()); setHydrated(true); }, 0); return () => window.clearTimeout(timer); }, []);
  const rules = hydrated ? findRules(chosenAllocation) : undefined;
  const selected = receipts.find(r => r.paymentId === paymentId && r.action === "request-payment");
  function fieldError(key: string) { return errors[key] && <span className="field-error" role="alert" id={`pay-${key}-error`}>{errors[key]}</span>; }
  const invalid = (key: string) => ({ "aria-invalid": Boolean(errors[key]), "aria-describedby": errors[key] ? `pay-${key}-error` : undefined });
  async function prepare(action: Action) {
    setErrors({}); setNotice("");
    if (!account) return setNotice("Connect the wallet that is authorised for this action on Stellar Testnet.");
    if (action === "request-payment") {
      const checked = validatePayment({ allocationId: chosenAllocation, recipient, amount, referenceHex, rules });
      setErrors(checked);
      if (Object.keys(checked).length) return setNotice("Correct the highlighted fields before transaction review.");
      if (!rules) return setNotice("Allocation rules are not available in this browser. For safety, a payment cannot be reviewed until a confirmed allocation is available. This is not an on-chain rules lookup.");
      if (rules.owner !== account) return setNotice("Connect the allocation owner's requester wallet.");
    } else {
      const checked = validatePaymentId(paymentId); setErrors(checked);
      if (Object.keys(checked).length) return setNotice("Enter a valid payment ID.");
      if (action === "approve-payment") {
        const details = validateApproval({ paymentId, allocationId: chosenAllocation, requester, approver: account, reason, organizationId, vaultContractId, requesterMemberId, approverMemberId });
        if (!token.trim()) details.token = "Enter the organisation connection code.";
        setErrors(details);
        if (Object.keys(details).length) return setNotice("Correct the highlighted approval fields before review.");
      } else if (!requester || requester === account || !reason.trim()) return setNotice("Enter a different requester wallet and reason before execution.");
      if (selected && (selected.requester !== requester || selected.allocationId !== chosenAllocation || selected.state !== "success")) return setNotice("The recorded request is not confirmed or the requester identity does not match.");
    }
    setBusy(true);
    try {
      if (action === "request-payment") {
        const ledger = await latestTestnetLedger();
        const checked = validatePayment({ allocationId: chosenAllocation, recipient, amount, referenceHex, rules, currentLedger: ledger });
        setErrors(checked); if (Object.keys(checked).length) { setNotice("This allocation is expired or the recipient/amount is not permitted."); return; }
      } else if (action === "approve-payment") {
        await authorizeApproval({ organizationId, vaultContractId, allocationId: chosenAllocation, requesterMemberId, approverMemberId }, token);
      }
      const payload = action === "request-payment" ? { action, allocationId: chosenAllocation, recipient, amount, referenceHex } : { action, paymentId };
      const tx = await prepareTransaction({ ...payload, sourceAccount: account });
      const readable = action === "request-payment" ? "Request payment (no funds transfer)" : action === "approve-payment" ? "Approve request (no funds transfer)" : "Execute approved payment (moves funds)";
      setDraft({ xdr: tx.transactionXdr, action, items: [
        { label: "Action", value: readable }, { label: "Signing wallet", value: account }, { label: "Requester", value: action === "request-payment" ? account : requester },
        { label: "Allocation", value: chosenAllocation }, { label: "Payment", value: action === "request-payment" ? `${amount} integer token units to ${recipient}` : `Payment #${paymentId}` },
        { label: "Evidence", value: action === "request-payment" ? referenceHex : reason },
        { label: "Approval and settlement", value: action === "approve-payment" ? "Approval only records authorisation; it does not transfer money." : action === "execute-payment" ? "This executes a separately approved payment and may transfer practice tokens." : "Another authorised account must approve before payment execution." },
        { label: "Network", value: "Stellar Testnet" },
      ] });
    } catch (e) { setNotice(e instanceof Error ? e.message : "Could not prepare this action. Nothing was signed."); }
    finally { setBusy(false); }
  }
  async function sign() {
    if (!draft || !account) return;
    const receipt = await submitSignedTransaction(await signPreparedTransaction(draft.xdr, account, walletName));
    const r: PaymentReceipt = { hash: receipt.transactionHash, action: draft.action, allocationId: chosenAllocation, requester: draft.action === "request-payment" ? account : requester, approver: draft.action !== "request-payment" ? account : undefined, ...(draft.action === "request-payment" ? { recipient, amount } : { paymentId }), note: draft.action === "request-payment" ? referenceHex : reason, state: receipt.confirmationState, createdAt: new Date().toISOString() };
    recordReceipt(r); setReceipts(listReceipts());
    if (draft.action === "approve-payment" && receipt.confirmationState === "success") { recordDecision({ paymentId, requester, approver: account, decision: "approved", reason, timestamp: new Date().toISOString(), transactionHash: receipt.transactionHash, scope: "browser-local" }); setDecisions(listDecisions()); }
    setNotice(`${draft.action} submitted: ${receipt.confirmationState}. Testnet hash: ${receipt.transactionHash}. ${draft.action === "approve-payment" ? "Approval does not move funds." : ""}`);
    setDraft(undefined);
  }
  function rejectLocally() {
    if (!account || !requester || requester === account || !paymentId || !reason.trim()) return setNotice("Enter a payment ID, a different requester account, and a rejection reason.");
    recordDecision({ paymentId, requester, approver: account, decision: "rejected", reason, timestamp: new Date().toISOString(), scope: "browser-local" });
    setDecisions(listDecisions());
    setNotice("Rejection note saved in this browser only. The backend has no reject-payment endpoint; this does not change the contract's payment status.");
  }
  async function refresh(hash: string) {
    setBusy(true);
    try { const before = listReceipts().find(r => r.hash === hash); const result = await transactionStatus(hash); updateReceiptState(hash, result.confirmationState); setReceipts(listReceipts()); if (result.confirmationState === "success" && before?.action === "approve-payment" && !listDecisions().some(d => d.transactionHash === hash)) { recordDecision({ paymentId: before.paymentId ?? "", requester: before.requester, approver: before.approver ?? "", decision: "approved", reason: before.note ?? "", timestamp: new Date().toISOString(), transactionHash: hash, scope: "browser-local" }); setDecisions(listDecisions()); } setNotice(`Testnet receipt ${hash}: ${result.confirmationState}.`); }
    catch(e) { setNotice(e instanceof Error ? e.message : "Unable to refresh transaction status."); }
    finally { setBusy(false); }
  }
  if (draft) return <TransactionReview title={draft.action === "execute-payment" ? "Review payment execution" : "Review the request or approval"} items={draft.items} onConfirm={sign} onCancel={() => setDraft(undefined)} />;
  return <section id="approvals" className="panel">
    <p className="kicker">CONTROLLED SPENDING · STELLAR TESTNET</p><h2>Payment workflow</h2><p className="form-help">Requests, approvals, and payment execution are separate signed transactions. A confirmed request does not move funds. The vault always enforces its rules independently of these browser checks.</p>
    <label>Allocation ID<input value={chosenAllocation} onChange={e => setChosenAllocation(e.target.value.trim())} inputMode="numeric" {...invalid("allocationId")} />{fieldError("allocationId")}</label>
    <p className="form-help">{rules ? `Saved local rules: limit ${rules.perPaymentLimit} integer token units; permitted recipients ${rules.allowedRecipients.length}; expiry ledger ${rules.expiresAtLedger}.` : "No locally verified allocation rules. Create and confirm the allocation in this browser before requesting a payment."}</p>
    <h3>1. Request a payment</h3>
    <label>Permitted recipient<input value={recipient} onChange={e => setRecipient(e.target.value.trim())} placeholder="Stellar G… or C… address" {...invalid("recipient")} />{fieldError("recipient")}</label>
    <label>Amount (integer units)<input value={amount} onChange={e => setAmount(e.target.value.trim())} inputMode="numeric" {...invalid("amount")} />{fieldError("amount")}</label>
    <label>Evidence reference (64 hexadecimal characters)<input value={referenceHex} onChange={e => setReferenceHex(e.target.value.trim())} {...invalid("referenceHex")} />{fieldError("referenceHex")}</label>
    <button type="button" disabled={busy} onClick={() => prepare("request-payment")}>Review payment request</button>
    <h3>2. Independent approval</h3><p className="form-help">Switch to the approver’s wallet first. Backend authorisation checks distinct requester/approver member identities, their roles and allocation authority.</p>
    <label>Payment ID (from the confirmed contract record)<input value={paymentId} onChange={e => setPaymentId(e.target.value.trim())} inputMode="numeric" {...invalid("paymentId")} />{fieldError("paymentId")}</label>
    <label>Requester wallet address<input value={requester} onChange={e => setRequester(e.target.value.trim())} placeholder="Different from connected approver wallet" {...invalid("requester")} />{fieldError("requester")}</label>
    <label>Organisation ID<input value={organizationId} onChange={e => setOrganizationId(e.target.value.trim())} placeholder="Organisation UUID" {...invalid("organizationId")} />{fieldError("organizationId")}</label>
    <label>Vault contract ID<input value={vaultContractId} onChange={e => setVaultContractId(e.target.value.trim())} placeholder="Stellar C… address" {...invalid("vaultContractId")} />{fieldError("vaultContractId")}</label>
    <label>Requester member ID<input value={requesterMemberId} onChange={e => setRequesterMemberId(e.target.value.trim())} placeholder="Member UUID" {...invalid("requesterMemberId")} />{fieldError("requesterMemberId")}</label>
    <label>Approver member ID<input value={approverMemberId} onChange={e => setApproverMemberId(e.target.value.trim())} placeholder="Different member UUID" {...invalid("approverMemberId")} />{fieldError("approverMemberId")}</label>
    <label>Organisation connection code<input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} {...invalid("token")} />{fieldError("token")}</label>
    <label>Approval or rejection reason<textarea value={reason} onChange={e => setReason(e.target.value)} {...invalid("reason")} />{fieldError("reason")}</label>
    <div className="workflow-actions"><button type="button" disabled={busy} onClick={() => prepare("approve-payment")}>Review approval (no transfer)</button><button className="secondary" type="button" disabled={busy} onClick={rejectLocally}>Record rejection note locally</button></div>
    <h3>3. Execute approved payment</h3><p className="form-help">Only execute after independent approval is confirmed on-chain. Execution can move Testnet tokens.</p>
    <button type="button" disabled={busy} onClick={() => prepare("execute-payment")}>Review payment execution</button>
    {notice && <p className="status-note" role="status">{notice}</p>}
    <h3>Saved Testnet submissions</h3><p className="form-help">Saved in this browser so you can check status after a refresh. Backend/on-chain receipts are the source of truth.</p>
    {receipts.length === 0 && <p>No payment submissions saved yet.</p>}
    {receipts.map(r => <article key={r.hash} className="audit-event"><strong>{r.action} · {r.state}</strong><p>Hash: {r.hash}</p><button type="button" className="secondary" disabled={busy} onClick={() => refresh(r.hash)}>Refresh Testnet status</button></article>)}
    {decisions.length > 0 && <><h3>Browser-local approval notes</h3>{decisions.slice(0,10).map((d,i) => <p key={i}>{d.decision} · Payment #{d.paymentId} · {d.reason} (local note; not a backend rejection record)</p>)}</>}
  </section>;
}
