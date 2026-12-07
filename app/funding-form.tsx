"use client";
import { FormEvent, useState } from "react";
import { prepareTransaction } from "./api-client";
import { TransactionReview, type ReviewItem } from "./transaction-review";
import { validateFunding, type FieldErrors } from "./validation";
import { signPreparedTransaction, submitSignedTransaction, type WalletName } from "./wallet";
export function FundingForm({ account, walletName = "Freighter", allocationId }: { account?: string; walletName?: WalletName; allocationId?: string }) {
  const [draft, setDraft] = useState<{ xdr: string; items: ReviewItem[] }>();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string>();
  const [preparing, setPreparing] = useState(false);
  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const id = String(data.get("allocationId") ?? "").trim(), amount = String(data.get("amount") ?? "").trim();
    const checked = validateFunding({ allocationId: id, amount });
    setErrors(checked); if (Object.keys(checked).length) { setMessage("Correct the highlighted fields."); return; }
    if (!account) { setMessage("Connect a Stellar Testnet wallet before funding."); return; }
    setPreparing(true); setMessage(undefined);
    try {
      const result = await prepareTransaction({ action: "deposit", sourceAccount: account, allocationId: id, from: account, amount });
      setDraft({ xdr: result.transactionXdr, items: [{ label: "Action", value: "Fund an existing protected allocation" }, { label: "Allocation ID", value: id }, { label: "Amount (whole tokens)", value: amount }, { label: "Funding account", value: account }, { label: "Network", value: "Stellar Testnet" }] });
    } catch(e) { setMessage(e instanceof Error ? e.message : "Could not prepare funding."); }
    finally { setPreparing(false); }
  }
  async function sign() {
    if (!draft || !account) return;
    const result = await submitSignedTransaction(await signPreparedTransaction(draft.xdr, account, walletName));
    setMessage(`Funding ${result.confirmationState} on Testnet. Proof: ${result.transactionHash}`);
    setDraft(undefined);
  }
  if (draft) return <TransactionReview title="Fund this allocation" items={draft.items} onConfirm={sign} onCancel={() => setDraft(undefined)} />;
  return <form onSubmit={prepare} noValidate><h3>Fund an allocation</h3><p className="form-help">Depositing money does not change the allocation’s rules. Integer token units only.</p>
    <label>Allocation ID<input name="allocationId" key={allocationId ?? "manual"} defaultValue={allocationId} inputMode="numeric" aria-invalid={Boolean(errors.allocationId)} aria-describedby={errors.allocationId ? "fund-id-error" : undefined} required />{errors.allocationId && <span className="field-error" id="fund-id-error" role="alert">{errors.allocationId}</span>}</label>
    <label>Token amount (integer units)<input name="amount" inputMode="numeric" aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? "fund-amount-error" : undefined} required />{errors.amount && <span className="field-error" id="fund-amount-error" role="alert">{errors.amount}</span>}</label>
    <button type="submit" disabled={preparing}>{preparing ? "Preparing safely…" : "Review funding"}</button>{message && <p className="status-note" role="status">{message}</p>}
  </form>;
}
