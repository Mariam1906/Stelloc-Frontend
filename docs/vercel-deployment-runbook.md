# Vercel environment isolation and rollback runbook

## Environment matrix
| Environment | VERCEL_ENV | NEXT_PUBLIC_APP_STAGE | BACKEND | Network |
|---|---|---|---|---|
| Local | unset | development | localhost:3000 allowed | testnet |
| Preview | preview | preview | isolated HTTPS preview backend | testnet |
| Staging preview | preview | staging | isolated HTTPS staging backend | testnet |
| Production | production | production | approved HTTPS production backend | testnet |

Set `NEXT_PUBLIC_BACKEND_URL` to a stage-specific **origin only**, not a path. For Preview and Staging, `STELLOC_PRODUCTION_BACKEND_URL` should contain the approved production backend origin (server-only) so the validator refuses accidental reuse. Production requires an exact match. Store no secrets in `NEXT_PUBLIC_*` and never deploy Mainnet contracts. Set `NEXT_PUBLIC_STELLAR_NETWORK=testnet` explicitly for all deployed stages.

Run `npm run validate:env` before build. Invalid/missing public URLs, HTTP in deployed stages, wrong network, local backend on Vercel, or Preview configured as production fail the build. Isolation by hostname naming is a secondary check; maintainers MUST use separate backend credentials and database environments; a frontend build cannot guarantee database isolation.

## Preview verification
1. Configure backend CORS for the preview frontend origin and confirm the backend's `/ready` response independently.
2. Build Preview and inspect generated `Content-Security-Policy` connect-src; ensure it lists only the preview backend origin.
3. Load the Vercel preview HTTPS URL, check /status, /help, /privacy and /support, then sign **no** real transactions.
4. Validate simulated Testnet flows with separate owner and approver accounts. Save preview URL, commit, Actions run, timestamp and acceptance evidence.

## Production promotion
Maintainers must enable protected main checks, require reviewer approval, verify release-evidence artifact, run deployed preview smoke, and confirm the approved production backend URL before promoting. Mainnet must remain disabled. Record the Vercel deployment ID and approvals.

## Rollback and incident response
1. Disable promotion; publish an incident update in the static /status page and redeploy it if required.
2. In Vercel, promote the last known-good immutable deployment; do not silently rebuild unreviewed code.
3. Restore prior backend origin/CORS settings if changed; check stage-specific environment variables before redeploying.
4. Re-run deployed URL smoke `DEPLOYMENT_URL=https://<preview-deployment>.vercel.app npm run test:deployment`.
5. Verify browser page loads, wallet errors, production backend isolation, and no live transaction signing.
6. Record incident owner, UTC time, affected deployment ID, rollback ID, test evidence and follow-up issue.

The static status page supports incident communication with a code commit/deployment even when the backend is down. It does not provide a live monitoring or incident editing service.
