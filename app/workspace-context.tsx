"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { WalletButton } from "./wallet-button";
import { disconnectWallet, watchWalletConnection } from "./wallet";
import { NetworkStatus } from "./network-status";
import { NotificationCenter } from "./notification-center";
import { HelpShortcut } from "./help-shortcut";

type WorkspaceState = { account?: string; setAccount: (account?: string) => void };
const WorkspaceContext = createContext<WorkspaceState | null>(null);
const destinations = [
  { href: "/", label: "Overview" }, { href: "/allocations", label: "Allocations" },
  { href: "/allocations/new", label: "Create" }, { href: "/funding", label: "Funding" },
  { href: "/payments", label: "Payments" }, { href: "/approvals", label: "Approvals" },
  { href: "/records", label: "Records" }, { href: "/team", label: "Team" },
  { href: "/help", label: "Help" },
];
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<string>();
  const [walletWarning, setWalletWarning] = useState("");
  const path = usePathname();
  useEffect(() => {
    if (!account) return;
    return watchWalletConnection((reason) => { setAccount(undefined); setWalletWarning(reason); });
  }, [account]);
  function onConnected(address: string) { setWalletWarning(""); setAccount(address); }
  function disconnect() { disconnectWallet(); setAccount(undefined); setWalletWarning(""); }
  return <WorkspaceContext.Provider value={{ account, setAccount }}>
    <NetworkStatus />
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <header className="app-header">
      <Link className="brand" href="/" aria-label="Stelloc overview">✦ STELLOC <small>purpose-bound money</small></Link>
      <nav className="app-nav" aria-label="Workspace navigation">{destinations.map(({ href, label }) =>
        <Link key={href} href={href} aria-current={path === href || (href === "/allocations" && path.startsWith("/allocations/") && path !== "/allocations/new") ? "page" : undefined}>{label}</Link>)}</nav>
      <div className="account-control">{account ?
        <div><span className="network-note">Stellar Testnet · connected</span><button type="button" className="secondary" onClick={disconnect} title="Disconnect account from this workspace">Disconnect · {account.slice(0, 5)}…{account.slice(-4)}</button></div> :
        <WalletButton onConnected={onConnected} />}</div>
    </header>
    {walletWarning && <p className="error-note" role="alert">{walletWarning} <HelpShortcut topic="wallet-errors" label="Wallet troubleshooting" /></p>}
    <main id="main-content" className="app-main">{children}</main>
    <NotificationCenter />
    <footer className="app-footer">Stelloc · Stellar Testnet only · Wallet signatures required · Never send real funds.
      <nav aria-label="Public information"><Link href="/status">Status</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/support">Support and security</Link><Link href="/help">Help</Link></nav>
    </footer>
  </WorkspaceContext.Provider>;
}
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("WorkspaceShell must wrap every workspace page.");
  return value;
}
