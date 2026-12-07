/** Typed boundary for the published Stelloc backend.
 * Only safe idempotent GETs are retried. Never retry a signing/submission POST.
 */
export const API_BASE = (process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
export type VaultAction = "create-allocation" | "deposit" | "request-payment" | "approve-payment" | "execute-payment";
export type PrepareRequest =
  | { action: "create-allocation"; sourceAccount: string; allocationId: string; owner: string; approver: string; token: string; perPaymentLimit: string; expiresAtLedger: number; allowedRecipients: string[] }
  | { action: "deposit"; sourceAccount: string; allocationId: string; from: string; amount: string }
  | { action: "request-payment"; sourceAccount: string; allocationId: string; recipient: string; amount: string; referenceHex: string }
  | { action: "approve-payment" | "execute-payment"; sourceAccount: string; paymentId: string };
export type PreparedTransaction = { action: VaultAction; contractId: string; transactionXdr: string };
export type SubmissionResult = { transactionHash: string; confirmationState: "pending" | "success" | "failed"; submissionStatus: string };
export type AuditEvent = {
  eventId: string; eventType: string; ledger: number; ledgerClosedAt: string;
  transactionHash: string; allocationId?: string; paymentId?: string; payload: unknown;
};
export class ApiError extends Error {
  readonly status?: number;
  readonly code?: string;
  constructor(message: string, status?: number, code?: string) {
    super(message); this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isHash = (value: unknown): value is string => typeof value === "string" && /^[a-fA-F0-9]{64}$/.test(value);
function parsePrepared(body: unknown): PreparedTransaction {
  if (!isObject(body) || !isText(body.transactionXdr) || !isText(body.contractId) ||
    !["create-allocation", "deposit", "request-payment", "approve-payment", "execute-payment"].includes(String(body.action)))
    throw new ApiError("The server returned an invalid unsigned transaction. Nothing was signed.", undefined, "INVALID_RESPONSE");
  return body as PreparedTransaction;
}
function parseSubmission(body: unknown): SubmissionResult {
  if (!isObject(body) || !isHash(body.transactionHash) || !isText(body.submissionStatus) ||
    !["pending", "success", "failed"].includes(String(body.confirmationState)))
    throw new ApiError("The server returned an invalid transaction receipt. Verify the status before trying again.", undefined, "INVALID_RESPONSE");
  return body as SubmissionResult;
}
function parseAudit(body: unknown): AuditEvent[] {
  if (!isObject(body) || !Array.isArray(body.events)) throw new ApiError("The server returned an invalid audit response.", undefined, "INVALID_RESPONSE");
  return body.events.map((entry: unknown) => {
    if (!isObject(entry) || !isText(entry.eventId) || !isText(entry.eventType) ||
      typeof entry.ledger !== "number" || !Number.isFinite(entry.ledger) ||
      !isText(entry.transactionHash) || typeof entry.ledgerClosedAt !== "string")
      throw new ApiError("An audit event did not match the backend schema.", undefined, "INVALID_RESPONSE");
    return entry as AuditEvent;
  });
}
export type RequestOptions = { signal?: AbortSignal; timeoutMs?: number; authorization?: { organizationId: string; token: string } };
export async function requestJson(path: string, method: "GET" | "POST", payload?: unknown, options: RequestOptions = {}): Promise<unknown> {
  if (!path.startsWith("/") || path.startsWith("//")) throw new ApiError("Invalid API route.");
  const attempts = method === "GET" ? 3 : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? 12000;
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    const onAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      if (options.signal?.aborted) throw new ApiError("Request cancelled.", undefined, "CANCELLED");
      const headers: Record<string, string> = { accept: "application/json" };
      if (method === "POST") headers["content-type"] = "application/json";
      if (options.authorization) {
        headers.authorization = "Bearer " + options.authorization.token;
        headers["x-stelloc-organization-id"] = options.authorization.organizationId;
      }
      const response = await fetch(API_BASE + path, {
        method, headers, signal: controller.signal, cache: "no-store",
        credentials: "omit", referrerPolicy: "no-referrer",
        ...(method === "POST" ? { body: JSON.stringify(payload) } : {}),
      });
      let body: unknown;
      try { body = await response.json(); }
      catch { throw new ApiError("The server response was not valid JSON. Try again or contact support.", response.status, "INVALID_RESPONSE"); }
      if (!response.ok) {
        const serverError = isObject(body) && isObject(body.error) ? body.error : undefined;
        const message = serverError && isText(serverError.message) ? serverError.message : "The request was rejected.";
        const code = serverError && isText(serverError.code) ? serverError.code : "HTTP_ERROR";
        if (method === "GET" && attempt < attempts - 1 && [429, 502, 503, 504].includes(response.status)) continue;
        throw new ApiError(message, response.status, code);
      }
      return body;
    } catch (error) {
      if (options.signal?.aborted) throw new ApiError("Request cancelled.", undefined, "CANCELLED");
      if (timedOut) {
        if (method === "GET" && attempt < attempts - 1) continue;
        throw new ApiError("The service did not respond in time. Check connectivity and retry.", undefined, "TIMEOUT");
      }
      if (error instanceof ApiError) throw error;
      if (method === "GET" && attempt < attempts - 1) continue;
      throw new ApiError("The service could not be reached. Check your connection and backend URL, then retry.", undefined, "NETWORK_ERROR");
    } finally {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onAbort);
    }
  }
  throw new ApiError("The service is temporarily unavailable. Please retry.", undefined, "UNAVAILABLE");
}
export async function prepareTransaction(input: PrepareRequest, options?: RequestOptions): Promise<PreparedTransaction> {
  const result = parsePrepared(await requestJson("/v1/vault/transactions", "POST", input, options));
  if (result.action !== input.action) throw new ApiError("The prepared action did not match your request. Do not sign.", undefined, "ACTION_MISMATCH");
  return result;
}
export async function submitTransaction(signedTransactionXdr: string): Promise<SubmissionResult> {
  const key = crypto.randomUUID();
  return parseSubmission(await requestJsonWithKey(signedTransactionXdr, key));
}
async function requestJsonWithKey(signedTransactionXdr: string, key: string): Promise<unknown> {
  // No POST retry: after a network error the envelope may already be submitted.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(API_BASE + "/v1/vault/transactions/submit", {
      method: "POST", headers: { accept: "application/json", "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify({ signedTransactionXdr }), signal: controller.signal,
      credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    });
    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const error = isObject(body) && isObject(body.error) ? body.error : undefined;
      throw new ApiError(error && isText(error.message) ? error.message : "The submission was rejected.", response.status, error && isText(error.code) ? error.code : "HTTP_ERROR");
    }
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Submission status is unknown. Check your wallet and transaction history before retrying.", undefined, "SUBMISSION_UNKNOWN");
  } finally { clearTimeout(timeout); }
}
export async function getTransactionStatus(hash: string, options?: RequestOptions): Promise<SubmissionResult> {
  if (!isHash(hash)) throw new ApiError("Invalid Stellar transaction hash.");
  return parseSubmission(await requestJson("/v1/vault/transactions/" + encodeURIComponent(hash) + "/status", "GET", undefined, options));
}
export async function getPaymentEvents(paymentId: string, options?: RequestOptions): Promise<AuditEvent[]> {
  return parseAudit(await requestJson("/v1/audit/payments/" + encodeURIComponent(paymentId), "GET", undefined, options));
}
export async function getAllocationEvents(allocationId: string, options?: RequestOptions): Promise<AuditEvent[]> {
  return parseAudit(await requestJson("/v1/audit/allocations/" + encodeURIComponent(allocationId), "GET", undefined, options));
}

export type OrganizationRole = "requester" | "approver" | "organization_admin";
export async function addOrganizationMember(
  member: { id: string; displayName: string; stellarAddress: string },
  authorization: NonNullable<RequestOptions["authorization"]>
): Promise<void> {
  const body = await requestJson("/v1/organization/members", "POST", member, { authorization });
  if (!isObject(body) || !isObject(body.member) || body.member.id !== member.id ||
      body.member.stellarAddress !== member.stellarAddress || body.member.displayName !== member.displayName)
    throw new ApiError("The backend did not confirm the member record.", undefined, "INVALID_RESPONSE");
}
export async function grantOrganizationRole(
  memberId: string, role: OrganizationRole,
  authorization: NonNullable<RequestOptions["authorization"]>
): Promise<void> {
  const body = await requestJson("/v1/organization/roles", "POST", { memberId, role }, { authorization });
  if (!isObject(body) || body.granted !== true)
    throw new ApiError("The backend did not confirm the new role.", undefined, "INVALID_RESPONSE");
}
