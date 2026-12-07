"use client";
import { submitTransaction, transactionStatus, type SubmissionResult } from "./api-client";
import { isAccount } from "./validation";
export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
type WalletError = { message?: string };
type WalletApi = {
  isConnected(): Promise<{ isConnected: boolean; error?: WalletError }>;
  requestAccess(): Promise<{ address?: string; error?: WalletError }>;
  getAddress?(): Promise<{ address?: string; error?: WalletError }>;
  getNetwork?(): Promise<{ network?: string; networkPassphrase?: string; error?: WalletError }>;
  signTransaction(xdr: string, options: { networkPassphrase: string; address: string }): Promise<{ signedTxXdr?: string; error?: WalletError }>;
};
declare global { interface Window { freighterApi?: WalletApi } }
export type { SubmissionResult };
export type WalletName = "Freighter";
export function installedWallets(): WalletName[] {
  if (typeof window === "undefined") return [];
  return window.freighterApi ? ["Freighter"] : [];
}
function adapter(name: WalletName): WalletApi {
  if (typeof window === "undefined") throw new Error("Wallets are only available in the browser.");
  const api = name === "Freighter" ? window.freighterApi : undefined;
  if (!api) throw new Error("Varial (formerly Freighter) was not found. Install and unlock it, then refresh this page.");
  return api;
}
async function ensureTestnet(api: WalletApi): Promise<void> {
  if (!api.getNetwork) throw new Error("This wallet cannot verify its network. Update it or use Freighter with Stellar Testnet enabled.");
  const details = await api.getNetwork();
  if (details.error) throw new Error(details.error.message || "Unable to check wallet network.");
  if (details.networkPassphrase !== TESTNET_PASSPHRASE) throw new Error("Wrong network. Switch your wallet to Stellar Testnet and reconnect; nothing was signed.");
}
export async function connectWallet(name: WalletName = "Freighter"): Promise<string> {
  const api = adapter(name);
  const connected = await api.isConnected();
  if (connected.error) throw new Error(connected.error.message || "Unable to connect wallet.");
  if (!connected.isConnected) throw new Error("Unlock or connect the selected wallet first.");
  const access = await api.requestAccess();
  if (access.error || !access.address) throw new Error(access.error?.message || "Wallet account access was not granted.");
  await ensureTestnet(api);
  if (!isAccount(access.address)) throw new Error("The selected wallet did not return a valid Stellar account.");
  return access.address;
}
export async function verifyWallet(name: WalletName, expectedAccount: string): Promise<void> {
  const api = adapter(name);
  await ensureTestnet(api);
  if (!api.getAddress) throw new Error("This wallet cannot verify the selected account. Reconnect before signing.");
  const selected = await api.getAddress();
  if (selected.error || selected.address !== expectedAccount) throw new Error("The wallet account changed. Reconnect and review the transaction before signing.");
}
export async function signPreparedTransaction(xdr: string, address: string, name: WalletName = "Freighter"): Promise<string> {
  await verifyWallet(name, address);
  const result = await adapter(name).signTransaction(xdr, { networkPassphrase: TESTNET_PASSPHRASE, address });
  if (result.error || !result.signedTxXdr) throw new Error(result.error?.message || "Signature rejected or unavailable. No transaction was submitted.");
  await verifyWallet(name, address);
  return result.signedTxXdr;
}
export async function submitSignedTransaction(signedTransactionXdr: string): Promise<SubmissionResult> {
  return submitTransaction(signedTransactionXdr, crypto.randomUUID());
}
export const refreshTransactionStatus = transactionStatus;
