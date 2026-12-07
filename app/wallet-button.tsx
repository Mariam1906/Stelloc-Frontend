"use client";
import { useState } from "react";
import { connectWallet, type WalletProvider } from "./wallet";
import { Button, Status } from "./ui";
import { HelpShortcut } from "./help-shortcut";
import { trackProductEvent } from "./analytics";

export function WalletButton({ onConnected }: { onConnected(address: string): void }) {
  const [provider, setProvider] = useState<WalletProvider>("freighter");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function connect() {
    if (busy) return;
    trackProductEvent("wallet_connect_clicked");
    setBusy(true); setError("");
    try { onConnected(await connectWallet(provider)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not connect wallet."); }
    finally { setBusy(false); }
  }
  return <div className="wallet-control">
    <span className="network-note" aria-label="Required network">Stellar Testnet only</span>
    <label>Wallet <select value={provider} onChange={(event) => setProvider(event.target.value as WalletProvider)} disabled={busy}>
      <option value="freighter">Freighter</option>
      <option value="varial">Varial</option>
    </select></label>
    <Button className="wallet" onClick={connect} disabled={busy} aria-busy={busy}>{busy ? "Connecting…" : "Connect wallet"}</Button>
    {error && <div className="error-note"><Status error>{error}</Status><Button variant="secondary" onClick={connect} disabled={busy}>Retry connection</Button><HelpShortcut topic="wallet-errors" label="How to fix wallet errors" /></div>}
  </div>;
}
