"use client";

import { useEffect, useState } from "react";
import { verifyWallet, type WalletName } from "./wallet";
import { AllocationForm } from "./allocation-form";
import { FundingForm } from "./funding-form";
import { LiveAudit } from "./live-audit";
import { OrganizationOnboarding } from "./organization-onboarding";
import { PaymentWorkflow } from "./payment-workflow";
import { WalletButton } from "./wallet-button";

export default function Home() {
  const [account, setAccount] = useState<string>();
  const [walletName, setWalletName] = useState<WalletName>("Freighter");
  const [walletWarning, setWalletWarning] = useState("");
  useEffect(() => {
    if (!account) return;
    let active = true;
    async function revalidate() {
      try { await verifyWallet(walletName, account!); } catch { if (active) { setAccount(undefined); setWalletWarning("Wallet account or network changed. Reconnect on Stellar Testnet before continuing."); } }
    }
    const focus = () => { void revalidate(); };
    const visibility = () => { if (document.visibilityState === "visible") void revalidate(); };
    window.addEventListener("focus", focus); document.addEventListener("visibilitychange", visibility);
    return () => { active = false; window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", visibility); };
  }, [account, walletName]);
  const [allocationId, setAllocationId] = useState<string>();
  return <main id="main-content">
    <a className="skip-link" href="#allocation-workspace">Skip to allocation workspace</a>
    <header><a className="brand" href="#top">✦ STELLOC <small>purpose-bound money</small></a><nav aria-label="Main navigation"><a href="#allocation-workspace">Create allocation</a><a href="#spend">Spend safely</a><a href="#records">Check records</a></nav>{account ? <button onClick={() => setAccount(undefined)}>Wallet connected · {account.slice(0, 6)}…{account.slice(-4)}</button> : <WalletButton onConnected={(address, name) => { setAccount(address); setWalletName(name); setWalletWarning(""); }} />}</header>
    {walletWarning && <p className="error-note" role="alert">{walletWarning}</p>}<section id="top" className="mast"><div className="mast-copy"><p className="kicker">STELLAR TESTNET · ALLOCATION-FIRST TREASURY</p><h1>Give every fund <i>one job.</i></h1><p className="lead">Create a protected allocation for school meals, clinic care, or a public programme. The rules travel with the money, so it can only be spent for that purpose.</p><a className="action-link" href="#allocation-workspace">Create a protected allocation</a></div><article className="allocation-preview" aria-label="How a protected allocation works"><p className="kicker">EXAMPLE ALLOCATION</p><h2>Community clinic care</h2><dl><div><dt>Purpose</dt><dd>Approved clinic supplies</dd></div><div><dt>Can pay</dt><dd>Only permitted recipients</dd></div><div><dt>Needs</dt><dd>A different person to approve</dd></div></dl><p className="contract-note">Rules are enforced by the Stellar smart contract—not merely by a label in the app.</p></article></section>
    <section className="allocation-path" aria-labelledby="path-title"><div><p className="kicker">THE STELLOC METHOD</p><h2 id="path-title">Start with an allocation. Everything else follows.</h2></div><ol><li><strong>Set the purpose and rules</strong><span>Name the programme, set a payment limit, choose recipients and an independent approver.</span></li><li><strong>Fund that allocation</strong><span>Add money to the protected allocation without changing what it is allowed to do.</span></li><li><strong>Spend only within its rules</strong><span>Ask, check, and pay. The contract refuses a payment that breaks the allocation rules.</span></li></ol></section>
    <section id="team" className="team"><OrganizationOnboarding /></section>
    <section id="allocation-workspace" className="workspace" aria-labelledby="workspace-title"><div className="workspace-intro"><p className="kicker">ALLOCATION WORKSPACE</p><h2 id="workspace-title">Set the rules before the money arrives.</h2><p>This is the central Stelloc workflow. A general balance is never permission to spend; every payment must belong to one protected allocation.</p><p className="network-note"><strong>Testnet only.</strong> Use practice funds while you learn the workflow. Never use real money here.</p></div><div className="setup-column"><AllocationForm account={account} walletName={walletName} onCreated={setAllocationId} /><FundingForm account={account} walletName={walletName} allocationId={allocationId} /></div></section>
    <section id="spend" className="spend-section"><div><p className="kicker">CONTROLLED SPENDING</p><h2>Money leaves only when the allocation says yes.</h2><p>Choose the payment. A second authorised person approves it. The vault checks the allocation’s limit, recipient, and purpose before settlement.</p></div><PaymentWorkflow key={allocationId ?? "no-allocation"} account={account} walletName={walletName} allocationId={allocationId} /></section>
    <section id="records" className="evidence"><LiveAudit /></section>
  </main>;
}
