"use client";
import { useEffect,useState } from "react";
import { PaymentWorkflow } from "../payment-workflow";
import { useWorkspace } from "../workspace-context";
import { HelpShortcut } from "../help-shortcut";
import { trackProductEvent } from "../analytics";
export default function PaymentsPage() {
  const { account } = useWorkspace();
  const [id, setId] = useState("");
  useEffect(()=>trackProductEvent("payment_started"),[]);
  return <section className="workspace-page narrow-page"><p className="kicker">PAYMENT REQUEST</p><h1>Ask to make a payment</h1><p>An independent approver must approve a permitted request before settlement. Verify the recipient and amount before signing. <HelpShortcut topic="approvers" label="Why independent approval matters" /></p><label>Allocation ID<input inputMode="numeric" pattern="[0-9]+" placeholder="Allocation number" value={id} onChange={(event) => setId(event.target.value)} /></label><PaymentWorkflow account={account} allocationId={id} mode="request" /></section>;
}
