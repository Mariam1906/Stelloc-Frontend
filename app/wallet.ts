"use client";

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
type WalletError = { message?: string };
type WalletApi = { isConnected(): Promise<{ isConnected: boolean; error?: WalletError }>; requestAccess(): Promise<{ address?: string; error?: WalletError }>; getNetwork?(): Promise<{ networkPassphrase?: string; error?: WalletError }>; signTransaction(xdr: string, options: { networkPassphrase: string; address: string }): Promise<{ signedTxXdr?: string; error?: WalletError }>; disconnect?(): Promise<void> };
export type SubmissionResult = { transactionHash: string; confirmationState: "pending" | "success" | "failed"; submissionStatus: string };
declare global { interface Window { freighterApi?: WalletApi } }
const errorMessage = (error?: WalletError) => error?.message ?? "The wallet request was rejected or could not be completed.";
function wallet(): WalletApi { if (!window.freighterApi) throw new Error("Freighter/Varial wallet was not found. Install it, then try again."); return window.freighterApi; }
export async function connectWallet() { const api = wallet(); const connected = await api.isConnected(); if (connected.error || !connected.isConnected) throw new Error(connected.error ? errorMessage(connected.error) : "Freighter/Varial is not connected."); const access = await api.requestAccess(); if (access.error || !access.address) throw new Error(errorMessage(access.error)); const network = await api.getNetwork?.(); if (network?.error) throw new Error(errorMessage(network.error)); if (network?.networkPassphrase && network.networkPassphrase !== TESTNET_PASSPHRASE) throw new Error("Wrong network: switch your wallet to Stellar Testnet before signing."); return access.address; }
export async function signPreparedTransaction(xdr: string, address: string) {
  const network = await wallet().getNetwork?.();
  if (network?.error) throw new Error(errorMessage(network.error));
  if (network?.networkPassphrase && network.networkPassphrase !== TESTNET_PASSPHRASE) throw new Error("Wrong network: switch your wallet to Stellar Testnet before signing.");
  const result = await wallet().signTransaction(xdr, { networkPassphrase: TESTNET_PASSPHRASE, address });
  if (result.error || !result.signedTxXdr) throw new Error(errorMessage(result.error));
  return result.signedTxXdr;
}
const apiUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:3000";
export async function submitSignedTransaction(signedTransactionXdr: string, idempotencyKey = crypto.randomUUID()): Promise<SubmissionResult> {
  const response = await fetch(`${apiUrl}/v1/vault/transactions/submit`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": idempotencyKey }, body: JSON.stringify({ signedTransactionXdr }) });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message ?? "Submission was not confirmed by the backend.");
  if (!/^[a-f0-9]{64}$/i.test(body.transactionHash) || !["pending", "success", "failed"].includes(body.confirmationState)) throw new Error("Unrecognised backend receipt. Verify network history before retrying.");
  return body as SubmissionResult;
}
export async function refreshTransactionStatus(transactionHash: string): Promise<SubmissionResult> {
  if (!/^[a-f0-9]{64}$/i.test(transactionHash)) throw new Error("Invalid transaction hash.");
  const response = await fetch(`${apiUrl}/v1/vault/transactions/${transactionHash}/status`, { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message ?? "Stelloc could not refresh this Testnet receipt.");
  return body as SubmissionResult;
}
