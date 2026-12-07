export class ApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) { super(message); this.name = "ApiError"; }
}
const BASE = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const string = (v: unknown): v is string => typeof v === "string";
function responseError(value: unknown): { code?: string; message?: string } {
  if (!object(value) || !object(value.error)) return {};
  return { code: string(value.error.code) ? value.error.code : undefined, message: string(value.error.message) ? value.error.message : undefined };
}
function actionable(status: number) {
  if (status === 401 || status === 403) return "Your permission or organisation connection was not accepted. Verify access and try again.";
  if (status === 404) return "The requested record was not found. Check its ID and try again.";
  if (status === 429) return "Too many requests. Wait briefly and try again.";
  if (status >= 500) return "The Stelloc service is temporarily unavailable. Try again later.";
  return "Check the submitted details and try again.";
}
export type PreparedTransaction = { action: string; contractId: string; transactionXdr: string };
export type SubmissionResult = { transactionHash: string; confirmationState: "pending" | "success" | "failed"; submissionStatus: string };
export type AuditEvent = { id?: string; ledger?: number; transactionHash?: string; topic?: string[]; value?: unknown };
function prepared(v: unknown): PreparedTransaction {
  if (!object(v) || !string(v.action) || !string(v.contractId) || !string(v.transactionXdr) || !v.transactionXdr.trim()) throw new ApiError("The server returned an invalid transaction. Nothing was signed; try again.");
  return { action: v.action, contractId: v.contractId, transactionXdr: v.transactionXdr };
}
function submission(v: unknown): SubmissionResult {
  if (!object(v) || !string(v.transactionHash) || !/^[0-9a-f]{64}$/i.test(v.transactionHash) || !["pending","success","failed"].includes(String(v.confirmationState)) || !string(v.submissionStatus)) throw new ApiError("The server returned an invalid transaction receipt. Check the record before retrying.");
  return { transactionHash: v.transactionHash, confirmationState: v.confirmationState as SubmissionResult["confirmationState"], submissionStatus: v.submissionStatus };
}
function events(v: unknown): AuditEvent[] {
  if (!object(v) || !Array.isArray(v.events) || !v.events.every(e => object(e) && (e.ledger === undefined || (typeof e.ledger === "number" && Number.isInteger(e.ledger))) && (e.transactionHash === undefined || string(e.transactionHash)))) throw new ApiError("The server returned an invalid audit record. Try again.");
  return v.events as AuditEvent[];
}
type RequestOptions = { method?: "GET" | "POST"; data?: unknown; headers?: Record<string, string>; signal?: AbortSignal; idempotencyKey?: string };
async function request(path: string, options: RequestOptions = {}): Promise<unknown> {
  const method = options.method ?? "GET";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  try {
    for (let attempt = 0; attempt < (method === "GET" ? 2 : 1); attempt++) {
      if (options.signal?.aborted) throw new ApiError("Request cancelled. No transaction was submitted.");
      try {
        const response = await fetch(`${BASE}${path}`, { method, signal: controller.signal, cache: "no-store", headers: { ...(options.data === undefined ? {} : { "content-type": "application/json" }), ...(options.idempotencyKey ? { "idempotency-key": options.idempotencyKey } : {}), ...options.headers }, ...(options.data === undefined ? {} : { body: JSON.stringify(options.data) }) });
        const payload: unknown = await response.json().catch(() => undefined);
        if (!response.ok) {
          const err = responseError(payload);
          if (method === "GET" && attempt === 0 && response.status >= 500) continue;
          throw new ApiError(err.message ? `${err.message} ${actionable(response.status)}` : actionable(response.status), response.status, err.code);
        }
        return payload;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        if (controller.signal.aborted) throw new ApiError(options.signal?.aborted ? "Request cancelled." : "The server did not respond in time. Check your connection before retrying.");
        if (attempt === 0 && method === "GET") continue;
        throw new ApiError("Unable to reach the Stelloc service. Check your internet connection and configured backend URL, then try again.");
      }
    }
    throw new ApiError("Unable to load the record. Please retry.");
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}
export async function prepareTransaction(input: Record<string, unknown>, signal?: AbortSignal): Promise<PreparedTransaction> {
  const result = prepared(await request("/v1/vault/transactions", { method: "POST", data: input, signal }));
  if (result.action !== input.action) throw new ApiError("The server returned a transaction for a different action. Nothing was signed.");
  return result;
}
export async function submitTransaction(signedTransactionXdr: string, idempotencyKey: string): Promise<SubmissionResult> {
  return submission(await request("/v1/vault/transactions/submit", { method: "POST", data: { signedTransactionXdr }, idempotencyKey }));
}
export async function transactionStatus(hash: string, signal?: AbortSignal): Promise<SubmissionResult> {
  if (!/^[0-9a-f]{64}$/i.test(hash)) throw new ApiError("Enter a valid transaction hash.");
  return submission(await request(`/v1/vault/transactions/${hash}/status`, { signal }));
}
export async function allocationAudit(id: string, token: string, organizationId: string, signal?: AbortSignal) {
  return events(await request(`/v1/audit/allocations/${encodeURIComponent(id)}`, { signal, headers: { authorization: `Bearer ${token}`, "x-stelloc-organization-id": organizationId } }));
}
export async function paymentAudit(id: string, token: string, organizationId: string, signal?: AbortSignal) {
  return events(await request(`/v1/audit/payments/${encodeURIComponent(id)}`, { signal, headers: { authorization: `Bearer ${token}`, "x-stelloc-organization-id": organizationId } }));
}
export async function authorizeApproval(input: { organizationId: string; vaultContractId: string; allocationId: string; requesterMemberId: string; approverMemberId: string }, token: string) {
  const v = await request("/v1/payment-approvals/authorize", { method: "POST", data: input, headers: { authorization: `Bearer ${token}`, "x-stelloc-organization-id": input.organizationId } });
  if (!object(v) || v.authorized !== true) throw new ApiError("Approval authority was not confirmed. No transaction was signed.");
}
export async function addOrganizationMember(input: { id: string; stellarAddress: string; displayName: string }, token: string, organizationId: string) {
  const v = await request("/v1/organization/members", { method: "POST", data: input, headers: { authorization: `Bearer ${token}`, "x-stelloc-organization-id": organizationId } });
  if (!object(v) || !object(v.member) || v.member.id !== input.id) throw new ApiError("The server did not confirm the member record.");
}
export async function grantOrganizationRole(memberId: string, role: string, token: string, organizationId: string) {
  const v = await request("/v1/organization/roles", { method: "POST", data: { memberId, role }, headers: { authorization: `Bearer ${token}`, "x-stelloc-organization-id": organizationId } });
  if (!object(v) || v.granted !== true) throw new ApiError("The server did not confirm the role grant.");
}
