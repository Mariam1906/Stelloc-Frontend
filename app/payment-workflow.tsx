"use client";

import { useEffect, useRef, useState } from "react";
import { TransactionReview, type ReviewItem } from "./transaction-review";
import { signPreparedTransaction, submitSignedTransaction } from "./wallet";
import { saveReceipt } from "./receipts";

const apiUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:3000";
type Action = "request-payment" | "approve-payment" | "execute-payment";
type Mode = "request" | "approval";
type Draft = { xdr: string; title: string; items: ReviewItem[] };

export function PaymentWorkflow({ account, allocationId, mode = "request" }: { account?: string; allocationId?: string; mode?: Mode }) {
  const [paymentId, setPaymentId] = useState("");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [referenceHex, setReferenceHex] = useState("");
  const [notice, setNotice] = useState<string>();
  const [draft, setDraft] = useState<Draft>();
  const lastAction = useRef<Action | null>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (!draft && restoreFocus.current && lastAction.current) {
      document.querySelector<HTMLButtonElement>('[data-review-action="' + lastAction.current + '"]')?.focus();
      restoreFocus.current = false;
    }
  }, [draft]);
  const [busy, setBusy] = useState(false);

  async function prepare(action: Action) {
    lastAction.current = action;
    if (!account) return setNotice("Connect the wallet authorised for this action first.");
    if (action === "request-payment" && (!allocationId || !/^\d+$/.test(allocationId) || !/^G[A-Z2-7]{55}$/.test(recipient) || !/^[0-9]+$/.test(amount) || BigInt(amount || "0") <= BigInt(0) || !/^[a-fA-F0-9]{64}$/.test(referenceHex)))
      return setNotice("Enter a numeric allocation ID, valid G… recipient, positive amount in base units and a 64-character hexadecimal reference.");
    if (action !== "request-payment" && !/^[0-9]+$/.test(paymentId))
      return setNotice("Enter a numeric payment ID before approval or execution.");
    if (!navigator.onLine) return setNotice("Offline: your payment details are preserved. Reconnect before preparing.");
    const payload = action === "request-payment" ? { action, allocationId, recipient, amount, referenceHex } : { action, paymentId };
    setBusy(true); setNotice(undefined);
    try {
      const response = await fetch(`${apiUrl}/v1/vault/transactions`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, sourceAccount: account }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body.transactionXdr !== "string") throw new Error(body.error?.message ?? "The vault could not prepare a valid unsigned transaction.");
      const label = action === "request-payment" ? "Request payment" : action === "approve-payment" ? "Approve payment" : "Execute approved payment";
      const items: ReviewItem[] = [
        { label: "Action", value: label },
        { label: "Signer wallet", value: account },
        { label: "Allocation", value: action === "request-payment" ? allocationId! : "Identified by payment record" },
        { label: "Payment", value: action === "request-payment" ? `${amount} base units to ${recipient}` : `Payment #${paymentId}` },
        { label: "Approval rule", value: "Independent authorisation and vault rules are enforced by the contract." },
        { label: "Network", value: "Stellar Testnet" },
      ];
      setDraft({ xdr: body.transactionXdr, title: label, items });
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : "The transaction could not be prepared."); }
    finally { setBusy(false); }
  }
  async function sign() {
    if (!draft || !account) return;
    const result = await submitSignedTransaction(await signPreparedTransaction(draft.xdr, account));
    if (result.confirmationState === "failed") throw new Error("Testnet rejected this transaction. The request has not settled.");
    saveReceipt(result, draft.title);
    setNotice(`Submitted to Testnet (${result.confirmationState}). Proof: ${result.transactionHash}. Check confirmation before treating it as settled.`);
    restoreFocus.current = true;
    setDraft(undefined);
  }
  if (draft) return <TransactionReview title={draft.title} items={draft.items} onConfirm={sign} onCancel={() => { restoreFocus.current = true; setDraft(undefined); }} />;
  return <section className="panel" aria-label={mode === "request" ? "Payment request form" : "Payment approval form"}>
    {mode === "request" ? <>
      <h2>Prepare a payment request</h2>
      <p className="form-help">This requests approval but does not execute a transfer.</p>
      <label>Allocation ID<input value={allocationId ?? ""} readOnly placeholder="Enter allocation ID above" /></label>
      <label>Allowed recipient wallet<input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="G…" spellCheck={false} /></label>
      <label>Amount (base units)<input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" placeholder="100" /></label>
      <label>Payment reference (64 hex characters)<input value={referenceHex} onChange={(e) => setReferenceHex(e.target.value)} placeholder="64-character receipt reference" spellCheck={false} /></label>
      <div className="workflow-actions"><button type="button" disabled={busy} data-review-action="request-payment" onClick={() => prepare("request-payment")}>{busy ? "Preparing…" : "Review payment request"}</button></div>
    </> : <>
      <h2>Approve or settle a payment</h2>
      <p className="form-help">Use the independent approver wallet to approve. Execution must be done separately and only after an approved payment is confirmed on Testnet.</p>
      <label>Payment ID<input value={paymentId} onChange={(e) => setPaymentId(e.target.value)} inputMode="numeric" placeholder="Payment number" /></label>
      <div className="workflow-actions"><button type="button" disabled={busy} data-review-action="approve-payment" onClick={() => prepare("approve-payment")}>{busy ? "Preparing…" : "Review approval"}</button><button className="secondary" type="button" disabled={busy} data-review-action="execute-payment" onClick={() => prepare("execute-payment")}>Review execution</button></div>
    </>}
    {notice && <p className="status-note" role="status">{notice}</p>}
  </section>;
}
