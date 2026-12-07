export async function latestTestnetLedger(): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch("https://horizon-testnet.stellar.org/ledgers?order=desc&limit=1", { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error("Stellar Testnet ledger lookup is unavailable. No transaction has been prepared.");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("_embedded" in data)) throw new Error("Stellar Testnet ledger response is invalid.");
    const embedded = data._embedded;
    if (!embedded || typeof embedded !== "object" || !("records" in embedded) || !Array.isArray(embedded.records)) throw new Error("Stellar Testnet ledger response is invalid.");
    const latest: unknown = embedded.records[0];
    if (!latest || typeof latest !== "object" || !("sequence" in latest) || (typeof latest.sequence !== "number" && typeof latest.sequence !== "string")) throw new Error("Stellar Testnet ledger sequence is unavailable.");
    const number = Number(latest.sequence);
    if (!Number.isSafeInteger(number) || number < 1) throw new Error("Stellar Testnet ledger sequence is invalid.");
    return number;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Stellar Testnet")) throw err;
    throw new Error("Unable to check the current Stellar Testnet ledger. Check your connection and retry; no transaction was prepared.");
  } finally { clearTimeout(timer); }
}
