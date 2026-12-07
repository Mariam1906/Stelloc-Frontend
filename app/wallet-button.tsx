"use client";
import { useEffect, useState } from "react";
import { connectWallet, installedWallets, verifyWallet, type WalletName } from "./wallet";
export function WalletButton({ onConnected }: { onConnected(address: string, wallet: WalletName): void }) {
  const [busy, setBusy] = useState(false);
  const choice: WalletName = "Freighter";
  const [available, setAvailable] = useState<WalletName[]>([]);
  const [error, setError] = useState<string>();
  useEffect(() => { const timer = window.setTimeout(() => setAvailable(installedWallets()), 0); return () => window.clearTimeout(timer); }, []);
  async function connect() {
    setBusy(true); setError(undefined);
    try {
      const address = await connectWallet(choice);
      await verifyWallet(choice, address);
      onConnected(address, choice);
    } catch (reason) { setError(`${reason instanceof Error ? reason.message : "Could not connect wallet."} No funds have moved. Check your wallet is unlocked and on Stellar Testnet, then retry.`); }
    finally { setBusy(false); }
  }
  return <div className="wallet-control"><p className="network-note"><strong>Stellar Testnet only</strong></p><p className="form-help">Wallet: Varial (formerly Freighter). Choose the account in your wallet extension.</p><button type="button" className="wallet" onClick={connect} disabled={busy} aria-busy={busy}>{busy ? "Connecting…" : "Connect wallet"}</button>{!available.includes(choice) && <p className="form-help">Varial / Freighter is not detected. Install and unlock the extension, then refresh.</p>}{error && <div className="error-note" role="alert">{error}</div>}</div>;
}
