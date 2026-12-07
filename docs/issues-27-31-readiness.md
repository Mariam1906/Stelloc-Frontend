# Frontend issues #27–#31: implementation and integration readiness

This branch is one proposed frontend contribution against `Stellocation/Stelloc-Frontend:main`. It must **not** be treated as five fully closeable issues until the backend-contract compatibility concerns and end-to-end checks below are resolved.

## Implemented in frontend

- **#27 Controlled requests:** recipient, allocation ID, amount, evidence reference; checked Stellar StrKeys; local allowed-recipient, integer limit, live Testnet ledger expiry checks; readable signed transaction review; locally persisted Testnet submission hashes and status refresh.
- **#28 Independent approval:** separate requester and approver UI; backend `/v1/payment-approvals/authorize` check for member IDs, role scope, and allocation authority before approval preparation; approval explicitly distinguished from payment execution; local browser notes for approvals and rejections (not asserted to be canonical backend records).
- **#29 Wallet connection:** Varial/Freighter compatibility-provider installation guidance, account access, exact Testnet passphrase checks, account verification before/after signing, focus/visibility revalidation, safe handling of rejected signatures. Wallet transaction submission is never attempted if signature verification fails.
- **#30 API client:** one response-validating client, GET-only retries, 12-second timeout, cancellation support, normalized actionable errors, typed prepared transaction / receipt / audit result handling, no credentials in logs.
- **#31 Validation:** Stellar address checksum/type checks, UUIDs and roles, allocation IDs and amounts within contract integer limits, expiry-ledger validation, unique recipients, evidence references, and field-specific error messages.

## Verified

- Five isolated Node.js tests of validation helpers passed locally.
- GitHub compare reports feature branch ahead of upstream main and zero commits behind as of the check.

## Not verified or blocked

1. **Actions/build:** no GitHub Actions runs were returned for this fork at the time of review. `npm ci`, Next.js build, ESLint and browser E2E have not been verified. GitHub Actions may need enabling for the fork. CI is configured to run `npm test`, `npm run lint` and `npm run build` for feature pushes and pull requests.
2. **Contract/backend mismatch:** the current `Stelloc-Contracts/src/lib.rs` contract defines `create_allocation(env, policy: AllocationPolicy)` (including `refund_address`), while `Stelloc-Backend/src/vault-transaction-service.ts` prepares `create_allocation` with multiple positional arguments. The backend and deployed contract interface must be reconciled before allocating funds can be verified end-to-end.
3. **Authoritative allocation rules:** the backend has no read endpoint returning the current allocation policy. Frontend prechecks therefore use a **browser-local copy of confirmed allocations created here**, and unknown allocations fail closed. On-chain validation remains authoritative. An allocation policy GET endpoint (or verified Soroban RPC policy decoding) is needed for imported allocations and cross-device use.
4. **Approval/rejection reasons:** the backend provides approval authorisation but has no server-side approve/reject reason-recording endpoint. This branch stores a clearly labelled browser-local note. It must not be represented as server-side rejection or on-chain state.
5. **Payment ID discovery:** the transaction submission endpoint returns a hash, but not the contract's newly assigned payment ID; the frontend currently asks the user to obtain that ID from confirmed contract/audit records. A payment-created event lookup associated with the transaction hash would make this seamless.
6. **Wallet compatibility:** Varial (formerly Freighter) reuses the Freighter compatibility provider; further adapters must be separately implemented and integration-tested. Verify production browser availability of the provider or integrate the maintained `@stellar/varial-sdk`.
7. **Backend/Testnet E2E:** connect wallet, create allocation, deposit, request payment, approve as another account, execute, refresh receipts, and assert independent identities and ledger events on a real Testnet deployment.

Do not use `Closes #27` through `Closes #31` in a PR until all relevant acceptance criteria are demonstrably satisfied. A PR can be opened for review before then without auto-closing issues.
