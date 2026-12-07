"use client";

import { getTransactionStatus, submitTransaction, type SubmissionResult } from "./api-client";
import { isStellarAddress } from "./validation";

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
export type WalletProvider = "freighter" | "varial";
type WalletError = { message?: string };
type WalletApi = {
  isConnected?(): Promise<{ isConnected: boolean; error?: WalletError }>;
  requestAccess(): Promise<{ address?: string; error?: WalletError }>;
  getAddress?(): Promise<{ address?: string; error?: WalletError }>;
  getNetwork(): Promise<{ networkPassphrase?: string; error?: WalletError }>;
  signTransaction(xdr: string, options: { networkPassphrase: string; address: string }): Promise<{ signedTxXdr?: string; error?: WalletError }>;
  disconnect?(): Promise<void>;
};
declare global {
  interface Window {
    freighterApi?: WalletApi;
    varialApi?: WalletApi;
  }
}
let activeProvider: WalletProvider | undefined;
let activeAddress: string | undefined;
function getApi(provider: WalletProvider): WalletApi | undefined {
  if (typeof window === "undefined") return undefined;
  // Varial retains the legacy freighterApi global for backwards compatibility.
  return provider === "freighter" ? window.freighterApi : (window.varialApi ?? window.freighterApi);
}
export function installedWalletProviders(): WalletProvider[] {
  return (["freighter", "varial"] as const).filter((provider) => !!getApi(provider));
}
function providerApi(provider: WalletProvider): WalletApi {
  const api = getApi(provider);
  if (!api) throw new Error(provider === "freighter"
    ? "Freighter is not detected. Install or enable Freighter, then refresh this page."
    : "Varial is not detected. Install or enable an approved Varial wallet, then refresh this page.");
  return api;
}
function message(error?: WalletError): string {
  return error?.message ?? "The wallet request was declined or could not be completed.";
}
async function requireTestnet(api: WalletApi) {
  if (typeof api.getNetwork !== "function")
    throw new Error("This wallet cannot confirm its network. Use a supported wallet with Testnet verification.");
  const network = await api.getNetwork();
  if (network.error) throw new Error(message(network.error));
  if (network.networkPassphrase !== TESTNET_PASSPHRASE)
    throw new Error("Wrong network. Select Stellar Testnet in your wallet before continuing.");
}
export async function connectWallet(provider: WalletProvider = "freighter"): Promise<string> {
  activeProvider = undefined;
  activeAddress = undefined;
  const api = providerApi(provider);
  await requireTestnet(api);
  const access = await api.requestAccess();
  if (access.error) throw new Error(message(access.error));
  if (!access.address || !isStellarAddress(access.address)) throw new Error("The wallet did not return a valid Stellar account.");
  await requireTestnet(api);
  activeProvider = provider;
  activeAddress = access.address;
  return access.address;
}
export function disconnectWallet() {
  const provider = activeProvider;
  activeProvider = undefined; activeAddress = undefined;
  if (provider) void getApi(provider)?.disconnect?.().catch(() => {});
}
export async function inspectWalletConnection(): Promise<{ address: string; provider: WalletProvider }> {
  if (!activeProvider || !activeAddress) throw new Error("Connect an authorised wallet before continuing.");
  const api = providerApi(activeProvider);
  await requireTestnet(api);
  if (api.isConnected) {
    const status = await api.isConnected();
    if (status.error || !status.isConnected) throw new Error("Your wallet disconnected. Reconnect before signing.");
  }
  if (api.getAddress) {
    const identity = await api.getAddress();
    if (identity.error || identity.address !== activeAddress)
      throw new Error("The selected wallet account has changed. Reconnect before signing.");
  }
  return { provider: activeProvider, address: activeAddress };
}
/** Poll only when connected; never trigger access prompts while checking changes. */
export function watchWalletConnection(onInvalid: (reason: string) => void): () => void {
  let stopped = false;
  let checking = false;
  const check = async () => {
    if (stopped || checking) return;
    checking = true;
    try { await inspectWalletConnection(); }
    catch (error) {
      if (stopped) return;
      const reason = error instanceof Error ? error.message : "Wallet connection was lost.";
      disconnectWallet(); onInvalid(reason);
    } finally { checking = false; }
  };
  const timer = window.setInterval(() => { void check(); }, 7000);
  return () => { stopped = true; window.clearInterval(timer); };
}
export async function signPreparedTransaction(xdr: string, address: string): Promise<string> {
  if (!xdr.trim()) throw new Error("The unsigned transaction was empty.");
  const connection = await inspectWalletConnection();
  if (connection.address !== address) throw new Error("Selected signer differs from the connected account.");
  const api = providerApi(connection.provider);
  const signed = await api.signTransaction(xdr, { networkPassphrase: TESTNET_PASSPHRASE, address });
  if (signed.error || !signed.signedTxXdr) throw new Error(message(signed.error));
  await inspectWalletConnection();
  return signed.signedTxXdr;
}
export async function submitSignedTransaction(signedTransactionXdr: string): Promise<SubmissionResult> {
  return submitTransaction(signedTransactionXdr);
}
export async function refreshTransactionStatus(transactionHash: string): Promise<SubmissionResult> {
  return getTransactionStatus(transactionHash);
}
