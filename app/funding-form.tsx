"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale } from "./i18n";
import { Button, Field, Status } from "./ui";
import { TransactionReview } from "./transaction-review";
import { signPreparedTransaction, submitSignedTransaction } from "./wallet";
import { prepareTransaction } from "./api-client";
import { validPositiveInteger } from "./validation";
import { saveReceipt } from "./receipts";
export function FundingForm({ account, allocationId }: { account?: string; allocationId?: string }) {
  const { t } = useLocale();
  const [draft, setDraft] = useState<{ xdr: string; items: { label: string; value: string }[] }>();
  const reviewButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => { if (!draft && restoreFocus.current) { reviewButton.current?.focus(); restoreFocus.current = false; } }, [draft]);
  const [notice, setNotice] = useState<{ key: "fundingNoWallet" | "fundingFail" | "fundingSubmitted"; vars?: Record<string, string>; error: boolean }>();
  const [preparing, setPreparing] = useState(false);
  const [formErrors, setFormErrors] = useState<{ allocationId?: string; amount?: string }>({});
  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparing) return;
    const data = new FormData(event.currentTarget);
    const selectedAllocationId = String(data.get("allocationId") ?? "");
    const amount = String(data.get("amount") ?? "");
    const errors = {
      allocationId: validPositiveInteger(selectedAllocationId) ? undefined : "Enter a positive allocation number.",
      amount: validPositiveInteger(amount, BigInt("170141183460469231731687303715884105727")) ? undefined : "Enter a positive whole number of token base units.",
    };
    setFormErrors(errors);
    if (errors.allocationId || errors.amount) return;
    if (!account) return setNotice({ key: "fundingNoWallet", error: true });
    if (!navigator.onLine) return setNotice({ key: "fundingFail", error: true });
    setPreparing(true); setNotice(undefined);
    try {
      const prepared = await prepareTransaction({
        action: "deposit", sourceAccount: account, allocationId: selectedAllocationId,
        from: account, amount,
      });
      setDraft({ xdr: prepared.transactionXdr, items: [{ label: t("fieldAction"), value: t("fundingAction") },
        { label: t("fieldAllocation"), value: selectedAllocationId }, { label: t("fieldAmount"), value: amount },
        { label: t("fieldFrom"), value: account }, { label: t("fieldNetwork"), value: t("reviewNetwork") }] });
    } catch { setNotice({ key: "fundingFail", error: true }); }
    finally { setPreparing(false); }
  }
  async function sign() {
    if (!draft || !account) return;
    const result = await submitSignedTransaction(await signPreparedTransaction(draft.xdr, account));
    saveReceipt(result, "Fund allocation");
    setNotice({ key: "fundingSubmitted", vars: { hash: result.transactionHash }, error: false });
    restoreFocus.current = true;
    setDraft(undefined);
  }
  if (draft) return <TransactionReview title={t("fundingReview")} items={draft.items} onConfirm={sign} onCancel={() => { restoreFocus.current = true; setDraft(undefined); }} />;
  return <form onSubmit={prepare} noValidate aria-label={t("fundingTitle")}>
    <h3>{t("fundingTitle")}</h3><p className="form-help">{t("fundingHelp")}</p>
    <Field label={t("fundingId")}><input name="allocationId" key={allocationId ?? "manual"} defaultValue={allocationId} inputMode="numeric" pattern="[0-9]+" aria-invalid={!!formErrors.allocationId} placeholder={t("fundingIdHint")} required />{formErrors.allocationId && <small className="error-note" role="alert">{formErrors.allocationId}</small>}</Field>
    <Field label={t("fundingAmount")}><input name="amount" type="text" inputMode="numeric" pattern="[0-9]+" aria-invalid={!!formErrors.amount} placeholder={t("fundingAmountHint")} required />{formErrors.amount && <small className="error-note" role="alert">{formErrors.amount}</small>}</Field>
    <Button ref={reviewButton} type="submit" disabled={preparing} aria-busy={preparing}>{preparing ? t("fundingPreparing") : t("fundingPrepare")}</Button>
    {notice && <Status error={notice.error}>{t(notice.key, notice.vars)}</Status>}
  </form>;
}
