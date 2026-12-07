"use client";
import { useState } from "react";
import { connectWallet, installedWalletProviders, type WalletProvider } from "./wallet";
import { Button, Status } from "./ui";

export function WalletButton({ onConnected }: { onConnected(address: string): void }) {
  const [provider, setProvider] = useState<WalletProvider>("freighter");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function connect() {
    if (busy) return;
    setBusy(true); setError("");
    try { onConnected(await connectWallet(provider)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not connect wallet."); }
    finally { setBusy(false); }
  }
  const available = installedWalletProviders();
  return <div className="wallet-control">
    <span className="network-note" aria-label="Required network">Stellar Testnet only</span>
    <label>Wallet <select value={provider} onChange={(event) => setProvider(event.target.value as WalletProvider)} disabled={busy}>
      <option value="freighter">Freighter{available.includes("freighter") ? " · detected" : " · install"}</option>
      <option value="varial">Varial{available.includes("varial") ? " · detected" : " · install"}</option>
    </select></label>
    <Button className="wallet" onClick={connect} disabled={busy} aria-busy={busy}>{busy ? "Connecting…" : "Connect wallet"}</Button>
    {error && <div className="error-note"><Status error>{error}</Status><Button variant="secondary" onClick={connect} disabled={busy}>Retry connection</Button></div>}
  </div>;
}
