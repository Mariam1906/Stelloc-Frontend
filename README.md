# Stelloc Frontend

**The treasury workspace for managing restricted funds and accountable payments on Stellar.**

Stelloc Frontend translates Soroban treasury policies into a practical interface for grant managers, finance teams, departmental administrators and independent approvers. Instead of treating an organisation's entire balance as freely spendable, the dashboard presents allocations as separate spending commitments with their own recipients, limits and expiry conditions.

## What the frontend solves

Blockchain transaction tools typically expose addresses, balances and transaction envelopes rather than the context a finance team needs to make a spending decision. Stelloc brings allocation creation, funding, payment requests, independent approval and transaction review into a single workflow. Users can inspect the intended operation before signing; the interface is not the final authority on whether a payment is permitted.

## Workspace capabilities

| Workflow | User benefit |
| --- | --- |
| Organisation onboarding | Establish the organisational context for treasury operations. |
| Allocation creation | Define a dedicated budget with recipient and spending restrictions. |
| Funding | Deposit tokens into a specific allocation rather than an unrestricted balance. |
| Payment workflow | Request, review, approve and settle payments under the vault policy. |
| Wallet integration | Review and sign transactions without handing private keys to the API. |
| Live audit | Inspect indexed allocation and payment activity. |

## Why this matters to Stellar

The frontend makes Soroban-based treasury controls accessible to users who do not write smart contracts or construct XDR manually. It demonstrates a concrete organisational use case for Stellar token settlement and wallet-authorised transactions. The dashboard is intended to make the distinction between available funds and authorised spending understandable to nontechnical operators.

## Practical use cases

Stelloc is designed for grant administrators, school meal programmes, community clinics and departmental finance teams. For example, a clinic allocation can be funded with practice tokens and restricted to approved suppliers, a per-payment ceiling, a ledger expiry and a separate approver. The owner requests a payment, the approver signs approval, and the vault settles only if the policy still permits it. These are illustrative scenarios, not existing customer deployments.

## User journey and integration

1. Connect a compatible Freighter/Varial browser wallet on Stellar Testnet.
2. Define an allocation with the owner, approver, refund destination, token, recipients, limit and expiry.
3. Fund the allocation using the funding form.
4. Request a payment and review the prepared unsigned XDR.
5. Sign with the appropriate wallet; submit the signed envelope through the API.
6. Approve with the independent approver, execute and refresh the transaction receipt.
7. Inspect indexed events and compare the receipt with its Stellar transaction hash.

The Next.js App Router entry point is [app/page.tsx](app/page.tsx). A small shared wallet workspace in [app/workspace-context.tsx](app/workspace-context.tsx) keeps navigation task-led rather than using a sidebar. Creation, funding, payment requests, approvals, records, allocation detail and team management each have their own routes, including a direct Funding tab. [app/wallet.ts](app/wallet.ts) handles wallet access, signing, submission and receipt refresh. A pending receipt is not proof of settlement.

## Security and current limitations

The wallet helper rejects an explicitly reported non-Testnet network. Wallet keys remain outside the application. The current browser helper does not attach production bearer credentials, so production authentication integration remains a release review item. Never expose managed API tokens in public environment variables.

For a reviewer walkthrough, use separate Testnet owner and approver accounts. Try a valid payment, a disallowed recipient and a payment exceeding the limit. Compare actual outcomes with the contract event history. Mainnet remains blocked; hosting the dashboard does not authorize real-fund use.

## Architecture and repositories

| Repository | Responsibility |
| --- | --- |
| [Stelloc-Frontend](https://github.com/Stellocation/Stelloc-Frontend) | Dashboard, user interaction and wallet signing |
| [Stelloc-Backend](https://github.com/Stellocation/Stelloc-Backend) | Organisation metadata, unsigned transaction preparation, relay and event indexing |
| [Stelloc-Contracts](https://github.com/Stellocation/Stelloc-Contracts) | On-chain allocation policy, balances, approval and settlement |

The dashboard requests unsigned transaction XDR from the API; the wallet signs it and the API can relay the signed envelope to Stellar RPC. The Soroban vault enforces policy and emits events, which the backend indexes for audit views. Off-chain records do not override on-chain balances or permissions.

## Project status and evidence

Development and evaluation are Testnet-first. The contracts repository records an initial deployment and a subsequent isolated rehearsal on December 6, 2026. The latter verified a zero-balance allocation and matching event without moving tokens. See the [public deployment record](https://github.com/Stellocation/Stelloc-Contracts/blob/main/docs/deployments/testnet.md). Mainnet remains blocked pending independent security review and operational sign-offs; the rehearsal is not evidence of production readiness.

## Repository structure

- `app/page.tsx`, `app/layout.tsx`, `app/workspace-context.tsx`, `app/styles.css`: responsive overview and top navigation.
- `app/allocations/`, `app/payments/`, `app/approvals/`, `app/records/`, `app/team/`: separate task routes and allocation detail/funding screens.
- `app/portfolio.tsx`, `app/allocation-registry.ts`: live backend audit lookups and local ID shortcuts (never wallet secrets).
- `app/allocation-form.tsx`, `app/funding-form.tsx`: allocation and funding interfaces.
- `app/payment-workflow.tsx`, `app/transaction-review.tsx`: payment and transaction review.
- `app/wallet.ts`, `app/wallet-button.tsx`: wallet integration.
- `app/organization-onboarding.tsx`, `app/live-audit.tsx`: organisation and audit interfaces.
- `docs/`: accessibility validation and deployment runbook.

## Full-stack setup

Clone this repository with `git clone https://github.com/Stellocation/Stelloc-Frontend.git` and enter its directory. Start the backend separately using its README. Both default to port 3000, so run the frontend with `npm run dev -- --port 3001` when running both locally. Open http://localhost:3001 and configure the backend URL in `.env.local` using `.env.example`. Use a Testnet wallet and confirm the network before signing. For accessibility review see [validation notes](docs/accessibility-validation.md).

## User journeys

1. Create an allocation for a grant, sector budget, department, or reserve.
2. Deposit funds and view allocation-specific—not merely total—balances.
3. Create a payment request for an approved recipient.
4. Review and approve the exact request when independent approval is required.
5. Settle the approved payment from the allocation and view its receipt.

The interface must make the distinction clear: a large organisation balance does
not mean every allocation is eligible to pay. The Soroban vault is the authority
on balances, permitted recipients, limits, and settlement.

## Integration

The frontend uses the backend for organisation data and Stellar RPC access,
and a wallet for user signatures. It will never contain a treasury private key.
Its contract surface is documented in
[Stelloc Contracts](https://github.com/Stellocation/Stelloc-Contracts).

## Local development

Requires Node.js 22 or newer.

```sh
npm install
npm run dev
```

Open `http://localhost:3000`. Verify production readiness with:

```sh
npm run lint
npm run build
```

Copy `.env.example` to `.env.local` to use a non-default backend URL. Only a public backend URL belongs in a `NEXT_PUBLIC_` variable; it is visible to anyone using the site.

## Vercel

The repository contains production headers and a deployment/rollback procedure in [docs/vercel-deployment-runbook.md](docs/vercel-deployment-runbook.md). A Vercel production build refuses to run without `NEXT_PUBLIC_BACKEND_URL`, preventing a deployment that silently points at localhost.

## Stack

Next.js 16, React 19, TypeScript, CSS, and a Stellar wallet
connection flow. The UI is intentionally not an AI-agent interface; users make
and approve explicit payment requests.

## Contributing

Contributions are welcome. Choose an issue in this repository, discuss scope with maintainers, fork the repository and create a focused branch. Run the quality commands above before opening a pull request. Include a summary, test evidence and any integration or configuration impact. Never commit secrets, wallet keys or production credentials. Report suspected vulnerabilities privately to the maintainers rather than publishing exploit details.

## License

See [LICENSE](LICENSE) for the repository's Apache 2.0 license.

Maintained by [Stellocation](https://github.com/Stellocation).


## Allocation lifecycle implementation and read-API gaps

The multi-step creation wizard stores unsigned form progress in browser storage, reviews the actual contract rule fields, and requires the connected wallet before submission. Payment requests and independent approval are on separate pages. Browser CI exercises 320, 375, 768 and 1280px route layouts alongside lint, build and local-registry tests.

**Important:** The backend currently provides allocation-specific indexed audit events but no authenticated portfolio-list or live allocation-state/read endpoint. The portfolio only displays genuine queried events; protected balances, available spending, upcoming expiries, pending approvals and full on-chain rules are intentionally marked unavailable. Purpose and funding-source labels exist locally and are not contract-enforced restrictions. Issues #25 and #26 require backend read endpoints before their acceptance criteria can be considered met. See [allocation lifecycle implementation notes](docs/allocation-lifecycle.md) for exact API requirements and verification guidance.

## Trust, privacy and release readiness
- [Help and examples](/help) explain allocations, allowed recipients, independent approvers, Testnet and connection problems without requiring a login.
- [Privacy](/privacy) includes explicit opt-in, reversible feature-use events. The endpoint currently drops valid allowlisted events without storage or forwarding; no metrics dashboard is claimed.
- [Status](/status), [Terms](/terms), and [Support and private security reporting](/support) are public routes.
- [Event schema](docs/analytics-event-schema.md) defines the strictly allowlisted analytics protocol.
- [Deployment stage isolation](docs/vercel-deployment-runbook.md) validates preview/staging/production settings.
- [Release quality gate](docs/release-quality-gate.md) details CI verification, reviewer evidence, known limitations and required maintainer branch protection.
