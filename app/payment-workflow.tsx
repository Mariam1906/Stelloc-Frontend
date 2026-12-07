"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { getAllocationEvents, getPaymentEvents, getTransactionStatus, prepareTransaction, type AuditEvent, type SubmissionResult } from "./api-client";
import { RECORD_KEY, rememberPaymentRecord, type PaymentRecord } from "./payment-records";
import { TransactionReview, type ReviewItem } from "./transaction-review";
import { signPreparedTransaction, submitSignedTransaction } from "./wallet";
import { isStellarAddress, validateDecisionNote, validatePayment, validatePaymentId, type PaymentFields } from "./validation";
import { saveReceipt } from "./receipts";

type Action = "request-payment" | "approve-payment" | "execute-payment";
type Mode = "request" | "approval";
type Draft = { xdr: string; title: string; items: ReviewItem[]; action: Action };
type PaymentErrorKey = keyof PaymentFields;
const emptyFields = { recipient: "", amount: "", referenceHex: "" };
type SavedReceipt = { hash: string; confirmationState: SubmissionResult["confirmationState"]; account?: string };
const displayError = (error: unknown) => error instanceof Error ? error.message : "The request could not be completed.";

const subscribeRecords = (listener: () => void) => {
  window.addEventListener("stelloc:payment-records-updated", listener);
  window.addEventListener("storage", listener);
  return () => { window.removeEventListener("stelloc:payment-records-updated", listener); window.removeEventListener("storage", listener); };
};
const recordSnapshot = () => { try { return localStorage.getItem(RECORD_KEY) ?? "[]"; } catch { return "[]"; } };
const recordServerSnapshot = () => "[]";
function parseRecords(raw: string): PaymentRecord[] {
  try {
    const rows: unknown = JSON.parse(raw);
    return Array.isArray(rows) ? rows.filter((row): row is PaymentRecord => row !== null && typeof row === "object" && typeof row.updatedAt === "string") : [];
  } catch { return []; }
}
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
function eventField(event: AuditEvent | undefined, name: string): string {
  if (!event || !isObject(event.payload)) return "Not available in indexed evidence";
  const value = event.payload[name];
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) {
    const items = value.filter((item): item is string | number => typeof item === "string" || typeof item === "number");
    return items.length === value.length && items.length ? items.join(", ") : "Not available in indexed evidence";
  }
  return "Not available in indexed evidence";
}
function allocationForPayment(event: AuditEvent | undefined): string | undefined {
  if (!event) return undefined;
  const id = event.allocationId || eventField(event, "allocation_id") || eventField(event, "allocationId");
  return /^[1-9][0-9]*$/.test(id) ? id : undefined;
}
function ruleValue(event: AuditEvent | undefined, names: string[]): string {
  for (const name of names) {
    const value = eventField(event, name);
    if (value !== "Not available in indexed evidence") return value;
  }
  return "Not available in indexed evidence";
}
export function PaymentWorkflow({ account, allocationId, mode = "request" }: { account?: string; allocationId?: string; mode?: Mode }) {
  const [fields, setFields] = useState(emptyFields);
  const [errors, setErrors] = useState<Partial<Record<PaymentErrorKey, string>>>({});
  const [paymentId, setPaymentId] = useState("");
  const [paymentIdError, setPaymentIdError] = useState("");
  const [requester, setRequester] = useState("");
  const [roleConfirmed, setRoleConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [orgId, setOrgId] = useState("");
  const [auditToken, setAuditToken] = useState("");
  const [auditEvents, setAuditEvents] = useState<AuditEvent[] | null>(null);
  const [allocationEvents, setAllocationEvents] = useState<AuditEvent[] | null>(null);
  const [auditId, setAuditId] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft>();
  const [busy, setBusy] = useState(false);
  const rawRecords = useSyncExternalStore(subscribeRecords, recordSnapshot, recordServerSnapshot);
  const records = useMemo(() => parseRecords(rawRecords), [rawRecords]);
  const [receipt, setReceipt] = useState<SavedReceipt>();
  const lastAction = useRef<Action | null>(null);
  const restoreFocus = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestRecord = records.find((record) => record.paymentId === paymentId && !!paymentId);
  const previousReceipt = records.find((record) => record.requester === account && !!record.hash && !!record.confirmationState);
  const visibleReceipt: SavedReceipt | undefined = receipt?.account === account ? receipt :
    previousReceipt?.hash && previousReceipt.confirmationState ? { hash: previousReceipt.hash, confirmationState: previousReceipt.confirmationState, account } : undefined;
  const requested = auditEvents?.find((event) => event.eventType === "PaymentRequested");
  const approved = auditEvents?.some((event) => event.eventType === "PaymentApproved") ?? false;
  const executed = auditEvents?.some((event) => event.eventType === "PaymentExecuted") ?? false;
  const indexedAllocationId = allocationForPayment(requested);
  const allocationCreated = allocationEvents?.find((event) => event.eventType === "AllocationCreated" && event.allocationId === indexedAllocationId);

  useEffect(() => {
    if (!draft && restoreFocus.current && lastAction.current) {
      document.querySelector<HTMLButtonElement>('[data-review-action="' + lastAction.current + '"]')?.focus();
      restoreFocus.current = false;
    }
  }, [draft]);
  useEffect(() => () => abortRef.current?.abort(), []);


  function setField(key: keyof typeof emptyFields, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setNotice("");
  }

  async function loadEvidence() {
    const error = validatePaymentId(paymentId);
    if (error) { setPaymentIdError(error); return; }
    if (!!orgId.trim() !== !!auditToken.trim()) {
      setNotice("Enter both organisation ID and access code, or leave both blank if your backend has no access control.");
      return;
    }
    setBusy(true); setNotice(""); setPaymentIdError("");
    const controller = new AbortController();
    abortRef.current?.abort(); abortRef.current = controller;
    try {
      const events = await getPaymentEvents(paymentId, {
        signal: controller.signal,
        ...(orgId.trim() && auditToken.trim() ? { authorization: { organizationId: orgId.trim(), token: auditToken } } : {}),
      });
      setAuditEvents(events); setAuditId(paymentId);
      const chainRequest = events.find((event) => event.eventType === "PaymentRequested");
      const indexedId = allocationForPayment(chainRequest);
      if (indexedId) {
        try {
          setAllocationEvents(await getAllocationEvents(indexedId, {
            signal: controller.signal,
            ...(orgId.trim() && auditToken.trim() ? { authorization: { organizationId: orgId.trim(), token: auditToken } } : {}),
          }));
        } catch (error) {
          if (!controller.signal.aborted) {
            setAllocationEvents(null);
            setNotice("The request was loaded, but allocation rules could not be retrieved: " + displayError(error));
          }
        }
      } else { setAllocationEvents(null); }
      if (!events.some((event) => event.eventType === "PaymentRequested"))
        setNotice("The index has no confirmed request for this payment ID. Do not approve until it is indexed.");
    } catch (error) { if (!controller.signal.aborted) { setAuditEvents(null); setNotice(displayError(error)); } }
    finally { setBusy(false); setAuditToken(""); }
  }

  async function prepare(action: Action) {
    lastAction.current = action;
    if (!account) { setNotice("Connect the authorised Stellar Testnet wallet first."); return; }
    if (!navigator.onLine) { setNotice("Offline: your payment details are preserved. Reconnect before preparing."); return; }
    let payload: Parameters<typeof prepareTransaction>[0];
    let items: ReviewItem[];
    if (action === "request-payment") {
      const input: PaymentFields = { allocationId: allocationId ?? "", ...fields };
      const validation = validatePayment(input);
      setErrors(validation);
      if (Object.keys(validation).length) { setNotice("Correct the highlighted fields before reviewing."); return; }
      payload = { action, sourceAccount: account, allocationId: input.allocationId, recipient: input.recipient.trim(), amount: input.amount, referenceHex: input.referenceHex.trim() };
      items = [
        { label: "Action", value: "Request payment (no transfer)" },
        { label: "Requester / owner wallet", value: account },
        { label: "Allocation number", value: input.allocationId },
        { label: "Permitted recipient (verified by contract simulation)", value: input.recipient.trim() },
        { label: "Amount (token base units)", value: input.amount },
        { label: "Evidence reference", value: input.referenceHex.trim() },
      ];
    } else {
      const idError = validatePaymentId(paymentId);
      setPaymentIdError(idError ?? "");
      if (idError) return;
      if (!auditEvents || auditId !== paymentId || !requested) {
        setNotice("Load indexed payment request evidence before approving or executing."); return;
      }
      if (executed) { setNotice("This payment already has a recorded execution event."); return; }
      if (action === "approve-payment") {
        const validation = validateDecisionNote(note);
        setNoteError(validation ?? "");
        if (validation) return;
        if (!isStellarAddress(requester.trim())) { setNotice("Enter the requester's valid Stellar account address for role comparison."); return; }
        if (!roleConfirmed) { setNotice("Confirm that this is the independent approver's wallet."); return; }
        if (requester.trim() === account) { setNotice("The requester and approver cannot be the same wallet."); return; }
        if (requestRecord?.requester === account) { setNotice("You cannot approve a payment you requested."); return; }
        if (approved) { setNotice("A confirmed approval has already been indexed."); return; }
      } else if (!approved) {
        setNotice("No confirmed approval event is indexed. Approval alone never transfers funds; execution is a separate contract action."); return;
      }
      payload = { action, sourceAccount: account, paymentId };
      items = [
        { label: "Action", value: action === "approve-payment" ? "Independent approval (no transfer)" : "Execute approved payment (may transfer tokens)" },
        { label: "Signer / approver wallet", value: account },
        { label: "Requester (user-provided, not independently verified)", value: requester || requestRecord?.requester || "Unavailable" },
        { label: "Payment ID", value: paymentId },
        { label: "Allocation", value: indexedAllocationId ?? "Not indexed" },
        { label: "Recipient", value: eventField(requested, "recipient") },
        { label: "Amount", value: eventField(requested, "amount") },
        { label: "Reason (local note, not on chain)", value: action === "approve-payment" ? note.trim() : "Not applicable" },
      ];
    }
    setBusy(true); setNotice("");
    try {
      // The backend simulates the Soroban invocation. Invalid recipient,
      // exceeding payment limit, expired allocation or missing approval
      // returns an error and NEVER reaches the signature/review screen.
      const prepared = await prepareTransaction(payload);
      setDraft({ xdr: prepared.transactionXdr, title: items[0].value, items: [
        ...items,
        { label: "Contract simulation", value: "Backend prepared the transaction. Contract rules must still hold at settlement." },
        { label: "Network", value: "Stellar Testnet only" },
      ], action });
    } catch (reason) { setNotice(displayError(reason) + " No transaction was signed."); }
    finally { setBusy(false); }
  }

  async function sign() {
    if (!draft || !account) return;
    const submitted = await submitSignedTransaction(await signPreparedTransaction(draft.xdr, account));
    if (submitted.confirmationState === "failed") throw new Error("Testnet rejected this transaction. No action is confirmed.");
    saveReceipt(submitted, draft.title);
    const record = draft.action === "request-payment"
      ? { allocationId, recipient: fields.recipient.trim(), amount: fields.amount, referenceHex: fields.referenceHex.trim(), requester: account }
      : { paymentId, ...(draft.action === "approve-payment" ? { decision: "approved" as const, note: note.trim(), noteUpdatedAt: new Date().toISOString(), approver: account } : {}) };
    const saved = rememberPaymentRecord({ ...record, hash: submitted.transactionHash, confirmationState: submitted.confirmationState, status: submitted.confirmationState === "success" ? "confirmed" : "submitted" });
    setReceipt({ hash: submitted.transactionHash, confirmationState: submitted.confirmationState, account });
    setNotice("Submitted on Testnet (" + submitted.confirmationState + "). " + (draft.action === "approve-payment" ? "Approval does not move funds. " : "") +
      "Hash: " + submitted.transactionHash + ". " + (saved ? "Saved on this device." : "This browser could not save the receipt.") +
      " Verify confirmation before relying on it.");
    restoreFocus.current = true;
    setDraft(undefined);
  }

  function rejectLocally() {
    const idError = validatePaymentId(paymentId);
    const reasonError = validateDecisionNote(note);
    setPaymentIdError(idError ?? ""); setNoteError(reasonError ?? "");
    if (idError || reasonError) return;
    if (!auditEvents || !requested || auditId !== paymentId) {
      setNotice("Load the confirmed payment request first."); return;
    }
    if (!isStellarAddress(requester.trim())) { setNotice("Enter a valid requester account before recording a decision."); return; }
    if (!roleConfirmed || !account) { setNotice("Connect and confirm the independent decision-maker wallet."); return; }
    if (requester.trim() === account || requestRecord?.requester === account) { setNotice("The requester cannot be the independent decision-maker."); return; }
    const saved = rememberPaymentRecord({ paymentId, approver: account, decision: "rejected", note: note.trim(), noteUpdatedAt: new Date().toISOString(), status: "rejected-local" });
    setNotice(saved ? "Rejection and reason saved on this device only. The contract has no rejection action, so the request remains on-chain." : "Local storage unavailable. Rejection was not recorded.");
  }

  async function refreshReceipt(hash: string) {
    setBusy(true); setNotice("");
    try {
      const updated = await getTransactionStatus(hash);
      rememberPaymentRecord({ hash, confirmationState: updated.confirmationState, status: updated.confirmationState === "success" ? "confirmed" : updated.confirmationState === "failed" ? "failed" : "submitted" });
      setReceipt({ hash, confirmationState: updated.confirmationState, account });
      setNotice("Updated Testnet receipt: " + updated.confirmationState + ". Audit indexing may follow settlement.");
    } catch (reason) { setNotice(displayError(reason)); }
    finally { setBusy(false); }
  }

  if (draft) return <TransactionReview title={draft.title} items={draft.items} onConfirm={sign} onCancel={() => { restoreFocus.current = true; setDraft(undefined); }} />;
  return <section className="panel" aria-label={mode === "request" ? "Payment request form" : "Independent payment decision"}>
    {mode === "request" ? <>
      <h2>Request a controlled payment</h2>
      <p className="form-help">The backend simulates the contract rules before signing. A submitted request does not transfer funds.</p>
      <label>Allocation ID<input value={allocationId ?? ""} readOnly aria-invalid={!!errors.allocationId} /></label>
      {errors.allocationId && <small className="error-note" role="alert">{errors.allocationId}</small>}
      <label>Allowed recipient account<input value={fields.recipient} onChange={(event) => setField("recipient", event.target.value)} placeholder="G…" spellCheck={false} aria-invalid={!!errors.recipient} /></label>
      {errors.recipient && <small className="error-note" role="alert">{errors.recipient}</small>}
      <label>Amount (token base units)<input value={fields.amount} onChange={(event) => setField("amount", event.target.value)} inputMode="numeric" placeholder="100" aria-invalid={!!errors.amount} /></label>
      {errors.amount && <small className="error-note" role="alert">{errors.amount}</small>}
      <label>Evidence reference (64 hexadecimal characters)<input value={fields.referenceHex} onChange={(event) => setField("referenceHex", event.target.value)} spellCheck={false} aria-invalid={!!errors.referenceHex} /></label>
      {errors.referenceHex && <small className="error-note" role="alert">{errors.referenceHex}</small>}
      <div className="workflow-actions"><button type="button" disabled={busy} data-review-action="request-payment" onClick={() => void prepare("request-payment")}>{busy ? "Checking contract rules…" : "Check rules and review request"}</button></div>
      {visibleReceipt && <div className="status-note" role="status"><strong>Last request:</strong> {visibleReceipt.confirmationState} · {visibleReceipt.hash}<button type="button" disabled={busy} className="secondary" onClick={() => void refreshReceipt(visibleReceipt.hash)}>Refresh status</button></div>}
      <h3>Saved requests on this device</h3>
      {records.filter((record) => record.requester === account && !!account).slice(0, 5).map((record) =>
        <div key={record.hash ?? record.updatedAt} className="status-note">
          <p>{record.allocationId ? "Allocation #" + record.allocationId : "Request"} · {record.confirmationState ?? "unverified"} · {record.recipient ?? ""}</p>
          {record.hash && <button type="button" className="secondary" disabled={busy} onClick={() => void refreshReceipt(record.hash!)}>Refresh {record.hash.slice(0, 10)}…</button>}
        </div>)}
    </> : <>
      <h2>Independent payment decision</h2>
      <p className="form-help">Inspect indexed chain events before approving. Contract approval does not transfer tokens. Execution is a separate action. Rejection notes are local-only.</p>
      <label>Payment ID<input inputMode="numeric" value={paymentId} onChange={(event) => { setPaymentId(event.target.value); setPaymentIdError(""); setAuditEvents(null); setAllocationEvents(null); setAuditId(""); abortRef.current?.abort(); }} aria-invalid={!!paymentIdError} placeholder="Payment number" /></label>
      {paymentIdError && <small className="error-note" role="alert">{paymentIdError}</small>}
      <label>Organisation ID (if audit access is protected)<input value={orgId} onChange={(event) => setOrgId(event.target.value)} autoComplete="off" /></label>
      <label>One-time audit access code (if required)<input type="password" autoComplete="off" value={auditToken} onChange={(event) => setAuditToken(event.target.value)} /></label>
      <button type="button" className="secondary" disabled={busy} onClick={() => void loadEvidence()}>Load confirmed request evidence</button>
      {auditEvents && auditId === paymentId && <div className="detail-panel">
        <h3>Indexed Testnet evidence</h3>
        <p>Request: {requested ? "found" : "not indexed"} · Approval: {approved ? "confirmed event" : "not indexed"} · Execution: {executed ? "confirmed event" : "not indexed"}</p>
        {requested && <dl className="rule-list">
          <div><dt>Payment</dt><dd>#{paymentId}</dd></div>
          <div><dt>Allocation</dt><dd>{requested.allocationId ?? "Unknown"}</dd></div>
          <div><dt>Recipient</dt><dd>{eventField(requested, "recipient")}</dd></div>
          <div><dt>Amount</dt><dd>{eventField(requested, "amount")}</dd></div>
          <div><dt>Reference</dt><dd>{eventField(requested, "reference")}</dd></div>
          <div><dt>Transaction</dt><dd>{requested.transactionHash}</dd></div>
        </dl>}
        <h3>Allocation rules from indexed creation event</h3>
        {allocationCreated ? <dl className="rule-list">
          <div><dt>Allocation</dt><dd>#{indexedAllocationId}</dd></div>
          <div><dt>Owner</dt><dd>{ruleValue(allocationCreated, ["owner"])}</dd></div>
          <div><dt>Independent approver</dt><dd>{ruleValue(allocationCreated, ["approver"])}</dd></div>
          <div><dt>Permitted recipients</dt><dd>{ruleValue(allocationCreated, ["allowed_recipients", "allowedRecipients"])}</dd></div>
          <div><dt>Per-payment limit (base units)</dt><dd>{ruleValue(allocationCreated, ["per_payment_limit", "perPaymentLimit"])}</dd></div>
          <div><dt>Expiry ledger</dt><dd>{ruleValue(allocationCreated, ["expires_at_ledger", "expiresAtLedger"])}</dd></div>
          <div><dt>Token contract</dt><dd>{ruleValue(allocationCreated, ["token"])}</dd></div>
        </dl> : <p className="form-help">Allocation rules are not available in indexed events. Do not infer recipient, limit or expiry from locally saved labels.</p>}
        <p className="form-help">These are historical indexed rules, not a live contract-state query. Backend contract simulation independently verifies current authorisation and expiry before signing.</p>
      </div>}
      <label>Requester wallet (provided by requester; not independently verified)<input placeholder="G…" value={requester} onChange={(event) => setRequester(event.target.value)} spellCheck={false} /></label>
      <p className="form-help">Your connected signer: {account ?? "No wallet connected"}. The contract enforces an independent approver.</p>
      <label>Approval reason or rejection note<textarea value={note} onChange={(event) => { setNote(event.target.value); setNoteError(""); }} maxLength={500} rows={3} aria-invalid={!!noteError} /></label>
      {noteError && <small className="error-note" role="alert">{noteError}</small>}
      <label className="confirm-check"><input type="checkbox" checked={roleConfirmed} onChange={(event) => setRoleConfirmed(event.target.checked)} /> I am using an independently authorised approver wallet.</label>
      <div className="workflow-actions">
        <button type="button" disabled={busy} data-review-action="approve-payment" onClick={() => void prepare("approve-payment")}>Review approval (no transfer)</button>
        <button className="secondary" type="button" disabled={busy} onClick={rejectLocally}>Record local rejection</button>
        <button className="secondary" type="button" disabled={busy} data-review-action="execute-payment" onClick={() => void prepare("execute-payment")}>Review separate execution</button>
      </div>
      {requestRecord?.decision && <p className="status-note">Local decision: {requestRecord.decision} · {requestRecord.note ?? "No note"}. This record is not a contract decision.</p>}
      {visibleReceipt && <p className="status-note">Last submission: {visibleReceipt.confirmationState} · {visibleReceipt.hash} <button className="secondary" type="button" disabled={busy} onClick={() => void refreshReceipt(visibleReceipt.hash)}>Refresh status</button></p>}
    </>}
    {notice && <p className="status-note" role="status">{notice}</p>}
  </section>;
}
